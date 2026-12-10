import { signLicenseToken, verifyLicenseToken, type PrivateJwk, type PublicJwk } from '../../chth-hub/kit/src/auth-protocol.js';
import { idOrigin, type Env } from './env';
import { internalRequest, parseBody } from './internal-auth';
import { json, nowS, parseJson, rand } from './util';

export interface IssueLicenseInput {
  tenantId: string;
  ownerAccountId: string;
  cfAccountId: string;
  vertical: string;
  planTier: string;
  modules: string[];
  maxStaff?: number;
  maxLocations?: number;
  expiresInDays?: number;
  graceDays?: number;
  paymentProvider?: string | null;
  externalSubscriptionId?: string | null;
}

export function signingKeyForLicense(env: Env): PrivateJwk | null {
  const dedicated = parseJson<PrivateJwk | null>(env.LICENSE_SIGNING_KEY, null);
  if (dedicated?.d && dedicated?.x) return dedicated;
  const shared = parseJson<PrivateJwk | null>(env.ID_SIGNING_KEY, null);
  return shared?.d && shared?.x ? shared : null;
}

export async function issueTenantLicense(
  env: Env,
  input: IssueLicenseInput,
): Promise<{ jti: string; jwt: string; expiresAt: number; graceUntil: number; version: number }> {
  const key = signingKeyForLicense(env);
  if (!key) throw new Error('LICENSE_SIGNING_KEY / ID_SIGNING_KEY is not configured.');

  const now = nowS();
  const expiresAt = now + (input.expiresInDays ?? 30) * 86400;
  const graceUntil = expiresAt + (input.graceDays ?? 7) * 86400;
  const existing = await env.DB.prepare('SELECT id, jwt_version FROM licenses WHERE tenant_id = ?')
    .bind(input.tenantId)
    .first<{ id: string; jwt_version: number }>();

  const version = (existing?.jwt_version ?? 0) + 1;
  const jti = `lic_${rand(18)}`;
  const id = existing?.id || `licrec_${rand(16)}`;
  const maxStaff = input.maxStaff ?? (input.planTier === 'enterprise' ? 100 : input.planTier === 'pro' ? 25 : 5);
  const maxLocations = input.maxLocations ?? (input.planTier === 'enterprise' ? 20 : input.planTier === 'pro' ? 3 : 1);

  await env.DB.prepare(
    `INSERT INTO licenses (id, tenant_id, owner_account_id, plan_tier, modules_json, max_staff, max_locations, status, jti, jwt_version, issued_at, expires_at, grace_until, payment_provider, external_subscription_id, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'active', ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?10)
     ON CONFLICT(tenant_id) DO UPDATE SET
       plan_tier = excluded.plan_tier,
       modules_json = excluded.modules_json,
       max_staff = excluded.max_staff,
       max_locations = excluded.max_locations,
       status = 'active',
       jti = excluded.jti,
       jwt_version = excluded.jwt_version,
       issued_at = excluded.issued_at,
       expires_at = excluded.expires_at,
       grace_until = excluded.grace_until,
       payment_provider = COALESCE(excluded.payment_provider, licenses.payment_provider),
       external_subscription_id = COALESCE(excluded.external_subscription_id, licenses.external_subscription_id),
       updated_at = excluded.updated_at`,
  )
    .bind(
      id,
      input.tenantId,
      input.ownerAccountId,
      input.planTier,
      JSON.stringify(input.modules),
      maxStaff,
      maxLocations,
      jti,
      version,
      now,
      expiresAt,
      graceUntil,
      input.paymentProvider ?? null,
      input.externalSubscriptionId ?? null,
    )
    .run();

  const claims = {
    iss: idOrigin(env),
    sub: input.tenantId,
    aud: 'chth-tenant-node',
    iat: now,
    exp: expiresAt,
    jti,
    ver: version,
    tenant_id: input.tenantId,
    cf_account_id: input.cfAccountId,
    vertical: input.vertical,
    tier: input.planTier,
    modules: input.modules,
    grace_until: graceUntil,
    limits: { max_staff: maxStaff, max_locations: maxLocations },
  };

  const jwt = await signLicenseToken(key, claims);
  return { jti, jwt, expiresAt, graceUntil, version };
}

/** POST /internal/license/issue (signed by app) */
export async function issueLicenseEndpoint(request: Request, env: Env): Promise<Response> {
  const sig = await internalRequest(request, env, ['app']);
  if (sig instanceof Response) return sig;
  const body = parseBody<IssueLicenseInput>(sig.body);
  if (!body?.tenantId || !body.ownerAccountId || !body.cfAccountId || !Array.isArray(body.modules)) {
    return json({ ok: false, error: 'invalid_request' }, 400);
  }
  const issued = await issueTenantLicense(env, body);
  return json({ ok: true, ...issued });
}

/** POST /internal/license/revoke (signed by app) */
export async function revokeLicenseEndpoint(request: Request, env: Env): Promise<Response> {
  const sig = await internalRequest(request, env, ['app']);
  if (sig instanceof Response) return sig;
  const body = parseBody<{ tenantId?: string; jti?: string; reason?: string }>(sig.body);
  if (!body?.tenantId && !body?.jti) return json({ ok: false, error: 'invalid_request' }, 400);
  const row = body.jti
    ? await env.DB.prepare('SELECT tenant_id, jti FROM licenses WHERE jti = ?').bind(body.jti).first<{ tenant_id: string; jti: string }>()
    : await env.DB.prepare('SELECT tenant_id, jti FROM licenses WHERE tenant_id = ?').bind(body.tenantId!).first<{ tenant_id: string; jti: string }>();
  if (!row) return json({ ok: false, error: 'not_found' }, 404);

  const now = nowS();
  await env.DB.batch([
    env.DB.prepare("UPDATE licenses SET status = 'revoked', updated_at = ? WHERE jti = ?").bind(now, row.jti),
    env.DB.prepare('INSERT OR IGNORE INTO license_revocations (jti, tenant_id, reason, revoked_at) VALUES (?, ?, ?, ?)')
      .bind(row.jti, row.tenant_id, String(body.reason || 'revoked').slice(0, 200), now),
  ]);
  return json({ ok: true, tenantId: row.tenant_id, jti: row.jti });
}

/** POST /api/license/refresh — called by a tenant Worker presenting its current/expired LICENSE_JWT */
export async function refreshLicenseEndpoint(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  const body = parseBody<{ token?: string }>(await request.text());
  if (!body?.token) return json({ ok: false, error: 'missing_token' }, 400);

  const key = signingKeyForLicense(env);
  if (!key) return json({ ok: false, error: 'server_error' }, 500);

  const keys: PublicJwk[] = [{ kty: 'OKP', crv: 'Ed25519', x: key.x, kid: key.kid }];
  keys.push(...parseJson<PublicJwk[]>(env.ID_PREVIOUS_PUBLIC_KEYS, []).filter((k) => k?.x));

  const verified = await verifyLicenseToken(body.token, { keys, issuer: idOrigin(env), ignoreExpiration: true });
  if (!verified.ok) return json({ ok: false, error: verified.error }, 401);

  const tenantId = String(verified.claims.tenant_id || '');
  const jti = String(verified.claims.jti || '');
  const revoked = await env.DB.prepare('SELECT 1 FROM license_revocations WHERE jti = ?').bind(jti).first();
  if (revoked) return json({ ok: false, error: 'license_revoked' }, 403);

  const lic = await env.DB.prepare(
    'SELECT l.*, t.cf_account_id, t.vertical FROM licenses l JOIN tenants t ON t.id = l.tenant_id WHERE l.tenant_id = ?',
  )
    .bind(tenantId)
    .first<{
      owner_account_id: string;
      cf_account_id: string;
      vertical: string;
      plan_tier: string;
      modules_json: string;
      max_staff: number;
      max_locations: number;
      status: string;
      expires_at: number;
    }>();

  if (!lic || lic.status === 'revoked') return json({ ok: false, error: 'license_unavailable' }, 403);
  if (lic.status === 'expired' || lic.expires_at < nowS()) return json({ ok: false, error: 'license_expired' }, 402);

  const issued = await issueTenantLicense(env, {
    tenantId,
    ownerAccountId: lic.owner_account_id,
    cfAccountId: lic.cf_account_id,
    vertical: lic.vertical,
    planTier: lic.plan_tier,
    modules: parseJson<string[]>(lic.modules_json, []),
    maxStaff: lic.max_staff,
    maxLocations: lic.max_locations,
    expiresInDays: Math.max(1, Math.ceil((lic.expires_at - nowS()) / 86400)),
  });
  return json({ ok: true, ...issued });
}
