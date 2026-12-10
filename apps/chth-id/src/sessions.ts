// Browser sessions on id.chth.wtf: the __Host-chth_sso cookie holds a random value, D1 holds its hash.

import type { Env } from './env';
import { clearCookie, cookies, deviceLabel, nowS, parseJson, rand, setCookie, sha256Hex } from './util';
import { getAccount, type Account } from './accounts';

export const SESSION_COOKIE = '__Host-chth_sso';
export const SESSION_TTL = 30 * 86400;
const TOUCH_AFTER = 3600;

export interface Session { id_hash: string; account_id: string; device_label: string; ip_country: string | null; sites_json: string; created_at: number; last_seen_at: number; expires_at: number }

/** What the bot and notifications call a session: the first 16 hex characters of its hash. */
export const publicSessionId = (idHash: string) => idHash.slice(0, 16);

export async function createSession(env: Env, request: Request, accountId: string): Promise<{ cookie: string; publicId: string; label: string; country: string | null; newDevice: boolean }> {
  const value = rand(32);
  const now = nowS();
  const label = deviceLabel(request.headers.get('User-Agent') ?? '');
  const country = request.headers.get('CF-IPCountry');
  const known = await env.DB.prepare('SELECT 1 AS k FROM auth_sessions WHERE account_id = ? AND device_label = ? AND expires_at > ? LIMIT 1').bind(accountId, label, now).first();
  const hash = await sha256Hex(value);
  await env.DB.prepare('INSERT INTO auth_sessions (id_hash, account_id, device_label, ip_country, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(hash, accountId, label, country, now, now, now + SESSION_TTL).run();
  return { cookie: setCookie(SESSION_COOKIE, value, SESSION_TTL), publicId: publicSessionId(hash), label, country, newDevice: !known };
}

/** The signed-in account for this browser, or null. A live session slides forward once an hour. */
export async function currentSession(env: Env, request: Request): Promise<{ session: Session; account: Account } | null> {
  const value = cookies(request)[SESSION_COOKIE];
  if (!value) return null;
  const hash = await sha256Hex(value);
  const session = await env.DB.prepare('SELECT * FROM auth_sessions WHERE id_hash = ? AND expires_at > ?').bind(hash, nowS()).first<Session>();
  if (!session) return null;
  const account = await getAccount(env, session.account_id);
  if (!account) return null;
  const now = nowS();
  if (now - session.last_seen_at > TOUCH_AFTER) {
    await env.DB.prepare('UPDATE auth_sessions SET last_seen_at = ?, expires_at = ? WHERE id_hash = ?').bind(now, now + SESSION_TTL, hash).run();
  }
  return { session, account };
}

export async function noteSite(env: Env, session: Session, site: string) {
  const sites = parseJson<string[]>(session.sites_json, []);
  if (sites.includes(site)) return;
  await env.DB.prepare('UPDATE auth_sessions SET sites_json = ? WHERE id_hash = ?').bind(JSON.stringify([...sites, site].slice(-12)), session.id_hash).run();
}

export async function endSession(env: Env, request: Request): Promise<string> {
  const value = cookies(request)[SESSION_COOKIE];
  if (value) await env.DB.prepare('DELETE FROM auth_sessions WHERE id_hash = ?').bind(await sha256Hex(value)).run();
  return clearCookie(SESSION_COOKIE);
}
