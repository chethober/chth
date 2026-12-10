import { idOrigin, type Env } from '../env';
import { issueTenantLicense } from '../license';
import { rand } from '../util';
import { CloudflareClient, CloudflareError, type CfReleaseManifest, type ReleaseFetcher } from './cf-client';

export interface DeployTenantOptions {
  tenantId: string;
  ownerAccountId: string;
  cfAccountId: string;
  name: string;
  slug: string;
  vertical: string;
  city?: string;
  country?: string;
  scriptName: string;
  d1DatabaseId?: string | null;
  kvNamespaceId?: string | null;
  r2BucketName?: string | null;
  customDomain?: string | null;
  planTier: string;
  modules: string[];
  setupToken?: string;
  demoData?: boolean;
}

export interface DeployTenantResult {
  tenantId: string;
  scriptName: string;
  d1DatabaseId: string;
  kvNamespaceId: string;
  r2BucketName: string | null;
  r2Enabled: boolean;
  r2Warning?: string;
  url: string;
  deskUrl: string;
  adminUrl: string;
  deployedVersion: string;
  licenseJwt: string;
  setupToken?: string;
}

export function releaseFilesFromEnv(env: Env): ReleaseFetcher {
  return (path: string) => {
    if (!env.RELEASE) throw new Error('RELEASE asset binding is not configured on id Worker.');
    return env.RELEASE.fetch(new URL(`https://release.local/${path.replace(/^\/+/, '')}`));
  };
}

export async function loadReleaseManifest(files: ReleaseFetcher): Promise<CfReleaseManifest> {
  const res = await files('manifest.json');
  if (!res.ok) throw new Error(`Could not load tenant-node release manifest (${res.status}).`);
  return (await res.json()) as CfReleaseManifest;
}

export async function deployTenantWorker(
  env: Env,
  client: CloudflareClient,
  opts: DeployTenantOptions,
  files: ReleaseFetcher = releaseFilesFromEnv(env),
): Promise<DeployTenantResult> {
  const release = await loadReleaseManifest(files);

  let subdomain = '';
  try {
    subdomain = await client.getWorkersSubdomain(opts.cfAccountId);
  } catch (err) {
    if (!opts.customDomain) {
      throw new CloudflareError(
        'Cloudflare account has no workers.dev subdomain configured and no custom domain was provided.',
        400,
      );
    }
    throw err instanceof CloudflareError ? err : new CloudflareError(String(err), 400);
  }

  const d1DatabaseId =
    opts.d1DatabaseId || (await client.findOrCreateDatabase(opts.cfAccountId, `${opts.scriptName}-db`));
  const kvNamespaceId =
    opts.kvNamespaceId || (await client.findOrCreateKvNamespace(opts.cfAccountId, `${opts.scriptName}-kv`));

  const r2Result = opts.r2BucketName
    ? { bucketName: opts.r2BucketName, r2Enabled: true }
    : await client.tryFindOrCreateR2Bucket(opts.cfAccountId, `${opts.scriptName}-media`);

  if (opts.demoData && release.demoSql) {
    const sqlRes = await files(release.demoSql);
    if (sqlRes.ok) {
      await client.executeD1Sql(opts.cfAccountId, d1DatabaseId, await sqlRes.text());
    }
  }

  const assetsJwt = await client.uploadAssets(opts.cfAccountId, opts.scriptName, release, files);

  const issuedLicense = await issueTenantLicense(env, {
    tenantId: opts.tenantId,
    ownerAccountId: opts.ownerAccountId,
    cfAccountId: opts.cfAccountId,
    vertical: opts.vertical,
    planTier: opts.planTier,
    modules: opts.modules,
  });

  const issuer = idOrigin(env);
  const bindings: Record<string, unknown>[] = [
    { type: 'd1', name: 'DB', id: d1DatabaseId },
    { type: 'kv_namespace', name: 'KV', namespace_id: kvNamespaceId },
    { type: 'assets', name: 'ASSETS' },
    { type: 'plain_text', name: 'TENANT_ID', text: opts.tenantId },
    { type: 'plain_text', name: 'TENANT_VERTICAL', text: opts.vertical },
    { type: 'plain_text', name: 'TENANT_CITY', text: opts.city || '' },
    { type: 'plain_text', name: 'TENANT_COUNTRY', text: opts.country || '' },
    { type: 'plain_text', name: 'CHTH_ID_ORIGIN', text: issuer },
    { type: 'plain_text', name: 'CHTH_JWKS_URL', text: `${issuer}/.well-known/jwks.json` },
    { type: 'plain_text', name: 'AD_SERVE_URL', text: env.AD_SERVE_URL || 'https://chth.ad/serve' },
    { type: 'secret_text', name: 'LICENSE_JWT', text: issuedLicense.jwt },
  ];

  if (r2Result.r2Enabled && r2Result.bucketName) {
    bindings.push({ type: 'r2_bucket', name: 'MEDIA_R2', bucket_name: r2Result.bucketName });
  }
  if (opts.setupToken) {
    bindings.push({ type: 'secret_text', name: 'SETUP_TOKEN', text: opts.setupToken });
  }

  const metadata = {
    main_module: release.mainModule,
    compatibility_date: release.compatibilityDate,
    compatibility_flags: release.compatibilityFlags,
    bindings,
    keep_bindings: ['secret_text', 'secret_key'],
    assets: { jwt: assetsJwt, config: { run_worker_first: release.runWorkerFirst } },
    annotations: { 'workers/message': `CHTH Tenant OS ${release.version}` },
  };

  const workerFile = await files(release.mainModule);
  if (!workerFile.ok) throw new Error(`Worker bundle ${release.mainModule} missing in release.`);
  await client.putWorker(
    opts.cfAccountId,
    opts.scriptName,
    metadata,
    release.mainModule,
    await workerFile.arrayBuffer(),
  );

  await client.putSchedules(opts.cfAccountId, opts.scriptName, release.crons);
  if (subdomain) await client.enableSubdomain(opts.cfAccountId, opts.scriptName);
  if (opts.customDomain) {
    await client.attachSingleCustomDomain(opts.cfAccountId, opts.scriptName, opts.customDomain);
  }

  const baseUrl = opts.customDomain
    ? `https://${opts.customDomain}`
    : `https://${opts.scriptName}.${subdomain}.workers.dev`;

  return {
    tenantId: opts.tenantId,
    scriptName: opts.scriptName,
    d1DatabaseId,
    kvNamespaceId,
    r2BucketName: r2Result.bucketName,
    r2Enabled: r2Result.r2Enabled,
    r2Warning: r2Result.warning,
    url: baseUrl,
    deskUrl: `${baseUrl}/desk`,
    adminUrl: `${baseUrl}/admin`,
    deployedVersion: release.version,
    licenseJwt: issuedLicense.jwt,
    setupToken: opts.setupToken,
  };
}

/** Updates only the LICENSE_JWT secret on an already deployed tenant Worker. */
export async function pushTenantLicenseSecret(
  env: Env,
  client: CloudflareClient,
  tenant: {
    id: string;
    owner_account_id: string;
    cf_account_id: string;
    script_name: string;
    vertical: string;
  },
  planTier: string,
  modules: string[],
) {
  const issued = await issueTenantLicense(env, {
    tenantId: tenant.id,
    ownerAccountId: tenant.owner_account_id,
    cfAccountId: tenant.cf_account_id,
    vertical: tenant.vertical,
    planTier,
    modules,
  });
  await client.putSecret(tenant.cf_account_id, tenant.script_name, 'LICENSE_JWT', issued.jwt);
  return issued;
}

export function generateSetupToken(): string {
  return `stp_${rand(20)}`;
}
