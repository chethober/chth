import type { Env } from '../env';
import { randomUrlToken, sha256B64 } from './crypto';

export type CloudflareCredentials =
  | { kind: 'token'; token: string }
  | { kind: 'oauth'; accessToken: string; refreshToken: string; expiresAt: number; scope: string };

export const SCRIPTS_SCOPES = ['workers-scripts.write', 'workers-scripts.admin'];
const DEFAULT_SCOPES =
  'workers-scripts.admin workers-kv-storage.write d1.write workers-r2-storage.write account-settings.read zone.read workers-routes.write';

export const cfOauthConfigured = (env: Env) => Boolean(env.CF_OAUTH_CLIENT_ID);

const cfAuthUrl = (env: Env) => String(env.CF_OAUTH_AUTH_URL || 'https://dash.cloudflare.com/oauth2/auth');
const cfTokenUrl = (env: Env) => String(env.CF_OAUTH_TOKEN_URL || 'https://dash.cloudflare.com/oauth2/token');
const cfRevokeUrl = (env: Env) => String(env.CF_OAUTH_REVOKE_URL || 'https://dash.cloudflare.com/oauth2/revoke');

export function newCfVerifier(): string {
  return randomUrlToken(48);
}

export async function cfAuthorizeUrl(
  env: Env,
  redirectUri: string,
  state: string,
  verifier: string,
): Promise<string> {
  const url = new URL(cfAuthUrl(env));
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: env.CF_OAUTH_CLIENT_ID!,
    redirect_uri: redirectUri,
    scope: env.CF_OAUTH_SCOPES || DEFAULT_SCOPES,
    state,
    code_challenge: await sha256B64(verifier),
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

async function tokenRequest(
  env: Env,
  params: Record<string, string>,
): Promise<CloudflareCredentials & { kind: 'oauth' }> {
  const body = new URLSearchParams({ ...params, client_id: env.CF_OAUTH_CLIENT_ID! });
  if (env.CF_OAUTH_CLIENT_SECRET) body.set('client_secret', env.CF_OAUTH_CLIENT_SECRET);
  const res = await fetch(cfTokenUrl(env), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(`Cloudflare OAuth failed: ${data.error_description || data.error || `HTTP ${res.status}`}`);
  }
  return {
    kind: 'oauth',
    accessToken: data.access_token,
    refreshToken: data.refresh_token || params.refresh_token || '',
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    scope: data.scope || '',
  };
}

export function exchangeCfCode(env: Env, code: string, verifier: string, redirectUri: string) {
  return tokenRequest(env, {
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri,
  });
}

export function refreshCfToken(env: Env, creds: CloudflareCredentials & { kind: 'oauth' }) {
  if (!creds.refreshToken) throw new Error('Cloudflare OAuth refresh token missing.');
  return tokenRequest(env, { grant_type: 'refresh_token', refresh_token: creds.refreshToken });
}

export async function revokeCfCredentials(env: Env, creds: CloudflareCredentials): Promise<void> {
  if (creds.kind !== 'oauth' || !cfOauthConfigured(env)) return;
  const body = new URLSearchParams({
    token: creds.refreshToken || creds.accessToken,
    client_id: env.CF_OAUTH_CLIENT_ID!,
  });
  if (env.CF_OAUTH_CLIENT_SECRET) body.set('client_secret', env.CF_OAUTH_CLIENT_SECRET);
  await fetch(cfRevokeUrl(env), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  }).catch(() => {});
}
