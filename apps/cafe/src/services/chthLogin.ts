import type { Context, Hono } from 'hono';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import {
  CALLBACK_PATH, CHTH_ID_PUBLIC_KEYS, authorizeUrl, cafeNotify, cafeOptin, cafeOrderLink, exchangeCafeCode, pkcePair, randomToken, verifyIdToken
} from '@chth/ui/auth-protocol';
import type { Env } from '../server';
import { CHTH_PLACEHOLDER_PREFIX, isChthPlaceholder, normalizePhone } from './customers';
import { loyaltySettings, memberBalance, syncOrderLoyalty } from './loyalty';
import { bumpDataVersion, ensureFeatureTables, trackingToken } from './operations';
import { ensureBaseSchema } from './baseSchema';

type Bindings = Env['Bindings'];
type Row = Record<string, any>;

const SESSION_COOKIE = 'cafe_customer_session';
const FLOW_COOKIE = 'cafe_chth_flow';
const SESSION_SECONDS = 30 * 86400;
const FLOW_SECONDS = 600;
const TICKET_SECONDS = 3300;
const NOTIFY_STATUSES = new Set(['preparing', 'ready', 'completed', 'cancelled']);
const ORDER_TOKEN = /^ord_[A-Za-z0-9_-]{16,64}$/;

interface CustomerSession {
  u: string; name: string; avatar: string; tg: boolean;
  ticket?: string; ticketExp?: number;
  poll?: string; want?: { tx: boolean; promo: boolean };
}

/** Customer sign-in is on unless the deployment sets CHTH_LOGIN=off. */
export const chthLoginEnabled = (env: Bindings) => String(env.CHTH_LOGIN ?? '').toLowerCase() !== 'off';

const CAFE_ID_ORIGIN = 'https://id.chth.wtf';

function idOrigin(env: Bindings) {
  if (!env.CHTH_ID_ORIGIN) return CAFE_ID_ORIGIN;
  try {
    const u = new URL(env.CHTH_ID_ORIGIN);
    const path = u.pathname.replace(/\/$/, '');
    return path ? `${u.origin}${path}` : u.origin;
  } catch { return CAFE_ID_ORIGIN; }
}

function pinnedKeys(env: Bindings) {
  if (env.CHTH_ID_PUBLIC_KEYS) {
    try { const keys = JSON.parse(env.CHTH_ID_PUBLIC_KEYS); if (Array.isArray(keys) && keys.length) return keys as { x: string; kid?: string }[]; } catch { /* use the pinned key */ }
  }
  return CHTH_ID_PUBLIC_KEYS as readonly { x: string; kid?: string }[];
}

const idFetch: typeof fetch = (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(6000) });
const io = (env: Bindings) => ({ idOrigin: idOrigin(env), fetch: idFetch });
const cafeOrigin = (c: Context<Env>) => new URL(c.req.url).origin;

/** Pinned keys first; a rotated key is read from the JWKS of the same origin and cached for an hour. */
async function verifyToken(env: Bindings, token: string, audience: string, nonce: string) {
  const issuer = idOrigin(env);
  const first = await verifyIdToken(token, { keys: pinnedKeys(env), audience, issuer, nonce });
  if (first.ok || first.error !== 'signature') return first;
  let keys: { x: string; kid?: string }[] = [];
  try {
    const cached = await env.KV.get('chth:jwks');
    if (cached) keys = JSON.parse(cached);
    else {
      const res = await idFetch(`${issuer}/.well-known/jwks.json`);
      if (res.ok) {
        keys = ((await res.json()) as { keys?: { x: string; kid?: string }[] }).keys ?? [];
        if (keys.length) await env.KV.put('chth:jwks', JSON.stringify(keys), { expirationTtl: 3600 });
      }
    }
  } catch { /* keep the first result */ }
  return keys.length ? verifyIdToken(token, { keys, audience, issuer, nonce }) : first;
}

async function ensureTables(env: Bindings) {
  await ensureBaseSchema(env.DB);
  await ensureFeatureTables(env.DB);
}

/** Only same-site paths survive, so the sign-in cannot bounce a customer to another site. */
const safeReturn = (value: unknown) => {
  const path = typeof value === 'string' ? value : '';
  return /^\/(?![/\\])[^\s]*$/.test(path) && !path.startsWith('/api/') ? path.slice(0, 300) : '/';
};

/**
 * Requests the MCP endpoint makes to this same Worker on a customer's behalf. They are matched by the Request object itself,
 * which no outside caller can supply, so a customer's own access token acts as their sign-in only for those requests.
 */
export const agentIdentities = new WeakMap<Request, { user: string; name: string }>();

export async function readSession(c: Context<Env>): Promise<{ id: string; data: CustomerSession } | null> {
  const agent = agentIdentities.get(c.req.raw);
  if (agent) return { id: `agent:${agent.user}`, data: { u: agent.user, name: agent.name, avatar: '', tg: false } };
  if (!c.env.SESSION_SECRET || !c.env.KV) return null;
  const id = await getSignedCookie(c, c.env.SESSION_SECRET, SESSION_COOKIE);
  if (!id) return null;
  const raw = await c.env.KV.get(`customer:${id}`);
  if (!raw) return null;
  try { return { id, data: JSON.parse(raw) as CustomerSession }; } catch { return null; }
}

const saveSession = (env: Bindings, id: string, data: CustomerSession) =>
  env.KV.put(`customer:${id}`, JSON.stringify(data), { expirationTtl: SESSION_SECONDS });

/** Turns a CHTH ID sign-in into a club member: an existing phone match, the linked member, or a new one. */
async function linkMember(env: Bindings, claims: Row): Promise<{ customerId: string; created: boolean }> {
  const db = env.DB;
  const user = String(claims.sub);
  const name = String(claims.name || 'Guest').trim().slice(0, 100) || 'Guest';
  const avatar = typeof claims.picture === 'string' ? claims.picture.slice(0, 500) : '';
  const phone = claims.phone ? normalizePhone(claims.phone) : '';
  const phoneDigits = phone.replace('+', '').length;
  const realPhone = phoneDigits >= 5 && phoneDigits <= 20 ? phone : '';
  const tg = claims.telegram_linked === true ? 1 : 0;
  const now = new Date().toISOString();

  const linked = await db.prepare('SELECT customer_id FROM customer_chth WHERE chth_user_id = ?').bind(user).first<{ customer_id: string }>();
  if (linked) {
    await db.prepare('UPDATE customer_chth SET name = ?, avatar_url = ?, telegram_linked = ?, last_seen_at = ? WHERE chth_user_id = ?').bind(name, avatar, tg, now, user).run();
    const current = await db.prepare('SELECT phone FROM customers WHERE id = ?').bind(linked.customer_id).first<{ phone: string }>();
    if (!current) {
      await db.prepare('DELETE FROM customer_chth WHERE chth_user_id = ?').bind(user).run();
    } else {
      if (realPhone && isChthPlaceholder(current.phone)) return { customerId: await adoptPhone(db, user, linked.customer_id, realPhone), created: false };
      return { customerId: linked.customer_id, created: false };
    }
  }

  if (realPhone) {
    const owner = await db.prepare('SELECT c.id, k.chth_user_id FROM customers c LEFT JOIN customer_chth k ON k.customer_id = c.id WHERE c.phone = ?').bind(realPhone).first<{ id: string; chth_user_id: string | null }>();
    // A number already tied to a different CHTH ID is never handed to this one.
    if (owner && !owner.chth_user_id) {
      await db.prepare('INSERT INTO customer_chth (chth_user_id, customer_id, name, avatar_url, telegram_linked, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(user, owner.id, name, avatar, tg, now, now).run();
      return { customerId: owner.id, created: false };
    }
    if (!owner) return { customerId: await createMember(db, user, name, avatar, tg, realPhone), created: true };
  }
  return { customerId: await createMember(db, user, name, avatar, tg, `${CHTH_PLACEHOLDER_PREFIX}${user}`), created: true };
}

async function createMember(db: D1Database, user: string, name: string, avatar: string, tg: number, phone: string) {
  const id = `cus-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  await db.batch([
    db.prepare('INSERT INTO customers (id, name, phone, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, name, phone, '', now, now),
    db.prepare('INSERT INTO customer_chth (chth_user_id, customer_id, name, avatar_url, telegram_linked, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(user, id, name, avatar, tg, now, now)
  ]);
  return id;
}

/** A member who signed in without a phone shares one later: their record takes the number, or folds into the one that already has it. */
async function adoptPhone(db: D1Database, user: string, customerId: string, phone: string) {
  const other = await db.prepare('SELECT c.id, k.chth_user_id FROM customers c LEFT JOIN customer_chth k ON k.customer_id = c.id WHERE c.phone = ? AND c.id != ?').bind(phone, customerId).first<{ id: string; chth_user_id: string | null }>();
  const now = new Date().toISOString();
  if (!other) {
    await db.prepare('UPDATE customers SET phone = ?, updated_at = ? WHERE id = ?').bind(phone, now, customerId).run();
    return customerId;
  }
  if (other.chth_user_id) return customerId;
  await db.batch([
    db.prepare('UPDATE orders SET customer_id = ? WHERE customer_id = ?').bind(other.id, customerId),
    db.prepare('UPDATE customer_ledger SET customer_id = ? WHERE customer_id = ?').bind(other.id, customerId),
    db.prepare('UPDATE customer_chth SET customer_id = ? WHERE chth_user_id = ?').bind(other.id, user),
    db.prepare('DELETE FROM customers WHERE id = ?').bind(customerId)
  ]);
  return other.id;
}

/** The club member behind the customer cookie, for orders placed while signed in. */
export async function memberFromSession(c: Context<Env>): Promise<{ id: string; name: string } | null> {
  if (!chthLoginEnabled(c.env)) return null;
  const session = await readSession(c);
  if (!session) return null;
  return c.env.DB.prepare('SELECT c.id, c.name FROM customer_chth k JOIN customers c ON c.id = k.customer_id WHERE k.chth_user_id = ?').bind(session.data.u).first<{ id: string; name: string }>();
}

const blank = (env: Bindings) => ({ enabled: chthLoginEnabled(env) && Boolean(env.SESSION_SECRET && env.KV), signedIn: false as const });

async function sendStatus(env: Bindings, token: string, orderNumber: string, status: string, url: string) {
  const result = await cafeNotify({ ...io(env), token, template: 'cafe.order_status', data: { order: orderNumber, status, ...(url ? { url } : {}) } });
  return result.ok === true;
}

/** Tells the customer in Telegram that their order moved on. Never throws: a message is a courtesy, the order status is what counts. */
export async function announceOrderStatus(env: Bindings, orderId: string, status: string, origin = '') {
  try {
    if (!chthLoginEnabled(env) || !NOTIFY_STATUSES.has(status) || !env.DB) return;
    const order = await env.DB.prepare('SELECT order_number, customer_id FROM orders WHERE id = ?').bind(orderId).first<Row>();
    if (!order) return;
    const url = origin ? `${origin}/` : '';
    const member = order.customer_id
      ? await env.DB.prepare('SELECT notify_token FROM customer_chth WHERE customer_id = ? AND notify_token IS NOT NULL AND allow_transactional = 1').bind(order.customer_id).first<{ notify_token: string }>()
      : null;
    if (member && await sendStatus(env, member.notify_token, String(order.order_number), status, url)) return;
    const guest = await env.DB.prepare('SELECT token FROM order_telegram WHERE order_id = ?').bind(orderId).first<{ token: string }>();
    if (guest) await sendStatus(env, guest.token, String(order.order_number), status, url);
  } catch (error) {
    console.warn('Order Telegram update failed:', error);
  }
}

/** Hearts on sold-out items: when stock returns, ping waitlisted guests who turned on offer updates. */
export async function announceWaitlistRestock(env: Bindings, menuItemId: string, origin = '') {
  try {
    if (!chthLoginEnabled(env) || !env.DB) return;
    await ensureFeatureTables(env.DB);
    const item = await env.DB.prepare('SELECT name FROM menu_items WHERE id = ?').bind(menuItemId).first<{ name: string }>();
    if (!item) return;
    const { results } = await env.DB.prepare(`
      SELECT DISTINCT k.notify_token FROM menu_waitlist w
      JOIN customer_chth k ON k.customer_id = w.customer_id
      WHERE w.menu_item_id = ? AND k.notify_token IS NOT NULL AND k.allow_promos = 1
    `).bind(menuItemId).all<{ notify_token: string }>();
    const url = origin ? `${origin}/` : '';
    const title = `${item.name} is back`;
    await Promise.allSettled(results.map(row => cafeNotify({
      ...io(env), token: row.notify_token, template: 'cafe.promotion',
      data: { title: title.slice(0, 80), discount: 'Back in stock', ...(url ? { url } : {}) }
    })));
    await env.DB.prepare('DELETE FROM menu_waitlist WHERE menu_item_id = ?').bind(menuItemId).run();
  } catch (error) {
    console.warn('Waitlist Telegram update failed:', error);
  }
}

export function registerChthLogin(app: Hono<Env>) {
  app.get('/api/auth/chth/start', async c => {
    if (!chthLoginEnabled(c.env) || !c.env.SESSION_SECRET) return c.redirect('/?login=unavailable', 302);
    const origin = cafeOrigin(c);
    const { verifier, challenge } = await pkcePair();
    const state = randomToken(24);
    const nonce = randomToken(16);
    await c.env.KV.put(`chthflow:${state}`, JSON.stringify({ verifier, nonce, ret: safeReturn(c.req.query('return')) }), { expirationTtl: FLOW_SECONDS });
    await setSignedCookie(c, FLOW_COOKIE, state, c.env.SESSION_SECRET, { httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'Lax', path: '/api/auth/chth', maxAge: FLOW_SECONDS });
    const locale = /^[a-z]{2}$/.test(c.req.query('lang') ?? '') ? c.req.query('lang') : undefined;
    return c.redirect(authorizeUrl({
      idOrigin: idOrigin(c.env), clientId: `cafe_origin:${origin}`, redirectUri: `${origin}${CALLBACK_PATH}`,
      state, codeChallenge: challenge, scope: ['profile', 'phone'], locale, nonce
    }), 302);
  });

  app.get('/api/auth/chth/callback', async c => {
    const fail = (reason: string) => c.redirect(`/?login=${reason}`, 302);
    if (!chthLoginEnabled(c.env) || !c.env.SESSION_SECRET) return fail('unavailable');
    const state = c.req.query('state') ?? '';
    const cookieState = await getSignedCookie(c, c.env.SESSION_SECRET, FLOW_COOKIE);
    deleteCookie(c, FLOW_COOKIE, { path: '/api/auth/chth' });
    const flowRaw = state && cookieState === state ? await c.env.KV.get(`chthflow:${state}`) : null;
    if (!flowRaw) return fail('expired');
    await c.env.KV.delete(`chthflow:${state}`);
    const flow = JSON.parse(flowRaw) as { verifier: string; nonce: string; ret: string };
    const code = c.req.query('code');
    if (c.req.query('error') || !code) return c.redirect(flow.ret, 302);
    const origin = cafeOrigin(c);
    try {
      const token = await exchangeCafeCode({ ...io(c.env), clientId: `cafe_origin:${origin}`, code, codeVerifier: flow.verifier, redirectUri: `${origin}${CALLBACK_PATH}` });
      const verified = await verifyToken(c.env, token.id_token, origin, flow.nonce);
      if (!verified.ok) { console.warn('CHTH ID token rejected:', verified.error); return fail('failed'); }
      await ensureTables(c.env);
      const { created } = await linkMember(c.env, verified.claims);
      if (created) await bumpDataVersion(c.env.DB);
      const sid = randomToken(24);
      await saveSession(c.env, sid, {
        u: String(verified.claims.sub), name: String(verified.claims.name || ''), avatar: String(verified.claims.picture || ''), tg: verified.claims.telegram_linked === true,
        ticket: token.optin_ticket, ticketExp: Math.floor(Date.now() / 1000) + TICKET_SECONDS
      });
      await setSignedCookie(c, SESSION_COOKIE, sid, c.env.SESSION_SECRET, { httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'Lax', path: '/', maxAge: SESSION_SECONDS });
      return c.redirect(flow.ret, 302);
    } catch (error) {
      console.warn('CHTH ID sign-in failed:', error);
      return fail('failed');
    }
  });

  app.post('/api/auth/chth/logout', async c => {
    const session = await readSession(c);
    if (session) await c.env.KV.delete(`customer:${session.id}`);
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json({ success: true });
  });

  app.get('/api/public/me', async c => {
    const session = await readSession(c);
    if (!session || !chthLoginEnabled(c.env)) return c.json({ data: blank(c.env) });
    const row = await c.env.DB.prepare(
      `SELECT k.customer_id, k.name, k.avatar_url, k.telegram_linked, k.notify_token, k.allow_transactional, k.allow_promos, c.phone
       FROM customer_chth k JOIN customers c ON c.id = k.customer_id WHERE k.chth_user_id = ?`
    ).bind(session.data.u).first<Row>();
    if (!row) return c.json({ data: blank(c.env) });
    const loyalty = await loyaltySettings(c.env.DB);
    const balance = loyalty.enabled ? await memberBalance(c.env.DB, row.customer_id) : null;
    const { results } = await c.env.DB.prepare('SELECT id, order_number, status, total_amount, createdAt FROM orders WHERE customer_id = ? ORDER BY createdAt DESC LIMIT 8').bind(row.customer_id).all<Row>();
    return c.json({
      data: {
        enabled: true, signedIn: true, name: row.name, avatar: row.avatar_url || null,
        hasPhone: !isChthPlaceholder(row.phone),
        telegramLinked: Boolean(row.telegram_linked) || session.data.tg,
        notify: { transactional: Boolean(row.notify_token && row.allow_transactional), promo: Boolean(row.notify_token && row.allow_promos), pending: Boolean(session.data.poll) },
        club: balance ? { stamps: balance.stamps, points: balance.points } : null,
        orders: results.map(o => ({ id: o.id, number: o.order_number, status: o.status, total: Number(o.total_amount), createdAt: o.createdAt }))
      }
    });
  });

  /** Last completed order lines for one-tap “usual” reorder on the public menu. */
  app.get('/api/public/me/usual', async c => {
    const session = await readSession(c);
    if (!session || !chthLoginEnabled(c.env)) return c.json({ data: null });
    const member = await c.env.DB.prepare('SELECT customer_id FROM customer_chth WHERE chth_user_id = ?').bind(session.data.u).first<{ customer_id: string }>();
    if (!member) return c.json({ data: null });
    const order = await c.env.DB.prepare(
      `SELECT id, order_number, order_type, createdAt FROM orders WHERE customer_id = ? AND status = 'completed' ORDER BY createdAt DESC LIMIT 1`
    ).bind(member.customer_id).first<Row>();
    if (!order) return c.json({ data: null });
    const { results } = await c.env.DB.prepare(
      `SELECT menu_item_id, item_name, quantity, unit_price, variants_json, for_person FROM order_items WHERE order_id = ?`
    ).bind(order.id).all<Row>();
    return c.json({
      data: {
        id: order.id, number: order.order_number, orderType: order.order_type, createdAt: order.createdAt,
        items: results.map(row => ({
          menuItemId: row.menu_item_id, itemName: row.item_name, quantity: Number(row.quantity),
          unitPrice: Number(row.unit_price), variants: (() => { try { return JSON.parse(String(row.variants_json || '[]')); } catch { return []; } })(),
          forPerson: row.for_person || ''
        }))
      }
    });
  });

  app.get('/api/public/me/waitlist', async c => {
    const session = await readSession(c);
    if (!session || !chthLoginEnabled(c.env)) return c.json({ data: [] });
    await ensureFeatureTables(c.env.DB);
    const member = await c.env.DB.prepare('SELECT customer_id FROM customer_chth WHERE chth_user_id = ?').bind(session.data.u).first<{ customer_id: string }>();
    if (!member) return c.json({ data: [] });
    const { results } = await c.env.DB.prepare('SELECT menu_item_id FROM menu_waitlist WHERE customer_id = ?').bind(member.customer_id).all<{ menu_item_id: string }>();
    return c.json({ data: results.map(row => row.menu_item_id) });
  });

  app.post('/api/public/me/waitlist', async c => {
    const session = await readSession(c);
    if (!session || !chthLoginEnabled(c.env)) return c.json({ success: false, message: 'Sign in first.' }, 401);
    await ensureFeatureTables(c.env.DB);
    const body = await c.req.json().catch(() => ({})) as Row;
    const menuItemId = typeof body.menuItemId === 'string' ? body.menuItemId.trim() : '';
    if (!menuItemId) return c.json({ success: false, message: 'Choose a menu item.' }, 400);
    const member = await c.env.DB.prepare('SELECT customer_id FROM customer_chth WHERE chth_user_id = ?').bind(session.data.u).first<{ customer_id: string }>();
    if (!member) return c.json({ success: false, message: 'Sign in first.' }, 401);
    const item = await c.env.DB.prepare('SELECT id, is_in_stock FROM menu_items WHERE id = ?').bind(menuItemId).first<{ id: string; is_in_stock: number }>();
    if (!item) return c.json({ success: false, message: 'That item is gone.' }, 404);
    if (item.is_in_stock) return c.json({ success: false, message: 'That item is already available.' }, 409);
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO menu_waitlist (id, customer_id, menu_item_id, created_at) VALUES (?, ?, ?, ?)`
    ).bind(crypto.randomUUID(), member.customer_id, menuItemId, new Date().toISOString()).run();
    return c.json({ success: true });
  });

  app.delete('/api/public/me/waitlist/:itemId', async c => {
    const session = await readSession(c);
    if (!session || !chthLoginEnabled(c.env)) return c.json({ success: false, message: 'Sign in first.' }, 401);
    await ensureFeatureTables(c.env.DB);
    const member = await c.env.DB.prepare('SELECT customer_id FROM customer_chth WHERE chth_user_id = ?').bind(session.data.u).first<{ customer_id: string }>();
    if (!member) return c.json({ success: false, message: 'Sign in first.' }, 401);
    await c.env.DB.prepare('DELETE FROM menu_waitlist WHERE customer_id = ? AND menu_item_id = ?').bind(member.customer_id, c.req.param('itemId')).run();
    return c.json({ success: true });
  });

  /** The two Telegram switches. Turning one on needs the one-hour ticket from sign-in; when it is spent the customer signs in again. */
  app.post('/api/public/me/notify', async c => {
    const session = await readSession(c);
    if (!session || !chthLoginEnabled(c.env)) return c.json({ success: false, message: 'Sign in first.' }, 401);
    const body = await c.req.json().catch(() => ({})) as Row;
    const tx = body.allowTransactional === true;
    const promo = body.allowPromos === true;
    const db = c.env.DB;
    const grant = await db.prepare('SELECT notify_token FROM customer_chth WHERE chth_user_id = ?').bind(session.data.u).first<{ notify_token: string | null }>();
    if (!grant) return c.json({ success: false, message: 'Sign in first.' }, 401);

    if (!tx && !promo) {
      if (grant.notify_token) {
        await idFetch(`${idOrigin(c.env)}/api/cafe-optout`, { method: 'POST', headers: { Authorization: `Bearer ${grant.notify_token}` } }).catch(() => null);
      }
      await db.prepare('UPDATE customer_chth SET notify_token = NULL, allow_transactional = 0, allow_promos = 0 WHERE chth_user_id = ?').bind(session.data.u).run();
      await saveSession(c.env, session.id, { ...session.data, poll: undefined, want: undefined });
      return c.json({ data: { status: 'ok', transactional: false, promo: false } });
    }

    const now = Math.floor(Date.now() / 1000);
    if (!session.data.ticket || (session.data.ticketExp ?? 0) < now) return c.json({ data: { status: 'reauth' } });
    try {
      const result = await cafeOptin({ ...io(c.env), ticket: session.data.ticket, origin: cafeOrigin(c), prefs: { allow_transactional: tx, allow_promos: promo } });
      if (result.status === 'ok') {
        await db.prepare('UPDATE customer_chth SET notify_token = ?, allow_transactional = ?, allow_promos = ?, telegram_linked = 1 WHERE chth_user_id = ?')
          .bind(result.notify_token, tx ? 1 : 0, promo ? 1 : 0, session.data.u).run();
        await saveSession(c.env, session.id, { ...session.data, tg: true, ticket: undefined, ticketExp: undefined, poll: undefined, want: undefined });
        return c.json({ data: { status: 'ok', transactional: tx, promo } });
      }
      const pollOrigin = new URL(result.poll_url).origin;
      if (pollOrigin !== idOrigin(c.env)) throw new Error('unexpected poll origin');
      await saveSession(c.env, session.id, { ...session.data, poll: result.poll_url, want: { tx, promo } });
      return c.json({ data: { status: 'needs_telegram', url: result.deep_link } });
    } catch (error) {
      if ((error as { body?: { error?: string } }).body?.error === 'invalid_ticket') return c.json({ data: { status: 'reauth' } });
      console.warn('Telegram opt-in failed:', error);
      return c.json({ success: false, message: 'Telegram updates are unavailable right now. Try again in a moment.' }, 502);
    }
  });

  app.get('/api/public/me/notify/poll', async c => {
    const session = await readSession(c);
    if (!session || !session.data.poll || !session.data.want) return c.json({ data: { status: 'idle' } });
    try {
      const res = await idFetch(session.data.poll);
      const body = await res.json() as { status?: string; notify_token?: string };
      if (body.status === 'ok' && body.notify_token) {
        const { tx, promo } = session.data.want;
        await c.env.DB.prepare('UPDATE customer_chth SET notify_token = ?, allow_transactional = ?, allow_promos = ?, telegram_linked = 1 WHERE chth_user_id = ?')
          .bind(body.notify_token, tx ? 1 : 0, promo ? 1 : 0, session.data.u).run();
        await saveSession(c.env, session.id, { ...session.data, tg: true, poll: undefined, want: undefined });
        return c.json({ data: { status: 'ok', transactional: tx, promo } });
      }
      if (body.status && body.status !== 'pending') await saveSession(c.env, session.id, { ...session.data, poll: undefined, want: undefined });
      return c.json({ data: { status: body.status === 'pending' ? 'pending' : body.status === 'declined' ? 'declined' : 'expired' } });
    } catch {
      return c.json({ data: { status: 'pending' } });
    }
  });

  /** A guest's order tracking in Telegram: no account, this order only. */
  app.post('/api/orders/:id/telegram', async c => {
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => ({})) as Row;
    if (!chthLoginEnabled(c.env) || body.token !== await trackingToken(id, c.env.SESSION_SECRET)) return c.json({ success: false, message: 'Order not found.' }, 404);
    const order = await c.env.DB.prepare('SELECT order_number, status FROM orders WHERE id = ?').bind(id).first<Row>();
    if (!order) return c.json({ success: false, message: 'Order not found.' }, 404);
    if (order.status === 'completed' || order.status === 'cancelled') return c.json({ success: false, message: 'This order is already closed.' }, 409);
    const existing = await c.env.DB.prepare('SELECT token FROM order_telegram WHERE order_id = ?').bind(id).first<{ token: string }>();
    let token = existing?.token;
    if (!token) {
      const origin = cafeOrigin(c);
      const cafe = await c.env.DB.prepare('SELECT cafe_name FROM settings WHERE id = ?').bind('cafe_config').first<{ cafe_name: string }>();
      try {
        token = (await cafeOrderLink({ ...io(c.env), orderId: id, origin, orderNumber: String(order.order_number), trackingUrl: `${origin}/`, cafeName: cafe?.cafe_name || undefined })).token;
      } catch (error) {
        console.warn('Order link failed:', error);
        return c.json({ success: false, message: 'Telegram tracking is unavailable right now.' }, 502);
      }
      if (!ORDER_TOKEN.test(token)) return c.json({ success: false, message: 'Telegram tracking is unavailable right now.' }, 502);
      await c.env.DB.prepare('INSERT OR IGNORE INTO order_telegram (order_id, token, created_at) VALUES (?, ?, ?)').bind(id, token, new Date().toISOString()).run();
      token = (await c.env.DB.prepare('SELECT token FROM order_telegram WHERE order_id = ?').bind(id).first<{ token: string }>())!.token;
    }
    return c.json({ data: { url: `https://t.me/chththcbot?start=${token}` } });
  });

  /** Stamps for an order placed as a guest, once the customer signs in on the same device. */
  app.post('/api/orders/:id/claim', async c => {
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => ({})) as Row;
    if (body.token !== await trackingToken(id, c.env.SESSION_SECRET)) return c.json({ success: false, message: 'Order not found.' }, 404);
    const member = await memberFromSession(c);
    if (!member) return c.json({ success: false, message: 'Sign in first.' }, 401);
    const order = await c.env.DB.prepare('SELECT customer_id, status FROM orders WHERE id = ?').bind(id).first<Row>();
    if (!order) return c.json({ success: false, message: 'Order not found.' }, 404);
    if (order.customer_id === member.id) return c.json({ data: { linked: true } });
    if (order.customer_id || order.status === 'cancelled') return c.json({ success: false, message: 'This order belongs to another member.' }, 409);
    await c.env.DB.prepare('UPDATE orders SET customer_id = ? WHERE id = ? AND customer_id IS NULL').bind(member.id, id).run();
    await syncOrderLoyalty(c.env.DB, id).catch(error => console.warn('Club balance sync failed:', error));
    return c.json({ data: { linked: true } });
  });

  /** Sends one offer to everyone who opted in to promotions. Capped per call to stay inside a Worker's subrequest budget. */
  app.post('/api/promotions/:id/announce', async c => {
    const promotion = await c.env.DB.prepare('SELECT name, kind, value FROM promotions WHERE id = ?').bind(c.req.param('id')).first<Row>();
    if (!promotion) return c.json({ success: false, message: 'Promotion not found.' }, 404);
    if (!chthLoginEnabled(c.env)) return c.json({ success: false, message: 'Customer sign-in is turned off.' }, 409);
    const { results } = await c.env.DB.prepare('SELECT notify_token FROM customer_chth WHERE notify_token IS NOT NULL AND allow_promos = 1 LIMIT 40').all<{ notify_token: string }>();
    const discount = promotion.kind === 'percent' ? `${promotion.value}%` : String(promotion.value);
    const origin = cafeOrigin(c);
    let sent = 0;
    for (const row of results) {
      try {
        const result = await cafeNotify({ ...io(c.env), token: row.notify_token, template: 'cafe.promotion', data: { title: String(promotion.name).slice(0, 80), discount, url: `${origin}/` } });
        if (result.ok) sent++;
      } catch (error) {
        console.warn('Offer message failed:', error);
      }
    }
    return c.json({ data: { audience: results.length, sent } });
  });
}
