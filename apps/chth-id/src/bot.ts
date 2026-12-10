// /internal/bot/<name>: what @chththcbot asks of CHTH ID. The contract is chththcbot/docs/id-interface.md in
// the bots repo: signed POST (source `chththcbot`, chth_hub signing), JSON in, JSON out; success is HTTP 200
// {ok:true,...}, failure is a non-200 status with {ok:false,error}. The bot never sees an account id.

import { pickLocale } from '../../chth-hub/kit/src/locales.js';
import { getAccount, identitiesOf, identityOf, linkIdentity, loginWithTelegram, mergeAccounts, type Account, type Identity } from './accounts';
import type { Env } from './env';
import { internalRequest, parseBody } from './internal-auth';
import { createRequest, metaOf, patchRequest, takeRequest, type LoginRequest, type RequestKind } from './requests';
import { cafeRef, listSwitches, muteAll, setSwitch, SCOPE_RE } from './scopes';
import { setReach } from './notify';
import { allow, json, nowS, sha256Hex } from './util';

const STATUS: Record<string, number> = { not_found: 404, expired: 410, consumed: 409, denied: 403, not_linked: 409, conflict: 409, rate_limited: 429, invalid: 400, unavailable: 503 };
const fail = (error: string, status = STATUS[error] ?? 400) => json({ ok: false, error }, status);
const ok = (extra: Record<string, unknown> = {}) => json({ ok: true, ...extra });

const TOKEN_RE = /^[A-Za-z0-9_-]{6,52}$/;
const KINDS = { login: ['lgn_', 'bot_login'], link: ['lnk_', 'link_provider'], merge: ['lnk_', 'merge_accounts'], optin: ['opt_', 'cafe_optin'] } as const;

interface TgUser { id: number; username?: string; first_name?: string; last_name?: string; language_code?: string }

const tgUser = (v: unknown): TgUser | null => {
  const u = v as TgUser | undefined;
  return u && Number.isSafeInteger(u.id) && u.id > 0 ? u : null;
};

const mask = (email: string | null) => {
  if (!email) return '';
  const [local, domain] = email.split('@');
  return `${local.slice(0, 1)}***@${domain ?? ''}`;
};

/** A deep-link token to its row, with the reason it can't be used when it can't. */
async function find(env: Env, kind: keyof typeof KINDS, token: unknown): Promise<{ row: LoginRequest } | { error: string }> {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return { error: 'not_found' };
  const [prefix, rowKind] = KINDS[kind];
  const row = await env.DB.prepare('SELECT * FROM login_requests WHERE id = ?').bind(prefix + token).first<LoginRequest>();
  if (!row || row.kind !== (rowKind as RequestKind)) return { error: 'not_found' };
  if (row.expires_at <= nowS()) return { error: 'expired' };
  if (row.status === 'denied') return { error: 'denied' };
  if (row.status !== 'pending') return { error: 'consumed' };
  return { row };
}

const accountOf = async (env: Env, telegramId: string): Promise<{ account: Account; identity: Identity } | null> => {
  const identity = await env.DB.prepare("SELECT * FROM identities WHERE provider = 'telegram' AND provider_id = ?").bind(telegramId).first<Identity>();
  const account = identity ? await getAccount(env, identity.account_id) : null;
  return account && identity ? { account, identity } : null;
};

const profileOfUser = (u: TgUser) => ({ name: [u.first_name, u.last_name].filter(Boolean).join(' ') || null, username: u.username ?? null, language_code: u.language_code ?? null });
const handleOf = (u: TgUser) => (u.username ? `@${u.username}` : null);

async function start(env: Env, b: Record<string, unknown>, user: TgUser): Promise<Response> {
  const kind = String(b.kind ?? '') as 'login' | 'link' | 'merge' | 'optin' | 'ord';
  if (kind === 'ord') return startOrd(env, b, user);
  if (!(kind in KINDS)) return fail('invalid');
  const found = await find(env, kind, b.token);
  if ('error' in found) return fail(found.error);
  const { row } = found;
  const meta = metaOf<Record<string, any>>(row);
  if (kind === 'login') {
    if (meta.purpose !== 'login') return fail('not_found');
    return ok({ kind, host: meta.host, code: row.match_code, device: meta.device, verified: !!meta.verified, ...(meta.cafe ? { cafe: meta.cafe } : {}) });
  }
  if (kind === 'link') {
    const account = await getAccount(env, row.account_id);
    if (!account) return fail('not_found');
    const ids = await identitiesOf(env, account.id);
    return ok({ kind, account: account.display_name, identities: ids.map((i) => (i.provider === 'google' ? `Google · ${mask(i.email)}` : `Telegram · ${i.handle ?? ''}`.trim())) });
  }
  if (kind === 'merge') {
    const [into, from] = await Promise.all([getAccount(env, row.account_id), getAccount(env, row.merge_from_account_id)]);
    if (!into || !from) return fail('not_found');
    const sites = (await env.DB.prepare('SELECT DISTINCT product FROM account_products WHERE account_id IN (?, ?)').bind(into.id, from.id).all<{ product: string }>()).results ?? [];
    return ok({ kind, into: into.display_name, from: from.display_name, sites: sites.map((s) => s.product) });
  }
  const grant = await env.DB.prepare('SELECT allow_transactional, allow_promos FROM cafe_grants WHERE account_id = ? AND cafe_origin = ?').bind(row.account_id, meta.origin).first<{ allow_transactional: number; allow_promos: number }>();
  return ok({ kind, cafe: meta.name, tx: grant?.allow_transactional ? 1 : 0, promo: grant?.allow_promos ? 1 : 0 });
}

/** The deep link is the order's capability: opening it binds the order to this Telegram user and turns that order's messages on. */
async function startOrd(env: Env, b: Record<string, unknown>, user: TgUser): Promise<Response> {
  const tid = String(user.id);
  const g = await guestOf(env, b.token);
  if ('error' in g) return fail(g.error);
  if (g.row.telegram_id && g.row.telegram_id !== tid) return fail('consumed');
  await env.DB.prepare('UPDATE guest_order_grants SET telegram_id = ?, locale = ?, stopped = 0 WHERE token_hash = ?').bind(tid, pickLocale([user.language_code]), g.hash).run();
  return ok({ kind: 'ord', cafe: g.row.cafe_name, number: g.row.order_number });
}

interface Guest { cafe_origin: string; cafe_name: string; order_number: string; telegram_id: string | null; expires_at: number }

async function guestOf(env: Env, token: unknown): Promise<{ row: Guest; hash: string } | { error: string }> {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return { error: 'not_found' };
  const hash = await sha256Hex(`ord_${token}`);
  const row = await env.DB.prepare('SELECT * FROM guest_order_grants WHERE token_hash = ?').bind(hash).first<Guest>();
  if (!row) return { error: 'not_found' };
  if (row.expires_at <= nowS()) return { error: 'expired' };
  return { row, hash };
}

async function approve(env: Env, b: Record<string, unknown>, user: TgUser): Promise<Response> {
  const kind = String(b.kind ?? '') as 'login' | 'link' | 'merge';
  if (!['login', 'link', 'merge'].includes(kind) || typeof b.approve !== 'boolean') return fail('invalid');
  const found = await find(env, kind, b.token);
  if ('error' in found) return fail(found.error);
  const { row } = found;
  const meta = metaOf<Record<string, any>>(row);
  const tid = String(user.id);

  if (!b.approve) {
    await patchRequest(env, row.id, { status: 'denied' });
    return ok();
  }
  if (kind === 'login') {
    const { accountId } = await loginWithTelegram(env, user);
    await patchRequest(env, row.id, { status: 'approved', accountId });
    return ok({ host: meta.host });
  }
  if (kind === 'link') {
    const account = await getAccount(env, row.account_id);
    if (!account) return fail('not_found');
    const linked = await linkIdentity(env, account.id, 'telegram', tid, { handle: handleOf(user), profile: profileOfUser(user) });
    if (linked.status === 'other_identity') return fail('conflict');
    if (linked.status === 'conflict') {
      const merge = await createRequest(env, 'merge_accounts', { clientId: 'link', ttl: 600, accountId: account.id, mergeFrom: linked.conflict });
      await patchRequest(env, row.id, { status: 'needs_merge', meta: { ...meta, merge } });
      return ok({ account: account.display_name, merge: true });
    }
    await patchRequest(env, row.id, { status: 'approved' });
    return ok({ account: account.display_name });
  }
  const [into, from] = await Promise.all([getAccount(env, row.account_id), getAccount(env, row.merge_from_account_id)]);
  if (!into || !from) return fail('not_found');
  const mine = await accountOf(env, tid);
  if (!mine || (mine.account.id !== into.id && mine.account.id !== from.id)) return fail('denied');
  if (!(await takeRequest(env, row.id, 'merge_accounts'))) return fail('consumed');
  if (!(await mergeAccounts(env, into.id, from.id))) return fail('conflict');
  return ok({ into: into.display_name });
}

async function optin(env: Env, b: Record<string, unknown>, user: TgUser): Promise<Response> {
  const found = await find(env, 'optin', b.token);
  if ('error' in found) return fail(found.error);
  const { row } = found;
  const meta = metaOf<{ origin: string; name: string }>(row);
  const tx = b.tx === true || b.tx === 1; const promo = b.promo === true || b.promo === 1;
  const tid = String(user.id);
  const owner = await accountOf(env, tid);
  if (owner && owner.account.id !== row.account_id) return fail('conflict');
  if (!owner) {
    const linked = await linkIdentity(env, row.account_id!, 'telegram', tid, { handle: handleOf(user), profile: profileOfUser(user) });
    if (linked.status !== 'linked' && linked.status !== 'already') return fail('conflict');
  }
  await env.DB.prepare('UPDATE cafe_grants SET allow_transactional = ?, allow_promos = ? WHERE account_id = ? AND cafe_origin = ?').bind(tx ? 1 : 0, promo ? 1 : 0, row.account_id, meta.origin).run();
  await patchRequest(env, row.id, { status: 'approved', meta: { ...meta, tx, promo } });
  return ok({ cafe: meta.name, tx: tx ? 1 : 0, promo: promo ? 1 : 0 });
}

async function ord(env: Env, b: Record<string, unknown>, user: TgUser): Promise<Response> {
  const action = b.action;
  if (action !== 'stop' && action !== 'offers') return fail('invalid');
  const g = await guestOf(env, b.token);
  if ('error' in g) return fail(g.error);
  const tid = String(user.id);
  if (g.row.telegram_id !== tid) return fail('not_found');
  if (action === 'stop') {
    await env.DB.prepare('UPDATE guest_order_grants SET stopped = 1 WHERE token_hash = ?').bind(g.hash).run();
    return ok({ cafe: g.row.cafe_name, action });
  }
  const existing = await accountOf(env, tid);
  const accountId = existing?.account.id ?? (await loginWithTelegram(env, user)).accountId;
  const now = nowS();
  await env.DB.prepare(`INSERT INTO cafe_grants (account_id, cafe_origin, cafe_name, cafe_ref, scopes_json, allow_promos, created_at, last_used_at) VALUES (?1, ?2, ?3, ?4, '[]', 1, ?5, ?5)
    ON CONFLICT(account_id, cafe_origin) DO UPDATE SET allow_promos = 1, revoked_at = NULL, last_used_at = excluded.last_used_at`)
    .bind(accountId, g.row.cafe_origin, g.row.cafe_name, await cafeRef(g.row.cafe_origin), now).run();
  return ok({ cafe: g.row.cafe_name, action });
}

const E164 = /^\+\d{7,15}$/;
/** Iranian numbers are stored the way the café stamp card knows them (09xx…); others stay in E.164. */
const normalizePhone = (e164: string) => (/^\+98\d{10}$/.test(e164) ? `0${e164.slice(3)}` : e164);

export async function handleBot(request: Request, env: Env, name: string): Promise<Response> {
  const sig = await internalRequest(request, env, ['chththcbot']);
  if (sig instanceof Response) return sig;
  const b = parseBody<Record<string, any>>(sig.body);
  if (!b) return fail('invalid');
  if (name === 'ping') return ok();
  const user = tgUser(b.user);
  if (!user) return fail('invalid');
  const tid = String(user.id);
  if (!(await allow(env, `bot:${tid}`, 240, 60))) return fail('rate_limited');
  if (name === 'reach') {
    await setReach(env, tid, b.blocked === true);
    return ok();
  }
  // Anyone who writes to the bot can be reached again.
  await env.DB.prepare('UPDATE telegram_reach SET blocked = 0, at = ? WHERE telegram_id = ? AND blocked = 1').bind(nowS(), tid).run();

  switch (name) {
    case 'start': return start(env, b, user);
    case 'approve': return approve(env, b, user);
    case 'optin': return optin(env, b, user);
    case 'ord': return ord(env, b, user);
  }

  const linked = await accountOf(env, tid);
  switch (name) {
    case 'account': {
      if (!linked) return json({ ok: true, linked: false });
      const google = (await identityOf(env, linked.account.id, 'google'))?.email ?? null;
      const active = linked.account.plan === 'pro' && (linked.account.plan_expires_at == null || linked.account.plan_expires_at > nowS());
      return ok({ linked: true, name: linked.account.display_name, plan: active ? 'pro' : 'free', ...(google ? { google: mask(google) } : {}), telegram: linked.identity.handle ?? undefined, phone: !!linked.account.phone_norm });
    }
    case 'phone': {
      if (!linked) return fail('not_linked');
      if (b.action === 'set') {
        if (typeof b.phone !== 'string' || !E164.test(b.phone)) return fail('invalid');
        await env.DB.prepare('UPDATE accounts SET phone_norm = ? WHERE id = ?').bind(normalizePhone(b.phone), linked.account.id).run();
      } else if (b.action === 'clear') {
        await env.DB.prepare('UPDATE accounts SET phone_norm = NULL WHERE id = ?').bind(linked.account.id).run();
      } else return fail('invalid');
      return ok();
    }
    case 'sessions': {
      if (!linked) return json({ ok: true, linked: false });
      const rows = (await env.DB.prepare('SELECT id_hash, device_label, ip_country FROM auth_sessions WHERE account_id = ? AND expires_at > ? ORDER BY last_seen_at DESC LIMIT 20')
        .bind(linked.account.id, nowS()).all<{ id_hash: string; device_label: string; ip_country: string | null }>()).results ?? [];
      return ok({ linked: true, sessions: rows.map((r) => ({ id: r.id_hash.slice(0, 16), label: r.ip_country && r.ip_country !== 'XX' ? `${r.device_label} · ${r.ip_country}` : r.device_label })) });
    }
    case 'revoke': {
      if (!linked) return fail('not_linked');
      if (typeof b.session !== 'string' || !/^[0-9a-f]{8,64}$/.test(b.session)) return fail('not_found');
      const gone = await env.DB.prepare('DELETE FROM auth_sessions WHERE account_id = ? AND id_hash LIKE ? RETURNING id_hash').bind(linked.account.id, `${b.session}%`).all();
      return gone.results?.length ? ok() : fail('not_found');
    }
    case 'revoke_all': {
      if (!linked) return fail('not_linked');
      const gone = await env.DB.prepare('DELETE FROM auth_sessions WHERE account_id = ?').bind(linked.account.id).run();
      return ok({ n: gone.meta.changes ?? 0 });
    }
    case 'prefs': {
      const items = await listSwitches(env, linked?.account.id ?? null, tid);
      return json({ ok: true, linked: !!linked || items.length > 0, items });
    }
    case 'pref.set': {
      if (typeof b.scope !== 'string' || !SCOPE_RE.test(b.scope) || typeof b.on !== 'boolean') return fail('invalid');
      const done = await setSwitch(env, linked?.account.id ?? null, tid, b.scope, b.on);
      if (!done.ok) return fail(done.error);
      return ok({ scope: b.scope, on: b.on ? 1 : 0, ...(done.name ? { name: done.name } : {}) });
    }
    case 'mute_all': return ok({ n: await muteAll(env, linked?.account.id ?? null, tid) });
  }
  return fail('not_found', 404);
}

