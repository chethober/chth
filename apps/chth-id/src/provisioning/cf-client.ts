export class CloudflareError extends Error {
  readonly status: number;
  readonly code?: number;

  constructor(message: string, status: number, code?: number) {
    super(message);
    this.name = 'CloudflareError';
    this.status = status;
    this.code = code;
  }
}

export interface CfReleaseManifest {
  version: string;
  mainModule: string;
  compatibilityDate: string;
  compatibilityFlags: string[];
  runWorkerFirst: boolean;
  crons: string[];
  demoSql: string;
  assets: Record<string, { hash: string; size: number; contentType: string }>;
}

export type ReleaseFetcher = (path: string) => Promise<Response>;

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  try {
    return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return {};
  }
}

export class CloudflareClient {
  private readonly authToken: string;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(
    authToken: string,
    baseUrl = 'https://api.cloudflare.com/client/v4',
    fetchFn: typeof fetch = (...a) => fetch(...a),
  ) {
    this.authToken = authToken;
    this.baseUrl = baseUrl;
    this.fetchFn = fetchFn;
  }

  async call<T>(path: string, init: RequestInit = {}, authHeader?: string): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('Authorization', authHeader || `Bearer ${this.authToken}`);
    const res = await this.fetchFn(`${this.baseUrl}${path}`, { ...init, headers });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      result?: T;
      errors?: { code?: number; message?: string }[];
    };
    if (!res.ok || data.success === false) {
      const err = data.errors?.[0];
      throw new CloudflareError(
        err?.message || `Cloudflare API error (${res.status})`,
        res.status,
        err?.code,
      );
    }
    return data.result as T;
  }

  async listAccounts(): Promise<{ id: string; name: string }[]> {
    const accounts = await this.call<{ id: string; name: string }[]>('/accounts?per_page=50');
    return accounts ?? [];
  }

  async verifyAccess(accountId: string): Promise<{ workers: boolean; d1: boolean; kv: boolean; r2: boolean }> {
    await this.call(`/accounts/${accountId}/workers/scripts?per_page=1`);
    await this.call(`/accounts/${accountId}/d1/database?per_page=1`);
    await this.call(`/accounts/${accountId}/storage/kv/namespaces?per_page=1`);
    let r2 = false;
    try {
      await this.call(`/accounts/${accountId}/r2/buckets?per_page=1`);
      r2 = true;
    } catch {
      r2 = false;
    }
    return { workers: true, d1: true, kv: true, r2 };
  }

  async findOrCreateDatabase(accountId: string, name: string): Promise<string> {
    const existing = await this.call<{ uuid: string; name: string }[]>(
      `/accounts/${accountId}/d1/database?name=${encodeURIComponent(name)}`,
    );
    const match = (existing ?? []).find((db) => db.name === name);
    if (match) return match.uuid;
    const created = await this.call<{ uuid: string }>(
      `/accounts/${accountId}/d1/database`,
      jsonInit('POST', { name }),
    );
    return created.uuid;
  }

  async executeD1Sql(accountId: string, databaseId: string, sql: string): Promise<void> {
    await this.call(`/accounts/${accountId}/d1/database/${databaseId}/query`, jsonInit('POST', { sql }));
  }

  async findOrCreateKvNamespace(accountId: string, title: string): Promise<string> {
    for (let page = 1; page <= 10; page++) {
      const list = await this.call<{ id: string; title: string }[]>(
        `/accounts/${accountId}/storage/kv/namespaces?per_page=100&page=${page}`,
      );
      const match = (list ?? []).find((ns) => ns.title === title);
      if (match) return match.id;
      if (!list || list.length < 100) break;
    }
    const created = await this.call<{ id: string }>(
      `/accounts/${accountId}/storage/kv/namespaces`,
      jsonInit('POST', { title }),
    );
    return created.id;
  }

  /**
   * Attempts to find or create an R2 bucket on the business owner's account.
   * Gracefully falls back when R2 is not activated on the account (403/402/10042/etc.).
   */
  async tryFindOrCreateR2Bucket(
    accountId: string,
    bucketName: string,
  ): Promise<{ bucketName: string | null; r2Enabled: boolean; warning?: string }> {
    try {
      const list = await this.call<{ buckets?: { name: string }[] } | { name: string }[]>(
        `/accounts/${accountId}/r2/buckets?name_contains=${encodeURIComponent(bucketName)}`,
      );
      const buckets = Array.isArray(list) ? list : list?.buckets ?? [];
      if (buckets.some((b) => b.name === bucketName)) {
        return { bucketName, r2Enabled: true };
      }
      await this.call(`/accounts/${accountId}/r2/buckets`, jsonInit('POST', { name: bucketName }));
      return { bucketName, r2Enabled: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        bucketName: null,
        r2Enabled: false,
        warning: `R2 unavailable on account (${msg}); deployed with URL media fallback.`,
      };
    }
  }

  async uploadAssets(
    accountId: string,
    scriptName: string,
    release: CfReleaseManifest,
    files: ReleaseFetcher,
  ): Promise<string> {
    const manifest = Object.fromEntries(
      Object.entries(release.assets).map(([path, { hash, size }]) => [path, { hash, size }]),
    );
    const session = await this.call<{ jwt: string; buckets: string[][] }>(
      `/accounts/${accountId}/workers/scripts/${scriptName}/assets-upload-session`,
      jsonInit('POST', { manifest }),
    );
    if (!session.buckets?.length) return session.jwt;

    const byHash = new Map(Object.entries(release.assets).map(([path, asset]) => [asset.hash, { path, ...asset }]));
    const readAsset = async (hash: string) => {
      const entry = byHash.get(hash);
      if (!entry) throw new Error(`Missing asset hash ${hash} in release ${release.version}`);
      const res = await files(`assets${entry.path}`);
      if (!res.ok) throw new Error(`Release asset ${entry.path} unavailable (${res.status})`);
      return { ...entry, body: await res.arrayBuffer() };
    };

    let completion = session.jwt;
    if (decodeJwtPayload(session.jwt).wrangler_single_asset_uploads === true) {
      for (const hash of session.buckets.flat()) {
        const asset = await readAsset(hash);
        const result = await this.call<{ jwt?: string }>(
          `/accounts/${accountId}/workers/assets/upload/${hash}`,
          { method: 'POST', headers: { 'Content-Type': asset.contentType }, body: asset.body },
          `Bearer ${session.jwt}`,
        );
        completion = result?.jwt || completion;
      }
      return completion;
    }

    for (const bucket of session.buckets) {
      const form = new FormData();
      for (const hash of bucket) {
        const asset = await readAsset(hash);
        form.append(hash, new File([toBase64(asset.body)], hash, { type: asset.contentType }), hash);
      }
      const result = await this.call<{ jwt?: string }>(
        `/accounts/${accountId}/workers/assets/upload?base64=true`,
        { method: 'POST', body: form },
        `Bearer ${session.jwt}`,
      );
      completion = result?.jwt || completion;
    }
    return completion;
  }

  async putWorker(
    accountId: string,
    scriptName: string,
    metadata: Record<string, unknown>,
    mainModuleName: string,
    workerBytes: ArrayBuffer,
  ): Promise<void> {
    const form = new FormData();
    form.set('metadata', JSON.stringify(metadata));
    form.set(
      mainModuleName,
      new File([workerBytes], mainModuleName, { type: 'application/javascript+module' }),
    );
    await this.call(`/accounts/${accountId}/workers/scripts/${scriptName}`, { method: 'PUT', body: form });
  }

  async putSchedules(accountId: string, scriptName: string, crons: string[]): Promise<void> {
    if (!crons.length) return;
    await this.call(
      `/accounts/${accountId}/workers/scripts/${scriptName}/schedules`,
      jsonInit('PUT', crons.map((cron) => ({ cron }))),
    );
  }

  async getWorkersSubdomain(accountId: string): Promise<string> {
    const res = await this.call<{ subdomain: string }>(`/accounts/${accountId}/workers/subdomain`);
    return res.subdomain;
  }

  async enableSubdomain(accountId: string, scriptName: string): Promise<void> {
    await this.call(
      `/accounts/${accountId}/workers/scripts/${scriptName}/subdomain`,
      jsonInit('POST', { enabled: true, previews_enabled: false }),
    );
  }

  async findZoneId(accountId: string, hostname: string): Promise<string> {
    const labels = hostname.split('.');
    for (let i = 0; i < labels.length - 1; i++) {
      const zoneName = labels.slice(i).join('.');
      const zones = await this.call<{ id: string; name: string }[]>(
        `/zones?name=${encodeURIComponent(zoneName)}&account.id=${encodeURIComponent(accountId)}`,
      );
      if (zones?.[0]) return zones[0].id;
    }
    throw new CloudflareError(`${hostname} is not an active zone on this Cloudflare account.`, 400);
  }

  /** Attaches a single custom domain (serving /, /desk, and /admin on one hostname). */
  async attachSingleCustomDomain(accountId: string, scriptName: string, hostname: string): Promise<void> {
    const zoneId = await this.findZoneId(accountId, hostname);
    await this.call(
      `/accounts/${accountId}/workers/domains`,
      jsonInit('PUT', {
        hostname,
        service: scriptName,
        zone_id: zoneId,
        environment: 'production',
      }),
    );
  }

  async putSecret(accountId: string, scriptName: string, name: string, text: string): Promise<void> {
    await this.call(
      `/accounts/${accountId}/workers/scripts/${scriptName}/secrets`,
      jsonInit('PUT', { name, text, type: 'secret_text' }),
    );
  }

  async deleteTenantResources(
    accountId: string,
    resources: { scriptName: string; d1DatabaseId?: string | null; kvNamespaceId?: string | null; r2BucketName?: string | null },
  ): Promise<void> {
    const ignoreMissing = (err: unknown) => {
      if (!(err instanceof CloudflareError && err.status === 404)) throw err;
    };
    await this.call(`/accounts/${accountId}/workers/scripts/${resources.scriptName}?force=true`, { method: 'DELETE' }).catch(ignoreMissing);
    if (resources.d1DatabaseId) {
      await this.call(`/accounts/${accountId}/d1/database/${resources.d1DatabaseId}`, { method: 'DELETE' }).catch(ignoreMissing);
    }
    if (resources.kvNamespaceId) {
      await this.call(`/accounts/${accountId}/storage/kv/namespaces/${resources.kvNamespaceId}`, { method: 'DELETE' }).catch(ignoreMissing);
    }
    if (resources.r2BucketName) {
      await this.call(`/accounts/${accountId}/r2/buckets/${resources.r2BucketName}`, { method: 'DELETE' }).catch(ignoreMissing);
    }
  }
}
