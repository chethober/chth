export interface Env {
  DB: D1Database;
  /** Bot token of the admin bot (secret). */
  TELEGRAM_BOT_TOKEN: string;
  /** Telegram sends it with every webhook call (secret). */
  TELEGRAM_WEBHOOK_SECRET: string;
  /** Telegram user ids allowed to use the bot, comma separated. */
  ADMIN_IDS: string;
  /** JSON object: source id → that source's own HMAC secret (secret). */
  SOURCE_SECRETS: string;
  /** SOURCE_SECRET_<ID> (secret, e.g. SOURCE_SECRET_GYM) overrides that source's entry in
   *  SOURCE_SECRETS, so one source's secret can be rotated without re-entering the others. */
  /** Authorizes POST /setup, which registers the webhook and the command menu (secret). */
  SETUP_TOKEN?: string;
  /** JSON object: site id → { url, binding? } for the sites the hub pulls stats from. */
  SITES?: string;
  /** Hour (local, see UTC_OFFSET_MINUTES) the daily digest is sent at. Default 9. */
  DIGEST_HOUR?: string;
  /** Minutes east of UTC for "today" and the digest, e.g. 210 for Tehran. Default 0. */
  UTC_OFFSET_MINUTES?: string;
  /** Channel the bot posts release notes to: "@name", or a private channel's numeric id. Empty: off. */
  RELEASE_CHANNEL?: string;
  /** JSON object: GitHub repository → the product its `vX.Y.Z` release tags belong to. */
  RELEASE_REPOS?: string;
  /** GitHub token (secret). Reads releases (public repositories need none), and for the idea
   *  buttons: Issues read/write on every repository, Actions read/write on the hub repository. */
  GITHUB_TOKEN?: string;
  /** GitHub owner of the idea issues. Default chethober. */
  IDEAS_OWNER?: string;
  /** Repository holding the build queue issue and the ideas sync workflow. Default chth.hub. */
  IDEAS_QUEUE_REPO?: string;
  /** Service bindings named in SITES, e.g. GYM. */
  [binding: string]: unknown;
}

export interface SiteConfig { id: string; url: string; binding?: string }

export function adminIds(env: Env): number[] {
  return String(env.ADMIN_IDS ?? '').split(/[\s,]+/).map(Number).filter((n) => Number.isSafeInteger(n) && n > 0);
}

export function sourceSecrets(env: Env): Record<string, string> {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(env.SOURCE_SECRETS || '{}');
  } catch { /* a broken SOURCE_SECRETS still leaves the per-source overrides */ }
  const merged: Record<string, unknown> = { ...parsed };
  for (const [key, value] of Object.entries(env)) {
    const m = /^SOURCE_SECRET_([A-Z0-9_]+)$/.exec(key);
    if (m) merged[m[1].toLowerCase()] = value;
  }
  return Object.fromEntries(Object.entries(merged).filter(([, v]) => typeof v === 'string' && v.length >= 16)) as Record<string, string>;
}

export function sites(env: Env): SiteConfig[] {
  try {
    const parsed = JSON.parse(env.SITES || '{}') as Record<string, { url?: string; binding?: string }>;
    return Object.entries(parsed)
      .filter(([, v]) => v && typeof v.url === 'string')
      .map(([id, v]) => ({ id, url: v.url!.replace(/\/$/, ''), binding: v.binding }));
  } catch {
    return [];
  }
}

export const offsetMinutes = (env: Env) => Number(env.UTC_OFFSET_MINUTES) || 0;

/** Unix seconds at the start of the local day containing `now` (ms), `daysAgo` days back. */
export function dayStart(env: Env, now = Date.now(), daysAgo = 0): number {
  const off = offsetMinutes(env) * 60_000;
  const local = now + off;
  const start = local - (local % 86_400_000) - daysAgo * 86_400_000;
  return Math.floor((start - off) / 1000);
}

/** The local date (YYYY-MM-DD) and hour for `now`. */
export function localClock(env: Env, now = Date.now()) {
  const d = new Date(now + offsetMinutes(env) * 60_000);
  return { date: d.toISOString().slice(0, 10), hour: d.getUTCHours() };
}
