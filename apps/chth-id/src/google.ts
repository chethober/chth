// Google sign-in (OpenID Connect, authorization code + PKCE).
// The redirect URI is the host that started the round trip, so the __Host- cookie comes back
// to the same browser. Legacy hosts use ID_ORIGIN. chth.app uses https://chth.app/id.

import { b64urlDecode, pkcePair, randomToken } from '../../chth-hub/kit/src/auth-protocol.js';
import type { GoogleClaims } from './accounts';
import { idOrigin, type Env } from './env';
import { publicIdentityBase } from './mount';
import { createRequest, type LoginRequest } from './requests';
import { cookies, setCookie, sha256Hex } from './util';

export const GOOGLE_NONCE_COOKIE = '__Host-chth_g';
const STATE_TTL = 10 * 60;

export const googleRedirectUri = (env: Env, request?: Request) =>
  `${request ? publicIdentityBase(request, env) : idOrigin(env)}/oauth/google/callback`;

/**
 * Starts a Google round trip. The state row ties the callback to this browser through a cookie, so a
 * callback link opened in another browser (or planted by an attacker) is refused.
 */
export async function startGoogle(env: Env, request: Request, parent: string, purpose: 'login' | 'link', accountId?: string): Promise<{ url: string; cookie: string }> {
  const { verifier, challenge } = await pkcePair();
  const nonce = randomToken(16);
  const browser = randomToken(16);
  const id = await createRequest(env, 'google_state', {
    clientId: 'google', ttl: STATE_TTL, accountId, meta: { parent, purpose, verifier, nonce, browser: await sha256Hex(browser) },
  });
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
  u.searchParams.set('redirect_uri', googleRedirectUri(env, request));
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', 'openid email profile');
  u.searchParams.set('state', id);
  u.searchParams.set('nonce', nonce);
  u.searchParams.set('code_challenge', challenge);
  u.searchParams.set('code_challenge_method', 'S256');
  u.searchParams.set('prompt', 'select_account');
  return { url: u.toString(), cookie: setCookie(GOOGLE_NONCE_COOKIE, browser, STATE_TTL) };
}

export async function sameBrowser(request: Request, row: LoginRequest, meta: { browser?: string }) {
  const value = cookies(request)[GOOGLE_NONCE_COOKIE];
  return !!value && !!meta.browser && (await sha256Hex(value)) === meta.browser;
}

/** Trades the callback's code for the verified profile. Resolves to null for anything that doesn't check out. */
export async function exchangeGoogleCode(env: Env, request: Request, code: string, verifier: string, nonce: string): Promise<GoogleClaims | null> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: googleRedirectUri(env, request),
      grant_type: 'authorization_code', code_verifier: verifier,
    }),
  }).catch(() => null);
  if (!res?.ok) return null;
  const { id_token: idToken } = await res.json().catch(() => ({})) as { id_token?: string };
  if (!idToken) return null;
  // The token came straight from Google's token endpoint over TLS, so the claims need no signature check (OIDC Core 3.1.3.7).
  let claims: Record<string, any>;
  try { claims = JSON.parse(new TextDecoder().decode(b64urlDecode(idToken.split('.')[1]))); } catch { return null; }
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss)) return null;
  if (claims.aud !== env.GOOGLE_CLIENT_ID || claims.nonce !== nonce || !claims.sub) return null;
  if (typeof claims.exp !== 'number' || claims.exp * 1000 < Date.now()) return null;
  return {
    sub: String(claims.sub), email: claims.email, email_verified: claims.email_verified === true || claims.email_verified === 'true',
    name: claims.name, picture: claims.picture, locale: claims.locale,
  };
}
