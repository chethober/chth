// Code exchange. First-party products (gym, shop) are confidential clients: a signed server call returns
// the account. Cafés are public clients: PKCE is the proof and the answer is an Ed25519 id_token.

import { ID_TOKEN_TTL_SECONDS, b64urlEncode, signIdToken, type PrivateJwk, type PublicJwk } from '../../chth-hub/kit/src/auth-protocol.js';
import { accountPayload, getAccount } from './accounts';
import { resolveClientAsync, type Client } from './clients';
import { idOrigin, type Env } from './env';
import { internalRequest, parseBody } from './internal-auth';
import { metaOf, takeRequest } from './requests';
import { cafeRef } from './scopes';
import { allow, clientIp, json, nowS, parseJson, rand, sha256Hex } from './util';

interface Redeemed { client: Client; accountId: string; scopes: string[]; nonce: string | null; sharePhone: boolean }

/** Spends an authorization code. Everything must match what /authorize recorded, or the code is wasted. */
async function redeem(env: Env, b: Record<string, unknown>): Promise<Redeemed | { error: string }> {
  const clientId = String(b.client_id ?? ''); const code = String(b.code ?? ''); const verifier = String(b.code_verifier ?? ''); const redirectUri = String(b.redirect_uri ?? '');
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) return { error: 'invalid_grant' };
  const row = await takeRequest(env, code, 'oauth_code');
  if (!row) return { error: 'invalid_grant' };
  const client = await resolveClientAsync(env, clientId, redirectUri);
  if (!client || row.client_id !== clientId || row.redirect_uri !== redirectUri || !row.account_id) return { error: 'invalid_grant' };
  const digest = b64urlEncode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  if (digest !== row.code_challenge) return { error: 'invalid_grant' };
  const meta = metaOf<{ nonce?: string | null; share_phone?: boolean }>(row);
  return { client, accountId: row.account_id, scopes: parseJson<string[]>(row.scopes_json, ['profile']), nonce: meta.nonce ?? null, sharePhone: meta.share_phone === true };
}

/** POST /internal/id/token (signed by the product). */
export async function firstPartyToken(request: Request, env: Env): Promise<Response> {
  const sig = await internalRequest(request, env, ['app', 'ad', 'gym', 'shop', ...Object.keys(parseJson<Record<string, unknown>>(env.FIRST_PARTY_CLIENTS, {}))]);
  if (sig instanceof Response) return sig;
  const body = parseBody<Record<string, unknown>>(sig.body);
  if (!body) return json({ error: 'invalid_request' }, 400);
  const r = await redeem(env, body);
  if ('error' in r) return json(r, 400);
  if (r.client.kind !== 'first_party' || r.client.source !== sig.source) return json({ error: 'invalid_client' }, 403);
  const account = await getAccount(env, r.accountId);
  if (!account) return json({ error: 'invalid_grant' }, 400);
  return json(await accountPayload(env, account, { email: true }));
}

/** POST /oauth/token (a tenant's server; no secret, the PKCE verifier proves it). */
export async function cafeToken(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await allow(env, `token:${clientIp(request)}`, 60, 60))) return json({ error: 'rate_limited' }, 429);
  const text = await request.text();
  const type = request.headers.get('Content-Type') ?? '';
  const body = type.includes('json') ? parseBody<Record<string, unknown>>(text) : Object.fromEntries(new URLSearchParams(text));
  if (!body || (body.grant_type && body.grant_type !== 'authorization_code')) return json({ error: 'invalid_request' }, 400);
  const r = await redeem(env, body);
  if ('error' in r) return json(r, 400);
  if (r.client.kind !== 'cafe') return json({ error: 'invalid_client' }, 403);
  const account = await getAccount(env, r.accountId);
  if (!account) return json({ error: 'invalid_grant' }, 400);

  const payload = await accountPayload(env, account, { email: r.scopes.includes('email') });
  const granted = r.scopes.filter((s) => s !== 'phone' || (r.sharePhone && !!account.phone_norm));
  const now = nowS();
  const ticket = `otk_${rand(24)}`;
  const origin = r.client.origin;
  await env.DB.prepare(`INSERT INTO cafe_grants (account_id, cafe_origin, cafe_name, cafe_ref, scopes_json, ticket_hash, ticket_expires_at, created_at, last_used_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
    ON CONFLICT(account_id, cafe_origin) DO UPDATE SET cafe_name = excluded.cafe_name, scopes_json = excluded.scopes_json, ticket_hash = excluded.ticket_hash,
      ticket_expires_at = excluded.ticket_expires_at, last_used_at = excluded.last_used_at, revoked_at = NULL`)
    .bind(account.id, origin, r.client.name, await cafeRef(origin), JSON.stringify(granted), await sha256Hex(ticket), now + 3600, now).run();

  const claims: Record<string, unknown> = {
    iss: idOrigin(env), aud: origin, sub: account.id, iat: now, exp: now + ID_TOKEN_TTL_SECONDS, ...(r.nonce ? { nonce: r.nonce } : {}),
    name: account.display_name, picture: account.avatar_url, locale: account.locale, telegram_linked: payload.telegram.linked,
    ...(payload.email ? { email: payload.email, email_verified: true } : {}),
    ...(granted.includes('phone') && account.phone_norm ? { phone: account.phone_norm } : {}),
  };
  const key = parseJson<PrivateJwk | null>(env.ID_SIGNING_KEY, null);
  if (!key?.d) return json({ error: 'server_error' }, 500);
  return json({ id_token: await signIdToken(key, claims), token_type: 'id_token', expires_in: ID_TOKEN_TTL_SECONDS, optin_ticket: ticket });
}

/** GET /.well-known/jwks.json — publishes active ID + License signing public keys + retired keys. */
export async function jwks(env: Env): Promise<Response> {
  const keys: PublicJwk[] = [];
  const seenKids = new Set<string>();
  const addKey = (k: PublicJwk | null | undefined) => {
    if (!k?.x) return;
    const key = `${k.kid ?? ''}:${k.x}`;
    if (seenKids.has(key)) return;
    seenKids.add(key);
    keys.push({ kty: 'OKP', crv: 'Ed25519', x: k.x, kid: k.kid });
  };
  addKey(parseJson<PrivateJwk | null>(env.ID_SIGNING_KEY, null));
  addKey(parseJson<PrivateJwk | null>(env.LICENSE_SIGNING_KEY, null));
  for (const prev of parseJson<PublicJwk[]>(env.ID_PREVIOUS_PUBLIC_KEYS, [])) addKey(prev);
  try {
    const dbKeys = await env.DB.prepare("SELECT public_jwk_json FROM signing_keys WHERE status IN ('active','retired')").all<{ public_jwk_json: string }>();
    for (const row of dbKeys.results ?? []) addKey(parseJson<PublicJwk | null>(row.public_jwk_json, null));
  } catch { /* signing_keys table optional during early boot */ }
  return json({ keys: keys.map((k) => ({ ...k, alg: 'EdDSA', use: 'sig' })) }, 200, { 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' });
}

