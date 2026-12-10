import type { Env } from './env';
import { internalRequest, parseBody } from './internal-auth';
import { json, nowS, parseJson, rand } from './util';

const CODE_RE = /^[a-zA-Z0-9_-]{2,40}$/;

export function isValidTargetUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/** POST /internal/links — creates or updates a smart link / dynamic QR target */
export async function upsertLinkEndpoint(request: Request, env: Env): Promise<Response> {
  const sig = await internalRequest(request, env, ['app']);
  if (sig instanceof Response) return sig;
  const body = parseBody<{
    code?: string;
    ownerAccountId?: string;
    tenantId?: string | null;
    kind?: 'redirect' | 'table_qr' | 'menu_qr' | 'booking_qr' | 'campaign';
    targetUrl?: string;
    metadata?: Record<string, unknown>;
    expiresAt?: number | null;
  }>(sig.body);

  if (!body?.ownerAccountId || !isValidTargetUrl(body.targetUrl)) {
    return json({ ok: false, error: 'invalid_link_request' }, 400);
  }

  const code = body.code && CODE_RE.test(body.code) ? body.code : rand(6).toLowerCase();
  const kind = ['redirect', 'table_qr', 'menu_qr', 'booking_qr', 'campaign'].includes(String(body.kind))
    ? body.kind!
    : 'redirect';
  const now = nowS();

  await env.DB.prepare(
    `INSERT INTO short_links (code, owner_account_id, tenant_id, kind, target_url, metadata_json, clicks, active, expires_at, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, 1, ?7, ?8, ?8)
     ON CONFLICT(code) DO UPDATE SET
       target_url = excluded.target_url,
       metadata_json = excluded.metadata_json,
       kind = excluded.kind,
       active = 1,
       expires_at = excluded.expires_at,
       updated_at = excluded.updated_at
     WHERE short_links.owner_account_id = excluded.owner_account_id`,
  )
    .bind(
      code,
      body.ownerAccountId,
      body.tenantId ?? null,
      kind,
      body.targetUrl,
      JSON.stringify(body.metadata ?? {}),
      body.expiresAt ?? null,
      now,
    )
    .run();

  return json({ ok: true, code, shortUrl: `https://chth.me/l/${code}` });
}

/** POST /internal/links/list */
export async function listLinksEndpoint(request: Request, env: Env): Promise<Response> {
  const sig = await internalRequest(request, env, ['app']);
  if (sig instanceof Response) return sig;
  const body = parseBody<{ ownerAccountId?: string; tenantId?: string }>(sig.body);
  if (!body?.ownerAccountId) return json({ ok: false, error: 'invalid_request' }, 400);

  const stmt = body.tenantId
    ? env.DB.prepare('SELECT * FROM short_links WHERE owner_account_id = ? AND tenant_id = ? ORDER BY created_at DESC LIMIT 100').bind(body.ownerAccountId, body.tenantId)
    : env.DB.prepare('SELECT * FROM short_links WHERE owner_account_id = ? ORDER BY created_at DESC LIMIT 100').bind(body.ownerAccountId);
  const { results } = await stmt.all<Record<string, unknown>>();
  return json({
    ok: true,
    links: (results ?? []).map((r) => ({
      ...r,
      metadata: parseJson<Record<string, string>>(String(r.metadata_json || '{}'), {}),
      active: Boolean(r.active),
    })),
  });
}

/** POST /internal/links/delete */
export async function deleteLinkEndpoint(request: Request, env: Env): Promise<Response> {
  const sig = await internalRequest(request, env, ['app']);
  if (sig instanceof Response) return sig;
  const body = parseBody<{ ownerAccountId?: string; code?: string }>(sig.body);
  if (!body?.ownerAccountId || !body?.code) return json({ ok: false, error: 'invalid_request' }, 400);
  await env.DB.prepare('UPDATE short_links SET active = 0, updated_at = ? WHERE code = ? AND owner_account_id = ?')
    .bind(nowS(), body.code, body.ownerAccountId)
    .run();
  return json({ ok: true });
}

/** GET /api/links/resolve/:code — called by chth.me edge redirector (`/l/:code` & `/q/:code`) */
export async function resolveLinkEndpoint(request: Request, env: Env, code: string): Promise<Response> {
  if (!CODE_RE.test(code)) return json({ ok: false, error: 'invalid_code' }, 400);
  const row = await env.DB.prepare(
    'SELECT code, kind, target_url, metadata_json, active, expires_at FROM short_links WHERE code = ?',
  )
    .bind(code)
    .first<{
      code: string;
      kind: string;
      target_url: string;
      metadata_json: string;
      active: number;
      expires_at: number | null;
    }>();

  if (!row || !row.active || (row.expires_at && row.expires_at < nowS())) {
    return json({ ok: false, error: 'not_found' }, 404);
  }

  await env.DB.prepare('UPDATE short_links SET clicks = clicks + 1 WHERE code = ?').bind(code).run();

  const url = new URL(row.target_url);
  const incoming = new URL(request.url);
  // Forward dynamic query params (e.g. ?table=T4&loc=main) for QR table/location routing
  const meta = parseJson<Record<string, string>>(row.metadata_json, {});
  for (const [k, v] of Object.entries(meta)) {
    if (typeof v === 'string' && !url.searchParams.has(k)) url.searchParams.set(k, v);
  }
  for (const param of ['table', 'loc', 'location', 'ref']) {
    const val = incoming.searchParams.get(param);
    if (val) url.searchParams.set(param, val.slice(0, 64));
  }

  return json({ ok: true, targetUrl: url.toString(), kind: row.kind });
}
