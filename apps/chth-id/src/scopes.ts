// Notification switches, as the bot names them (chththcbot/docs/id-interface.md):
//   shop_buyer, shop_seller, gym, security   first-party, on product_notify_prefs
//   cafetx_<ref>, cafepromo_<ref>            one café's order messages / offers, on cafe_grants
//   ord_<ref>                                one guest order, on guest_order_grants
// <ref> is 12 hex characters of a SHA-256, so a scope stays far below Telegram's 64-byte callback limit.
// Every switch starts off. Only a person's own tap turns one on (ord_ is turned on by opening the guest link).

import type { Env } from './env';
import { nowS, sha256Hex } from './util';

export const SCOPE_RE = /^[a-z][a-z0-9_]{1,40}$/;
const FIRST_PARTY: Record<string, string> = { shop_buyer: 'shop_buyer', shop_seller: 'shop_seller', gym: 'gym_reminders', security: 'security_alerts' };
export const PREF_COLUMNS = ['shop_buyer', 'shop_seller', 'gym_reminders', 'security_alerts'] as const;
export type PrefColumn = (typeof PREF_COLUMNS)[number];

/** The scope name a first-party pref column is known by in the bot. */
export const scopeOfColumn = (column: string) => Object.entries(FIRST_PARTY).find(([, c]) => c === column)?.[0] ?? column;
/** Accepts either spelling: a product says gym_reminders, the bot says gym. */
export const columnOfScope = (scope: string): PrefColumn | null => {
  if (FIRST_PARTY[scope]) return FIRST_PARTY[scope] as PrefColumn;
  return (PREF_COLUMNS as readonly string[]).includes(scope) ? (scope as PrefColumn) : null;
};

export const cafeRef = async (origin: string) => (await sha256Hex(origin)).slice(0, 12);

export interface SwitchItem { scope: string; on: 0 | 1; name?: string }

export async function getPrefs(env: Env, accountId: string): Promise<Record<PrefColumn, number>> {
  const row = await env.DB.prepare('SELECT shop_buyer, shop_seller, gym_reminders, security_alerts FROM product_notify_prefs WHERE account_id = ?').bind(accountId).first<Record<PrefColumn, number>>();
  return row ?? { shop_buyer: 0, shop_seller: 0, gym_reminders: 0, security_alerts: 0 };
}

export async function setPref(env: Env, accountId: string, column: PrefColumn, on: boolean) {
  await env.DB.prepare(`INSERT INTO product_notify_prefs (account_id, ${column}, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(account_id) DO UPDATE SET ${column} = excluded.${column}, updated_at = excluded.updated_at`).bind(accountId, on ? 1 : 0, nowS()).run();
}

export async function noteProduct(env: Env, accountId: string, product: string) {
  await env.DB.prepare('INSERT OR IGNORE INTO account_products (account_id, product, first_at) VALUES (?, ?, ?)').bind(accountId, product, nowS()).run();
}

/** Everything that can be turned on or off for an account and/or a Telegram user (their guest orders). */
export async function listSwitches(env: Env, accountId: string | null, telegramId: string): Promise<SwitchItem[]> {
  const items: SwitchItem[] = [];
  if (accountId) {
    const prefs = await getPrefs(env, accountId);
    const products = new Set(((await env.DB.prepare('SELECT product FROM account_products WHERE account_id = ?').bind(accountId).all<{ product: string }>()).results ?? []).map((r) => r.product));
    if (products.has('shop')) items.push({ scope: 'shop_buyer', on: prefs.shop_buyer ? 1 : 0 }, { scope: 'shop_seller', on: prefs.shop_seller ? 1 : 0 });
    if (products.has('gym')) items.push({ scope: 'gym', on: prefs.gym_reminders ? 1 : 0 });
    items.push({ scope: 'security', on: prefs.security_alerts ? 1 : 0 });
    const grants = (await env.DB.prepare('SELECT cafe_ref, cafe_name, allow_transactional, allow_promos FROM cafe_grants WHERE account_id = ? AND revoked_at IS NULL ORDER BY last_used_at DESC LIMIT 20')
      .bind(accountId).all<{ cafe_ref: string; cafe_name: string; allow_transactional: number; allow_promos: number }>()).results ?? [];
    for (const g of grants) {
      items.push({ scope: `cafetx_${g.cafe_ref}`, on: g.allow_transactional ? 1 : 0, name: g.cafe_name }, { scope: `cafepromo_${g.cafe_ref}`, on: g.allow_promos ? 1 : 0, name: g.cafe_name });
    }
  }
  const orders = (await env.DB.prepare(`SELECT substr(token_hash, 1, 12) AS ref, cafe_name, stopped FROM guest_order_grants WHERE telegram_id = ? AND expires_at > ? ORDER BY created_at DESC LIMIT 10`)
    .bind(telegramId, nowS()).all<{ ref: string; cafe_name: string; stopped: number }>()).results ?? [];
  for (const o of orders) items.push({ scope: `ord_${o.ref}`, on: o.stopped ? 0 : 1, name: o.cafe_name });
  return items;
}

/** Sets one switch. `not_found` when the scope isn't something this person has. */
export async function setSwitch(env: Env, accountId: string | null, telegramId: string, scope: string, on: boolean): Promise<{ ok: true; name?: string } | { ok: false; error: 'not_found' | 'not_linked' }> {
  if (!SCOPE_RE.test(scope)) return { ok: false, error: 'not_found' };
  const column = columnOfScope(scope);
  if (column) {
    if (!accountId) return on ? { ok: false, error: 'not_linked' } : { ok: true };
    await setPref(env, accountId, column, on);
    return { ok: true };
  }
  const café = /^(cafetx|cafepromo)_([0-9a-f]{12})$/.exec(scope);
  if (café) {
    if (!accountId) return on ? { ok: false, error: 'not_linked' } : { ok: true };
    const col = café[1] === 'cafetx' ? 'allow_transactional' : 'allow_promos';
    const row = await env.DB.prepare(`UPDATE cafe_grants SET ${col} = ? WHERE account_id = ? AND cafe_ref = ? AND revoked_at IS NULL RETURNING cafe_name`)
      .bind(on ? 1 : 0, accountId, café[2]).first<{ cafe_name: string }>();
    return row ? { ok: true, name: row.cafe_name } : { ok: false, error: 'not_found' };
  }
  const order = /^ord_([0-9a-f]{12})$/.exec(scope);
  if (order) {
    const row = await env.DB.prepare('UPDATE guest_order_grants SET stopped = ? WHERE telegram_id = ? AND substr(token_hash, 1, 12) = ? AND expires_at > ? RETURNING cafe_name')
      .bind(on ? 0 : 1, telegramId, order[1], nowS()).first<{ cafe_name: string }>();
    return row ? { ok: true, name: row.cafe_name } : { ok: false, error: 'not_found' };
  }
  return { ok: false, error: 'not_found' };
}

/** Turns everything off for a person. Resolves to how many switches were on. */
export async function muteAll(env: Env, accountId: string | null, telegramId: string): Promise<number> {
  const on = (await listSwitches(env, accountId, telegramId)).filter((i) => i.on).length;
  const stmts = [env.DB.prepare('UPDATE guest_order_grants SET stopped = 1 WHERE telegram_id = ?').bind(telegramId)];
  if (accountId) {
    stmts.push(
      env.DB.prepare('UPDATE product_notify_prefs SET shop_buyer = 0, shop_seller = 0, gym_reminders = 0, security_alerts = 0, updated_at = ? WHERE account_id = ?').bind(nowS(), accountId),
      env.DB.prepare('UPDATE cafe_grants SET allow_transactional = 0, allow_promos = 0 WHERE account_id = ?').bind(accountId),
    );
  }
  await env.DB.batch(stmts);
  return on;
}
