// Café-facing notification endpoints. A café never holds an account id or a Telegram id: it holds a
// capability token for one (person, café) pair (cnt_) or for one guest order (ord_).

import { botLink } from '@chth/ui/auth';
import { CAFE_BOOKING_STATUSES, CAFE_NOTIFY_TEMPLATES, CAFE_ORDER_STATUSES } from '@chth/ui/auth-protocol';
import type { Locale } from '@chth/ui/locales';
import { getAccount, identityOf } from './accounts';
import type { Env } from './env';
import { sendNotification, type Template } from './notify';
import { createRequest, getRequest, metaOf, takeRequest } from './requests';
import { cafeRef } from './scopes';
import { prefixIdentityPath } from './mount';
import { allow, clientIp, json, nowS, parseJson, rand, sha256Hex } from './util';

const TICKET_RE = /^otk_[A-Za-z0-9_-]{16,64}$/;

/** A café origin is an https origin with a real hostname (never an IP or localhost). */
export function cafeOrigin(value: unknown): string | null {
  try {
    const u = new URL(String(value));
    if (u.protocol !== 'https:' || /^[\d.]+$/.test(u.hostname) || u.hostname.includes(':') || u.hostname === 'localhost' || !u.hostname.includes('.')) return null;
    return u.origin;
  } catch { return null; }
}

const sameOriginUrl = (value: unknown, origin: string) => { try { const u = new URL(String(value)); return u.origin === origin ? u.toString() : null; } catch { return null; } };
const cors = (origin: string) => ({ 'Access-Control-Allow-Origin': origin, Vary: 'Origin' });

async function mintToken(env: Env, accountId: string, origin: string, tx: boolean, promo: boolean): Promise<string> {
  const token = `cnt_${rand(24)}`;
  await env.DB.prepare('UPDATE cafe_grants SET notify_token_hash = ?, allow_transactional = ?, allow_promos = ?, ticket_hash = NULL, ticket_expires_at = NULL WHERE account_id = ? AND cafe_origin = ?')
    .bind(await sha256Hex(token), tx ? 1 : 0, promo ? 1 : 0, accountId, origin).run();
  return token;
}

/** POST /api/cafe-optin {ticket, origin, prefs} */
export async function optin(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await allow(env, `optin:${clientIp(request)}`, 30, 600))) return json({ error: 'rate_limited' }, 429);
  const b = parseJson<{ ticket?: string; origin?: string; prefs?: { allow_transactional?: boolean; allow_promos?: boolean } }>(await request.text(), {});
  const origin = cafeOrigin(b.origin);
  if (!origin || !TICKET_RE.test(String(b.ticket))) return json({ error: 'invalid_request' }, 400);
  const grant = await env.DB.prepare('SELECT account_id, cafe_name FROM cafe_grants WHERE ticket_hash = ? AND cafe_origin = ? AND ticket_expires_at > ? AND revoked_at IS NULL')
    .bind(await sha256Hex(String(b.ticket)), origin, nowS()).first<{ account_id: string; cafe_name: string }>();
  if (!grant) return json({ error: 'invalid_ticket' }, 400);
  const tx = b.prefs?.allow_transactional === true; const promo = b.prefs?.allow_promos === true;

  if (await identityOf(env, grant.account_id, 'telegram')) {
    if (!tx && !promo) return json({ error: 'nothing_selected' }, 400);
    return json({ status: 'ok', notify_token: await mintToken(env, grant.account_id, origin, tx, promo) });
  }
  const poll = rand(16);
  const id = await createRequest(env, 'cafe_optin', { clientId: `cafe_origin:${origin}`, ttl: 600, accountId: grant.account_id, meta: { origin, name: grant.cafe_name, poll: await sha256Hex(poll) } });
  const pollPath = prefixIdentityPath(request, '/api/cafe-optin/poll');
  return json({ status: 'needs_telegram', deep_link: botLink(`optin_${id.slice(4)}`), poll_url: `${new URL(request.url).origin}${pollPath}?id=${id}&p=${poll}` });
}

/** GET /api/cafe-optin/poll?id&p: the café learns the person saved their choice in the bot. */
export async function optinPoll(request: Request, env: Env): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const row = await getRequest(env, q.get('id'), ['cafe_optin']);
  const meta = metaOf<{ origin: string; poll: string; tx?: boolean; promo?: boolean }>(row);
  if (!row || !q.get('p') || (await sha256Hex(q.get('p')!)) !== meta.poll) return json({ status: 'expired' }, 200, { 'Access-Control-Allow-Origin': '*' });
  const headers = cors(meta.origin);
  if (row.status === 'pending') return json({ status: 'pending' }, 200, headers);
  if (row.status !== 'approved') return json({ status: row.status === 'denied' ? 'denied' : 'expired' }, 200, headers);
  if (!meta.tx && !meta.promo) return json({ status: 'declined' }, 200, headers);
  const taken = await takeRequest(env, row.id, 'cafe_optin', 'approved');
  if (!taken?.account_id) return json({ status: 'expired' }, 200, headers);
  return json({ status: 'ok', notify_token: await mintToken(env, taken.account_id, meta.origin, !!meta.tx, !!meta.promo) }, 200, headers);
}

const bearer = (request: Request) => /^Bearer (\S+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '';

/** POST /api/cafe-optout (Bearer cnt_...) */
export async function optout(request: Request, env: Env): Promise<Response> {
  const token = bearer(request);
  if (!token.startsWith('cnt_')) return json({ error: 'unauthorized' }, 401);
  const done = await env.DB.prepare('UPDATE cafe_grants SET notify_token_hash = NULL, allow_transactional = 0, allow_promos = 0 WHERE notify_token_hash = ?').bind(await sha256Hex(token)).run();
  return done.meta.changes ? json({ ok: true }) : json({ error: 'unauthorized' }, 401);
}

/** POST /api/cafe-order-link {order_id, order_number?, origin, tracking_url?, cafe_name?} */
export async function orderLink(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  const b = parseJson<{ order_id?: string; order_number?: string; origin?: string; tracking_url?: string; cafe_name?: string }>(await request.text(), {});
  const origin = cafeOrigin(b.origin);
  const orderId = String(b.order_id ?? '').slice(0, 80);
  if (!origin || !orderId) return json({ error: 'invalid_request' }, 400);
  if (!(await allow(env, `ordlink:ip:${clientIp(request)}`, 60, 600)) || !(await allow(env, `ordlink:${origin}`, 300, 3600))) return json({ error: 'rate_limited' }, 429);
  const host = new URL(origin).host;
  const name = String(b.cafe_name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
  const token = rand(24);
  const now = nowS();
  await env.DB.prepare(`INSERT INTO guest_order_grants (token_hash, cafe_origin, cafe_name, order_id, order_number, tracking_url, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(await sha256Hex(`ord_${token}`), origin, name ? `${name} · ${host}` : host, orderId, String(b.order_number ?? orderId).slice(0, 40), sameOriginUrl(b.tracking_url, origin), now, now + 14 * 86400).run();
  return json({ deep_link: botLink(`ord_${token}`), token: `ord_${token}` });
}

const MAX_GUEST_SENDS = 12;
const MAX_PROMOS_PER_WEEK = 2;
const clip = (v: unknown, n: number) => String(v ?? '').slice(0, n);

/** POST /api/cafe-notify (Bearer cnt_ or ord_): order status, booking status or an offer. */
export async function cafeNotify(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  const token = bearer(request);
  if (!/^(cnt|ord)_[A-Za-z0-9_-]{16,64}$/.test(token)) return json({ error: 'unauthorized' }, 401);
  const hash = await sha256Hex(token);
  if (!(await allow(env, `cnotify:${hash}`, 60, 60))) return json({ error: 'rate_limited' }, 429);
  const b = parseJson<{ template?: string; data?: Record<string, unknown>; dedupe_key?: string }>(await request.text(), {});
  const spec = CAFE_NOTIFY_TEMPLATES[b.template as keyof typeof CAFE_NOTIFY_TEMPLATES];
  const data = { ...(b.data ?? {}) } as Record<string, unknown>;
  if (!spec || spec.required.some((k) => data[k] == null || data[k] === '')) return json({ error: 'invalid_request' }, 400);
  if (b.template === 'cafe.order_status' && !(CAFE_ORDER_STATUSES as readonly string[]).includes(String(data.status))) return json({ error: 'invalid_status' }, 400);
  if (b.template === 'cafe.booking_status' && !(CAFE_BOOKING_STATUSES as readonly string[]).includes(String(data.status))) return json({ error: 'invalid_status' }, 400);

  let origin: string; let cafe: string; let accountId: string | null = null; let telegramId: string | null = null; let locale: Locale = 'en';
  let scope: string; let guest: { token_hash: string; sends_count: number; stopped: number } | null = null;
  const promo = spec.scope === 'promo';

  if (token.startsWith('cnt_')) {
    const g = await env.DB.prepare('SELECT account_id, cafe_origin, cafe_name, cafe_ref, allow_transactional, allow_promos FROM cafe_grants WHERE notify_token_hash = ? AND revoked_at IS NULL')
      .bind(hash).first<{ account_id: string; cafe_origin: string; cafe_name: string; cafe_ref: string; allow_transactional: number; allow_promos: number }>();
    if (!g) return json({ error: 'unauthorized' }, 401);
    origin = g.cafe_origin; cafe = g.cafe_name; accountId = g.account_id;
    if (!(promo ? g.allow_promos : g.allow_transactional)) return json({ ok: false, skipped: 'not_opted_in' });
    telegramId = (await identityOf(env, accountId, 'telegram'))?.provider_id ?? null;
    if (!telegramId) return json({ ok: false, skipped: 'not_linked' });
    locale = ((await getAccount(env, accountId))?.locale ?? 'en') as Locale;
    scope = `${promo ? 'cafepromo' : 'cafetx'}_${g.cafe_ref}`;
  } else {
    const g = await env.DB.prepare('SELECT token_hash, cafe_origin, cafe_name, telegram_id, locale, sends_count, stopped FROM guest_order_grants WHERE token_hash = ? AND expires_at > ?')
      .bind(hash, nowS()).first<{ token_hash: string; cafe_origin: string; cafe_name: string; telegram_id: string | null; locale: string; sends_count: number; stopped: number }>();
    if (!g) return json({ error: 'unauthorized' }, 401);
    origin = g.cafe_origin; cafe = g.cafe_name; guest = g; locale = g.locale as Locale;
    if (!g.telegram_id) return json({ ok: false, skipped: 'not_linked' });
    telegramId = g.telegram_id;
    if (promo) {
      // A guest's offers need their own tap ("also get offers"), which makes a Telegram-only account.
      const tg = await env.DB.prepare('SELECT account_id FROM identities WHERE provider = ? AND provider_id = ?').bind('telegram', telegramId).first<{ account_id: string }>();
      const acc = await getAccount(env, tg?.account_id);
      const grant = acc ? await env.DB.prepare('SELECT cafe_ref, allow_promos FROM cafe_grants WHERE account_id = ? AND cafe_origin = ? AND revoked_at IS NULL').bind(acc.id, origin).first<{ cafe_ref: string; allow_promos: number }>() : null;
      if (!acc || !grant?.allow_promos) return json({ ok: false, skipped: 'not_opted_in' });
      accountId = acc.id; scope = `cafepromo_${grant.cafe_ref}`; locale = acc.locale as Locale;
    } else {
      if (g.stopped) return json({ ok: false, skipped: 'muted' });
      if (g.sends_count >= MAX_GUEST_SENDS) return json({ ok: false, skipped: 'rate_limited' });
      scope = `ord_${hash.slice(0, 12)}`;
    }
  }

  if (promo) {
    const week = await env.DB.prepare("SELECT COUNT(*) AS n FROM notification_jobs WHERE cafe_origin = ? AND telegram_id = ? AND category = 'cafe_promo' AND created_at > ?")
      .bind(origin, telegramId, nowS() - 7 * 86400).first<{ n: number }>();
    if ((week?.n ?? 0) >= MAX_PROMOS_PER_WEEK) return json({ ok: false, skipped: 'rate_limited' });
  }
  const clean: Record<string, unknown> = {
    order: clip(data.order, 40), status: clip(data.status, 40), event: clip(data.event, 80), title: clip(data.title, 120), discount: clip(data.discount, 30),
    url: sameOriginUrl(data.url, origin) ?? undefined,
  };
  const result = await sendNotification(env, {
    telegramId, accountId, category: promo ? 'cafe_promo' : 'cafe_order', scope, cafeOrigin: origin, cafe, locale, template: b.template as Template, data: clean,
    key: b.dedupe_key ? `cafe:${hash.slice(0, 16)}:${clip(b.dedupe_key, 120)}` : undefined,
  });
  if (guest && result.ok) await env.DB.prepare('UPDATE guest_order_grants SET sends_count = sends_count + 1 WHERE token_hash = ?').bind(guest.token_hash).run();
  return json(result);
}

