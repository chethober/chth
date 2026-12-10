// Accounts and identities: Google and Telegram are equal peers, and an account can hold both.

import { pickLocale } from '../../chth-hub/kit/src/locales.js';
import type { Env } from './env';
import { nowS, parseJson, ulid } from './util';

export interface Account {
  id: string; display_name: string; avatar_url: string | null; primary_email: string | null; phone_norm: string | null;
  locale: string; plan: string; plan_status: string; plan_expires_at: number | null; plan_ver: number;
  merged_into: string | null; disabled_at: number | null; created_at: number;
}
export interface Identity {
  provider: 'google' | 'telegram'; provider_id: string; account_id: string; email: string | null; email_verified: number;
  handle: string | null; profile_json: string | null; linked_at: number;
}
export interface GoogleClaims { sub: string; email?: string; email_verified?: boolean; name?: string; picture?: string; locale?: string }
export interface TelegramUser { id: number | string; username?: string; first_name?: string; last_name?: string; language_code?: string; photo_url?: string }

/** The live account for an id: a merged account's id leads to the one that absorbed it. */
export async function getAccount(env: Env, id: string | null | undefined): Promise<Account | null> {
  let current = id ?? '';
  for (let i = 0; i < 4 && current; i++) {
    const row = await env.DB.prepare('SELECT * FROM accounts WHERE id = ?').bind(current).first<Account>();
    if (!row) {
      const alias = await env.DB.prepare('SELECT account_id FROM account_aliases WHERE alias_id = ?').bind(current).first<{ account_id: string }>();
      if (!alias) return null;
      current = alias.account_id;
      continue;
    }
    if (row.merged_into) { current = row.merged_into; continue; }
    return row.disabled_at ? null : row;
  }
  return null;
}

export const identitiesOf = async (env: Env, accountId: string) =>
  (await env.DB.prepare('SELECT * FROM identities WHERE account_id = ? ORDER BY linked_at').bind(accountId).all<Identity>()).results ?? [];

export async function identityOf(env: Env, accountId: string, provider: 'google' | 'telegram') {
  return env.DB.prepare('SELECT * FROM identities WHERE account_id = ? AND provider = ?').bind(accountId, provider).first<Identity>();
}

const telegramName = (u: TelegramUser) => [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || (u.username ? `@${u.username}` : 'Telegram user');

async function createAccount(env: Env, fields: { name: string; avatar?: string | null; email?: string | null; locale: string }): Promise<string> {
  const id = `usr_${ulid()}`;
  await env.DB.prepare('INSERT INTO accounts (id, display_name, avatar_url, primary_email, locale, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, fields.name.slice(0, 80), fields.avatar ?? null, fields.email ?? null, fields.locale, nowS()).run();
  return id;
}

/** Signs a Google identity in: its account, one found by the same verified email, or a new one. */
export async function loginWithGoogle(env: Env, claims: GoogleClaims): Promise<{ accountId: string; created: boolean }> {
  const email = claims.email?.toLowerCase() ?? null;
  const verified = claims.email_verified === true && !!email;
  const known = await env.DB.prepare('SELECT account_id FROM identities WHERE provider = ? AND provider_id = ?').bind('google', claims.sub).first<{ account_id: string }>();
  const profile = JSON.stringify({ name: claims.name ?? null, picture: claims.picture ?? null, locale: claims.locale ?? null });
  if (known) {
    const account = await getAccount(env, known.account_id);
    if (account) {
      await env.DB.prepare('UPDATE identities SET email = ?, email_verified = ?, profile_json = ? WHERE provider = ? AND provider_id = ?')
        .bind(email, verified ? 1 : 0, profile, 'google', claims.sub).run();
      return { accountId: account.id, created: false };
    }
  }
  let accountId: string | null = null;
  if (verified) {
    // Seamless migration: someone who signed in to Gym or Shop with this Google address under another client.
    const same = await env.DB.prepare('SELECT account_id FROM identities WHERE email_verified = 1 AND lower(email) = ? LIMIT 1').bind(email).first<{ account_id: string }>();
    accountId = (await getAccount(env, same?.account_id))?.id ?? null;
  }
  const created = !accountId;
  accountId ??= await createAccount(env, {
    name: claims.name || email?.split('@')[0] || 'CHTH user', avatar: claims.picture ?? null, email: verified ? email : null,
    locale: pickLocale([claims.locale]),
  });
  await env.DB.prepare(`INSERT INTO identities (provider, provider_id, account_id, email, email_verified, profile_json, linked_at) VALUES ('google', ?, ?, ?, ?, ?, ?)
    ON CONFLICT(provider, provider_id) DO UPDATE SET account_id = excluded.account_id, email = excluded.email, email_verified = excluded.email_verified, profile_json = excluded.profile_json`)
    .bind(claims.sub, accountId, email, verified ? 1 : 0, profile, nowS()).run();
  if (!created) await fillProfile(env, accountId, { avatar: claims.picture, email: verified ? email : null });
  return { accountId, created };
}

async function fillProfile(env: Env, accountId: string, p: { avatar?: string | null; email?: string | null }) {
  await env.DB.prepare('UPDATE accounts SET avatar_url = COALESCE(avatar_url, ?), primary_email = COALESCE(primary_email, ?) WHERE id = ?')
    .bind(p.avatar ?? null, p.email ?? null, accountId).run();
}

/** Signs a Telegram user in (the bot's approval or a Mini App): their account, or a new one. */
export async function loginWithTelegram(env: Env, user: TelegramUser): Promise<{ accountId: string; created: boolean }> {
  const id = String(user.id);
  const profile = JSON.stringify({ name: telegramName(user), username: user.username ?? null, language_code: user.language_code ?? null });
  const known = await env.DB.prepare('SELECT account_id FROM identities WHERE provider = ? AND provider_id = ?').bind('telegram', id).first<{ account_id: string }>();
  const account = known ? await getAccount(env, known.account_id) : null;
  if (account) {
    await env.DB.prepare('UPDATE identities SET handle = ?, profile_json = ? WHERE provider = ? AND provider_id = ?')
      .bind(user.username ? `@${user.username}` : null, profile, 'telegram', id).run();
    return { accountId: account.id, created: false };
  }
  const accountId = await createAccount(env, { name: telegramName(user), avatar: user.photo_url ?? null, locale: pickLocale([user.language_code]) });
  await env.DB.prepare(`INSERT INTO identities (provider, provider_id, account_id, handle, profile_json, linked_at) VALUES ('telegram', ?, ?, ?, ?, ?)
    ON CONFLICT(provider, provider_id) DO UPDATE SET account_id = excluded.account_id, handle = excluded.handle, profile_json = excluded.profile_json`)
    .bind(id, accountId, user.username ? `@${user.username}` : null, profile, nowS()).run();
  return { accountId, created: true };
}

/** Two accounts can merge only if they hold different kinds of identity (never two Googles or two Telegrams). */
export async function canMerge(env: Env, keepId: string, fromId: string): Promise<boolean> {
  const [a, b] = await Promise.all([identitiesOf(env, keepId), identitiesOf(env, fromId)]);
  return !a.some((x) => b.some((y) => y.provider === x.provider));
}

/** Adds an identity to an account. `conflict` is the other account that already holds it (and could be merged in). */
export async function linkIdentity(env: Env, accountId: string, provider: 'google' | 'telegram', providerId: string, details: { email?: string | null; verified?: boolean; handle?: string | null; profile?: unknown }) {
  const existing = await env.DB.prepare('SELECT account_id FROM identities WHERE provider = ? AND provider_id = ?').bind(provider, providerId).first<{ account_id: string }>();
  const owner = existing ? (await getAccount(env, existing.account_id))?.id : null;
  if (owner === accountId) return { status: 'already' as const };
  if (await identityOf(env, accountId, provider)) return { status: 'other_identity' as const };
  if (owner) return (await canMerge(env, accountId, owner)) ? { status: 'conflict' as const, conflict: owner } : { status: 'other_identity' as const };
  await env.DB.prepare('INSERT INTO identities (provider, provider_id, account_id, email, email_verified, handle, profile_json, linked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(provider, providerId, accountId, details.email?.toLowerCase() ?? null, details.verified ? 1 : 0, details.handle ?? null, JSON.stringify(details.profile ?? {}), nowS()).run();
  if (provider === 'google') await fillProfile(env, accountId, { email: details.verified ? details.email?.toLowerCase() : null });
  return { status: 'linked' as const };
}

/**
 * Folds `fromId` into `keepId`: identities, café grants, switches and sessions move over, the old
 * id becomes an alias, and nothing is deleted. The surviving account keeps its own name.
 */
export async function mergeAccounts(env: Env, keepId: string, fromId: string): Promise<boolean> {
  if (keepId === fromId) return false;
  const keep = await getAccount(env, keepId);
  const from = await env.DB.prepare('SELECT * FROM accounts WHERE id = ?').bind(fromId).first<Account>();
  if (!keep || !from || from.merged_into) return false;
  const now = nowS();
  const pro = from.plan === 'pro' && (from.plan_expires_at == null || from.plan_expires_at > now) && keep.plan !== 'pro';
  await env.DB.batch([
    env.DB.prepare('UPDATE identities SET account_id = ? WHERE account_id = ?').bind(keepId, fromId),
    // A café the surviving account already knows keeps its own grant; the other one moves over.
    env.DB.prepare('DELETE FROM cafe_grants WHERE account_id = ? AND cafe_origin IN (SELECT cafe_origin FROM cafe_grants WHERE account_id = ?)').bind(fromId, keepId),
    env.DB.prepare('UPDATE cafe_grants SET account_id = ? WHERE account_id = ?').bind(keepId, fromId),
    env.DB.prepare(`INSERT INTO product_notify_prefs (account_id, shop_buyer, shop_seller, gym_reminders, security_alerts, updated_at)
      SELECT ?1, shop_buyer, shop_seller, gym_reminders, security_alerts, ?3 FROM product_notify_prefs WHERE account_id = ?2
      ON CONFLICT(account_id) DO UPDATE SET shop_buyer = MAX(shop_buyer, excluded.shop_buyer), shop_seller = MAX(shop_seller, excluded.shop_seller),
        gym_reminders = MAX(gym_reminders, excluded.gym_reminders), updated_at = excluded.updated_at`).bind(keepId, fromId, now),
    env.DB.prepare('DELETE FROM product_notify_prefs WHERE account_id = ?').bind(fromId),
    env.DB.prepare('UPDATE auth_sessions SET account_id = ? WHERE account_id = ?').bind(keepId, fromId),
    env.DB.prepare('UPDATE account_aliases SET account_id = ? WHERE account_id = ?').bind(keepId, fromId),
    env.DB.prepare('INSERT OR REPLACE INTO account_aliases (alias_id, account_id, created_at) VALUES (?, ?, ?)').bind(fromId, keepId, now),
    env.DB.prepare(`UPDATE accounts SET avatar_url = COALESCE(avatar_url, ?2), primary_email = COALESCE(primary_email, ?3), phone_norm = COALESCE(phone_norm, ?4),
      plan = CASE WHEN ?5 THEN 'pro' ELSE plan END, plan_status = CASE WHEN ?5 THEN ?6 ELSE plan_status END, plan_expires_at = CASE WHEN ?5 THEN ?7 ELSE plan_expires_at END,
      plan_ver = plan_ver + 1 WHERE id = ?1`).bind(keepId, from.avatar_url, from.primary_email, from.phone_norm, pro ? 1 : 0, from.plan_status, from.plan_expires_at),
    env.DB.prepare('UPDATE accounts SET merged_into = ?, disabled_at = ? WHERE id = ?').bind(keepId, now, fromId),
  ]);
  return true;
}

export interface AccountPayload {
  account_id: string; name: string; picture: string | null; email?: string; email_verified?: boolean; locale: string;
  providers: string[]; telegram: { linked: boolean; handle: string | null };
  plan: { tier: string; active: boolean; expires_at: number | null; ver: number }; aliases: string[];
}

/** What a first-party product learns about an account. The Telegram chat id is never in it. */
export async function accountPayload(env: Env, account: Account, opts: { email?: boolean } = {}): Promise<AccountPayload> {
  const ids = await identitiesOf(env, account.id);
  const google = ids.find((i) => i.provider === 'google');
  const telegram = ids.find((i) => i.provider === 'telegram');
  const aliases = ((await env.DB.prepare('SELECT alias_id FROM account_aliases WHERE account_id = ?').bind(account.id).all<{ alias_id: string }>()).results ?? []).map((r) => r.alias_id);
  const active = account.plan === 'pro' && (account.plan_expires_at == null || account.plan_expires_at > nowS());
  return {
    account_id: account.id, name: account.display_name, picture: account.avatar_url, locale: account.locale,
    ...(opts.email && google?.email_verified ? { email: google.email ?? undefined, email_verified: true } : {}),
    providers: ids.map((i) => i.provider), telegram: { linked: !!telegram, handle: telegram?.handle ?? null },
    plan: { tier: account.plan, active, expires_at: account.plan_expires_at, ver: account.plan_ver }, aliases,
  };
}

export const profileOf = (identity: Identity | null | undefined) => parseJson<{ name?: string }>(identity?.profile_json, {});
