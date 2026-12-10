export interface Env {
  DB: D1Database;
  /** The Worker's static files: language flags under /chth-flags. */
  ASSETS: Fetcher;
  /** Optional Assets binding holding packaged tenant-node release files (`manifest.json`, `server.js`, `assets/*`). */
  RELEASE?: Fetcher;
  /** Where this Worker answers; tokens and cookies are scoped to it. Default https://id.chth.me. */
  ID_ORIGIN?: string;
  /** Public origin for chth.app control plane UI & renewal links. */
  CHTH_APP_ORIGIN?: string;
  /** Public /serve URL for chth.ad injected into provisioned tenants. */
  AD_SERVE_URL?: string;
  /** Google OAuth client (secrets). */
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  /** @chththcbot's token (secret): initData checks and outbound notifications. */
  CHTHTHCBOT_TOKEN: string;
  /** Ed25519 private JWK for SSO id_tokens (secret). */
  ID_SIGNING_KEY: string;
  /** Ed25519 private JWK for tenant LICENSE_JWTs (secret). Falls back to ID_SIGNING_KEY if omitted. */
  LICENSE_SIGNING_KEY?: string;
  /** Public JWKs of retired signing keys still inside their lifetime, as a JSON array. */
  ID_PREVIOUS_PUBLIC_KEYS?: string;
  /** 32-byte base64 key used for AES-GCM v2 encryption of tenant Cloudflare credentials. */
  ENCRYPTION_KEY?: string;
  /** Optional Cloudflare OAuth2 app credentials for BYOC "Connect with Cloudflare". */
  CF_OAUTH_CLIENT_ID?: string;
  CF_OAUTH_CLIENT_SECRET?: string;
  CF_OAUTH_SCOPES?: string;
  /** JSON object: source id (app, ad, chththcbot, shop, gym) -> its HMAC secret. */
  SOURCE_SECRETS: string;
  /** JSON object: first-party client id -> { name, product, origins[] }. */
  FIRST_PARTY_CLIENTS?: string;
  CAFE?: Fetcher;
  DRAIN_BATCH?: string;
  [key: string]: unknown;
}

export const idOrigin = (env: Env) => (env.ID_ORIGIN || 'https://id.chth.me').replace(/\/$/, '');

export function sourceSecrets(env: Env): Record<string, string> {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(env.SOURCE_SECRETS || '{}');
  } catch { /* keep overrides */ }
  const merged: Record<string, unknown> = Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k.toLowerCase(), v]));
  for (const [key, value] of Object.entries(env)) {
    const m = /^SOURCE_SECRET_([A-Z0-9_]+)$/.exec(key);
    if (m) merged[m[1].toLowerCase()] = value;
  }
  return Object.fromEntries(Object.entries(merged).filter(([, v]) => typeof v === 'string' && v.length >= 16)) as Record<string, string>;
}
