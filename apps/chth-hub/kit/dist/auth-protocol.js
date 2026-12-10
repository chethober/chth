// Generated from the CHTH kit (chth.hub/kit) by `npm run sync`. Do not edit here: edit the kit and sync.
// CHTH ID's wire protocol, for the products that sign people in with it (Gym, Shop, a café's own
// Worker) and for id.chth.wtf itself: PKCE, the authorize URL, the code exchange, the signed
// id_token a café verifies, and the notification calls. No dependencies; only WebCrypto and fetch,
// so it runs in a Worker, in Node 20+ and in a browser.
//
//   first-party (Gym, Shop; confidential): /authorize -> callback?code -> POST /internal/id/token,
//     HMAC-signed with the product's secret, like the hub. The token response is the account.
//   café (public client on its own origin): /authorize -> callback?code -> POST /oauth/token with
//     the PKCE verifier. The response carries a signed id_token the café verifies against
//     CHTH_ID_PUBLIC_KEYS or id.chth.wtf/.well-known/jwks.json, with `aud` = the café's origin.
//
// Notifications are never part of sign-in. A product asks the person (kit/src/auth.js
// notifyOptInCardHtml) after Telegram is linked, then sends through notifyAccount() or, for
// cafés, cafeNotify() with the capability token the opt-in returned.

import { signedHeaders } from './hub.js';

export const ID_ORIGIN = 'https://id.chth.me';
/** First-party products return to this path on their own origin. */
export const CALLBACK_PATH = '/api/auth/chth/callback';
export const ID_TOKEN_TTL_SECONDS = 300;

/**
 * The public key(s) a café pins to verify id_tokens, as JWKs with a `kid`. Empty until the real
 * signing key exists (hub/id/scripts/gen-signing-key.mjs); cafés can also read
 * `${ID_ORIGIN}/.well-known/jwks.json` and cache it. Rotation: add the new key, keep the old one.
 * @type {readonly { kty: 'OKP', crv: 'Ed25519', x: string, kid: string }[]}
 */
export const CHTH_ID_PUBLIC_KEYS = Object.freeze([{"kty":"OKP","crv":"Ed25519","x":"vn8JEIQnd5WiQ9SiGWB3BHXVMVtbRrRSASjMhRtTPBE","kid":"chth-id-2026-11-27"},{"kty":"OKP","crv":"Ed25519","x":"FEiZuOoUBFye0-s-tiquoBXx3Ap8Kj_JKsfcF49Y0LA","kid":"chth-lic-2026-12-07"}]);

const te = new TextEncoder();
const td = new TextDecoder();

export const b64urlEncode = (bytes) => {
  let s = '';
  for (const b of bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const b64urlDecode = (text) => {
  const s = atob(String(text).replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(String(text).length / 4) * 4, '='));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Random URL-safe text with `bytes` bytes of entropy (32 by default). */
export const randomToken = (bytes = 32) => b64urlEncode(crypto.getRandomValues(new Uint8Array(bytes)));

/** A PKCE pair (S256): keep `verifier` server-side, send `challenge` in /authorize. */
export async function pkcePair() {
  const verifier = randomToken(32);
  return { verifier, challenge: await pkceChallenge(verifier) };
}
export async function pkceChallenge(verifier) {
  return b64urlEncode(new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(verifier))));
}

/**
 * The URL that starts a sign-in on CHTH ID.
 * @param {{ idOrigin?: string, clientId: string, redirectUri: string, state: string, codeChallenge: string, scope?: string[], locale?: string, nonce?: string }} p
 */
export function authorizeUrl(p) {
  const u = new URL('/authorize', p.idOrigin ?? ID_ORIGIN);
  u.searchParams.set('client_id', p.clientId);
  u.searchParams.set('redirect_uri', p.redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('state', p.state);
  u.searchParams.set('code_challenge', p.codeChallenge);
  u.searchParams.set('code_challenge_method', 'S256');
  u.searchParams.set('scope', (p.scope ?? ['profile']).join(' '));
  if (p.locale) u.searchParams.set('ui_locales', p.locale);
  if (p.nonce) u.searchParams.set('nonce', p.nonce);
  return u.toString();
}

const idUrl = (o, path) => new URL(path, o.idOrigin ?? ID_ORIGIN).toString();
const send = (o) => o.fetch ?? ((...a) => fetch(...a));

async function readJson(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error ?? `chth-id ${res.status}`), { status: res.status, body });
  return body;
}

/**
 * First-party code exchange (server to server, signed with the product's secret). Resolves to
 * `{ account_id, name, picture, email?, email_verified?, locale, providers: ['google'|'telegram'],
 * telegram: { linked, handle }, plan, aliases: [...] }`.
 * @param {{ idOrigin?: string, source: string, secret: string, clientId: string, code: string, codeVerifier: string, redirectUri: string, fetch?: typeof fetch }} o
 */
export async function exchangeFirstPartyCode(o) {
  const url = idUrl(o, '/internal/id/token');
  const body = JSON.stringify({ client_id: o.clientId, code: o.code, code_verifier: o.codeVerifier, redirect_uri: o.redirectUri });
  const headers = await signedHeaders({ source: o.source, secret: o.secret, url, body });
  return readJson(await send(o)(url, { method: 'POST', headers, body }));
}

/**
 * A café's code exchange (public client: the PKCE verifier is the proof). Resolves to
 * `{ id_token, expires_in, optin_ticket }`; verify id_token with verifyIdToken().
 * @param {{ idOrigin?: string, clientId: string, code: string, codeVerifier: string, redirectUri: string, fetch?: typeof fetch }} o
 */
export async function exchangeCafeCode(o) {
  const body = JSON.stringify({ grant_type: 'authorization_code', client_id: o.clientId, code: o.code, code_verifier: o.codeVerifier, redirect_uri: o.redirectUri });
  return readJson(await send(o)(idUrl(o, '/oauth/token'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }));
}

// ---------------------------------------------------------------- id_token (EdDSA JWS)

const ED = { name: 'Ed25519' };
const pub = (jwk) => ({ kty: 'OKP', crv: 'Ed25519', x: jwk.x });

/** Signs claims as a compact JWS with an Ed25519 private JWK (`kid` required). */
export async function signIdToken(privateJwk, claims) {
  const header = { alg: 'EdDSA', typ: 'JWT', kid: privateJwk.kid };
  const input = `${b64urlEncode(te.encode(JSON.stringify(header)))}.${b64urlEncode(te.encode(JSON.stringify(claims)))}`;
  const key = await crypto.subtle.importKey('jwk', privateJwk, ED, false, ['sign']);
  return `${input}.${b64urlEncode(new Uint8Array(await crypto.subtle.sign(ED, key, te.encode(input))))}`;
}

/**
 * Verifies a CHTH ID id_token: the signature against a pinned or fetched key, `iss`, `aud` (this
 * café's origin), expiry and, when given, `nonce`.
 * @param {string} token
 * @param {{ keys?: readonly { x: string, kid?: string }[], audience: string, issuer?: string, nonce?: string, now?: number, leewaySeconds?: number }} o
 * @returns {Promise<{ ok: true, claims: Record<string, any> } | { ok: false, error: string }>}
 */
export async function verifyIdToken(token, o) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3) return { ok: false, error: 'malformed' };
  let header; let claims;
  try {
    header = JSON.parse(td.decode(b64urlDecode(parts[0])));
    claims = JSON.parse(td.decode(b64urlDecode(parts[1])));
  } catch { return { ok: false, error: 'malformed' }; }
  if (header.alg !== 'EdDSA') return { ok: false, error: 'alg' };
  const keys = (o.keys ?? CHTH_ID_PUBLIC_KEYS).filter((k) => !header.kid || !k.kid || k.kid === header.kid);
  let valid = false;
  for (const jwk of keys) {
    try {
      const key = await crypto.subtle.importKey('jwk', pub(jwk), ED, false, ['verify']);
      if (await crypto.subtle.verify(ED, key, b64urlDecode(parts[2]), te.encode(`${parts[0]}.${parts[1]}`))) { valid = true; break; }
    } catch { /* try the next key */ }
  }
  if (!valid) return { ok: false, error: 'signature' };
  const now = Math.floor((o.now ?? Date.now()) / 1000);
  const leeway = o.leewaySeconds ?? 60;
  if (claims.iss !== (o.issuer ?? ID_ORIGIN)) return { ok: false, error: 'iss' };
  if (claims.aud !== o.audience) return { ok: false, error: 'aud' };
  if (typeof claims.exp !== 'number' || claims.exp + leeway < now) return { ok: false, error: 'expired' };
  if (typeof claims.iat === 'number' && claims.iat - leeway > now) return { ok: false, error: 'iat' };
  if (o.nonce !== undefined && claims.nonce !== o.nonce) return { ok: false, error: 'nonce' };
  return { ok: true, claims };
}

/** Signs a tenant LICENSE_JWT (`typ: 'chth-license+jwt'`) with an Ed25519 private JWK. */
export async function signLicenseToken(privateJwk, claims) {
  const header = { alg: 'EdDSA', typ: 'chth-license+jwt', kid: privateJwk.kid };
  const input = `${b64urlEncode(te.encode(JSON.stringify(header)))}.${b64urlEncode(te.encode(JSON.stringify(claims)))}`;
  const key = await crypto.subtle.importKey('jwk', privateJwk, ED, false, ['sign']);
  return `${input}.${b64urlEncode(new Uint8Array(await crypto.subtle.sign(ED, key, te.encode(input))))}`;
}

/** Verifies a LICENSE_JWT signature and claims (returning expired=true instead of failing when ignoreExpiration is true). */
export async function verifyLicenseToken(token, o = {}) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3) return { ok: false, error: 'malformed' };
  let header; let claims;
  try {
    header = JSON.parse(td.decode(b64urlDecode(parts[0])));
    claims = JSON.parse(td.decode(b64urlDecode(parts[1])));
  } catch { return { ok: false, error: 'malformed' }; }
  if (header.alg !== 'EdDSA') return { ok: false, error: 'alg' };
  const keys = (o.keys ?? CHTH_ID_PUBLIC_KEYS).filter((k) => !header.kid || !k.kid || k.kid === header.kid);
  let valid = false;
  for (const jwk of keys) {
    try {
      const key = await crypto.subtle.importKey('jwk', pub(jwk), ED, false, ['verify']);
      if (await crypto.subtle.verify(ED, key, b64urlDecode(parts[2]), te.encode(`${parts[0]}.${parts[1]}`))) { valid = true; break; }
    } catch { /* try next key */ }
  }
  if (!valid) return { ok: false, error: 'signature' };
  const now = Math.floor((o.now ?? Date.now()) / 1000);
  const leeway = o.leewaySeconds ?? 60;
  if (o.issuer && claims.iss !== o.issuer) return { ok: false, error: 'iss' };
  const expired = typeof claims.exp !== 'number' || claims.exp + leeway < now;
  if (expired && !o.ignoreExpiration) return { ok: false, error: 'expired' };
  return { ok: true, claims, expired };
}

// ---------------------------------------------------------------- notifications

/**
 * Every message CHTH ID will send, and the consent scope it needs. `data` uses the field names of
 * the bot's notification table (chththcbot/docs/id-interface.md); `url` may sit in `data`. A product names the template
 * and gives `data`; the words, the language and the Mute button are CHTH ID's. `scope` is the
 * per-product switch (product_notify_prefs), off until the person turns it on.
 */
export const NOTIFY_TEMPLATES = Object.freeze({
  'shop.order_paid': { product: 'shop', scope: 'shop_buyer', required: ['order'] },
  'shop.order_status': { product: 'shop', scope: 'shop_buyer', required: ['order', 'status'] },
  'shop.seller_sale': { product: 'shop', scope: 'shop_seller', required: ['item'] },
  'shop.payout_sent': { product: 'shop', scope: 'shop_seller', required: ['amount'] },
  'gym.workout_reminder': { product: 'gym', scope: 'gym_reminders', required: [] },
});

/** Café messages go out through capability tokens, never through an account id. */
export const CAFE_NOTIFY_TEMPLATES = Object.freeze({
  'cafe.order_status': { scope: 'transactional', required: ['order', 'status'] },
  'cafe.booking_status': { scope: 'transactional', required: ['event', 'status'] },
  'cafe.promotion': { scope: 'promo', required: ['title'] },
});
export const CAFE_ORDER_STATUSES = Object.freeze(['processing', 'preparing', 'ready', 'completed', 'cancelled']);
export const CAFE_BOOKING_STATUSES = Object.freeze(['confirmed', 'declined', 'cancelled']);

/**
 * Sends one first-party notification (signed, server to server). Resolves to `{ ok, queued }`;
 * `skipped` explains a send that didn't happen ('not_linked', 'not_opted_in', 'muted').
 * @param {{ idOrigin?: string, source: string, secret: string, accountId: string, template: keyof typeof NOTIFY_TEMPLATES, data?: Record<string, string|number>, dedupeKey?: string, url?: string, fetch?: typeof fetch }} o
 */
export async function notifyAccount(o) {
  const spec = NOTIFY_TEMPLATES[o.template];
  if (!spec) throw new Error(`unknown template ${o.template}`);
  const url = idUrl(o, '/internal/id/notify');
  const body = JSON.stringify({ account_id: o.accountId, template: o.template, data: o.data ?? {}, dedupe_key: o.dedupeKey, url: o.url });
  const headers = await signedHeaders({ source: o.source, secret: o.secret, url, body });
  return readJson(await send(o)(url, { method: 'POST', headers, body }));
}

/**
 * Sets (or with `prefs` omitted, reads) one account's notification switches for a product, on
 * behalf of that product's own settings screen. Turning a switch on needs a linked Telegram.
 * @param {{ idOrigin?: string, source: string, secret: string, accountId: string, prefs?: Record<string, boolean>, fetch?: typeof fetch }} o
 */
export async function accountPrefs(o) {
  const url = idUrl(o, '/internal/id/prefs');
  const body = JSON.stringify({ account_id: o.accountId, ...(o.prefs ? { prefs: o.prefs } : {}) });
  const headers = await signedHeaders({ source: o.source, secret: o.secret, url, body });
  return readJson(await send(o)(url, { method: 'POST', headers, body }));
}

/**
 * Café: turn the opt-in ticket from /oauth/token into a notification token, or learn that the
 * person must link Telegram first. `prefs` are the café's two switches.
 * Resolves to `{ status: 'ok', notify_token } | { status: 'needs_telegram', deep_link, poll_url }`.
 * @param {{ idOrigin?: string, ticket: string, origin: string, prefs: { allow_transactional?: boolean, allow_promos?: boolean }, fetch?: typeof fetch }} o
 */
export async function cafeOptin(o) {
  return readJson(await send(o)(idUrl(o, '/api/cafe-optin'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket: o.ticket, origin: o.origin, prefs: o.prefs }),
  }));
}

/**
 * Café: a guest order's Telegram tracking link. No account, no web login: the `ord_` token covers
 * this one order. Resolves to `{ deep_link, token }`: the link is https://t.me/chththcbot?start=ord_..., the token is the `ord_...` bearer for cafeNotify.
 * @param {{ idOrigin?: string, orderId: string, origin: string, orderNumber?: string, trackingUrl?: string, cafeName?: string, fetch?: typeof fetch }} o
 */
export async function cafeOrderLink(o) {
  return readJson(await send(o)(idUrl(o, '/api/cafe-order-link'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ order_id: o.orderId, origin: o.origin, order_number: o.orderNumber, tracking_url: o.trackingUrl, cafe_name: o.cafeName }),
  }));
}

/**
 * Café: send one message with a capability token (`cnt_...` from the opt-in, or `ord_...` from
 * the order link). Resolves to `{ ok, queued }` or `{ ok: false, skipped }`.
 * @param {{ idOrigin?: string, token: string, template: keyof typeof CAFE_NOTIFY_TEMPLATES, data?: Record<string, string>, fetch?: typeof fetch }} o
 */
export async function cafeNotify(o) {
  if (!CAFE_NOTIFY_TEMPLATES[o.template]) throw new Error(`unknown template ${o.template}`);
  return readJson(await send(o)(idUrl(o, '/api/cafe-notify'), {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${o.token}` }, body: JSON.stringify({ template: o.template, data: o.data ?? {} }),
  }));
}
