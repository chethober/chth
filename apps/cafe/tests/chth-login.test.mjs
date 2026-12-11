import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { Miniflare, Log, LogLevel, convertV4MiniflareOptions } from 'miniflare';
import { pkceChallenge, signIdToken } from '../src/chth-kit/auth-protocol.js';

// Release 1.3: customers sign in with CHTH ID (id.chth.wtf) and hear about their order in @chththcbot.
// CHTH ID is mocked: it signs id_tokens with a throwaway Ed25519 key that the Worker is told to trust.
const ID = 'https://id.test';
const SECRET = 'test-session-secret-with-at-least-32-characters';
const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const privateJwk = { ...(await crypto.subtle.exportKey('jwk', pair.privateKey)), kid: 'test-key' };
const publicJwk = { kty: 'OKP', crv: 'Ed25519', x: privateJwk.x, kid: 'test-key' };

const idCalls = [];
let nextClaims = {};
let authorize = null;
let optinMode = 'ok';
let pollAnswer = { status: 'pending' };
let ticketsLeft = 0;
const outboundService = async request => {
  const url = new URL(request.url);
  if (url.origin !== ID) return new Response('blocked', { status: 502 });
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  const call = { path: url.pathname, body, auth: request.headers.get('Authorization') };
  idCalls.push(call);
  switch (url.pathname) {
    case '/oauth/token': {
      assert.equal(body.grant_type, 'authorization_code');
      assert.equal(await pkceChallenge(body.code_verifier), authorize.challenge);
      const now = Math.floor(Date.now() / 1000);
      const claims = { iss: ID, aud: 'http://localhost', iat: now, exp: now + 300, nonce: authorize.nonce, locale: 'en', picture: '', telegram_linked: false, ...nextClaims };
      ticketsLeft = 1;
      return Response.json({ id_token: await signIdToken(privateJwk, claims), token_type: 'id_token', expires_in: 300, optin_ticket: 'otk_testticket0123456789abcdef' });
    }
    case '/api/cafe-optin':
      if (!ticketsLeft) return Response.json({ error: 'invalid_ticket' }, { status: 400 });
      if (optinMode === 'needs_telegram') return Response.json({ status: 'needs_telegram', deep_link: 'https://t.me/chththcbot?start=optin_abc', poll_url: `${ID}/api/cafe-optin/poll?id=req_1&p=secret` });
      ticketsLeft = 0;
      return Response.json({ status: 'ok', notify_token: `cnt_${'m'.repeat(24)}` });
    case '/api/cafe-optin/poll':
      return Response.json(pollAnswer);
    case '/api/cafe-optout':
      return Response.json({ ok: true });
    case '/api/cafe-order-link':
      return Response.json({ deep_link: `https://t.me/chththcbot?start=ord_${'g'.repeat(24)}`, token: `ord_${'g'.repeat(24)}` });
    case '/api/cafe-notify':
      return Response.json({ ok: true, queued: true });
    default:
      return new Response('not found', { status: 404 });
  }
};

const bundle = await build({ entryPoints: ['src/server.ts'], bundle: true, format: 'esm', platform: 'browser', loader: { '.sql': 'text' }, write: false });
const mf = new Miniflare(convertV4MiniflareOptions({
  log: new Log(LogLevel.NONE), modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-01',
  d1Databases: { DB: 'chth-login-cafe' }, kvNamespaces: ['KV'], outboundService,
  bindings: {
    ADMIN_PASSWORD: 'test-admin-password', PANEL_PASSWORD: 'test-panel-password', SESSION_SECRET: SECRET, CAFE_DEV_PROXY: 'true',
    CHTH_ID_ORIGIN: ID, CHTH_ID_PUBLIC_KEYS: JSON.stringify([publicJwk])
  }
}));
let checks = 0;
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
const ok = value => { assert.ok(value); checks++; };
let adminCookie = '', panelCookie = '';
const request = (path, body, method, host = 'localhost', cookie = '') => mf.dispatchFetch(`http://${host}${path}`, {
  method: method || (body === undefined ? 'GET' : 'POST'), redirect: 'manual',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});
const admin = (path, body, method) => request(path, body, method, 'localhost', adminCookie);
const panel = (path, body, method) => request(path, body, method, 'panel.localhost', panelCookie);
const visitor = (path, body, method) => request(path, body, method);
const json = async response => (await response).json();
const cookiesOf = response => response.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');

/** Walks the browser's route: our /start, CHTH ID, our /callback. Resolves to the callback response and the customer cookie. */
async function signIn(claims, { returnTo = '/', tamperState = false } = {}) {
  const start = await request(`/api/auth/chth/start?return=${encodeURIComponent(returnTo)}&lang=fa`);
  check(start.status, 302);
  const location = new URL(start.headers.get('location'));
  check(location.origin, ID);
  authorize = { state: location.searchParams.get('state'), nonce: location.searchParams.get('nonce'), challenge: location.searchParams.get('code_challenge'), params: location.searchParams };
  nextClaims = claims;
  const flow = cookiesOf(start);
  const callback = await request(`/api/auth/chth/callback?code=abc&state=${tamperState ? 'other' : authorize.state}`, undefined, 'GET', 'localhost', flow);
  return { callback, cookie: cookiesOf(callback).split('; ').filter(c => c.startsWith('cafe_customer_session=')).join('; ') };
}
const waitFor = async (predicate, what) => {
  for (let i = 0; i < 40; i++) { if (predicate()) return; await new Promise(resolve => setTimeout(resolve, 25)); }
  assert.fail(`Timed out waiting for ${what}`);
};
const notifies = () => idCalls.filter(c => c.path === '/api/cafe-notify');

try {
  const db = await mf.getD1Database('DB');
  const schema = (await readFile('schema.sql', 'utf8')).replace(/^--.*$/gm, '');
  for (const sql of schema.match(/CREATE TRIGGER[\s\S]*?\nEND;|CREATE TABLE[\s\S]*?;|INSERT[\s\S]*?;/g)) await db.prepare(sql).run();
  const allDay = JSON.stringify(Object.fromEntries(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => [day, { open: '00:00', close: '23:59', closed: false }])));
  await db.prepare("UPDATE settings SET open_hours = ?, time_zone = 'UTC', telegram_bot_token = '', telegram_chat_id = '', notify_sales = 0, notify_low_stock = 0 WHERE id = 'cafe_config'").bind(allDay).run();
  adminCookie = cookiesOf(await request('/api/auth/login', { password: 'test-admin-password' }));
  panelCookie = cookiesOf(await request('/api/auth/login', { password: 'test-panel-password' }, 'POST', 'panel.localhost'));
  const line = { menuItemId: 'item-espresso', itemName: 'Espresso', quantity: 1, unitPrice: 120, variants: [] };
  const publicOrder = (cookie, extra = {}) => request('/api/orders', { id: `public-${crypto.randomUUID()}`, customerName: 'Typed Name', orderType: 'takeout', paymentMethod: 'cash', items: [line], ...extra }, 'POST', 'localhost', cookie);
  await db.prepare("UPDATE settings SET loyalty = ? WHERE id = 'cafe_config'").bind(JSON.stringify({ enabled: true, stampsPerReward: 2, stampCategoryIds: [], spendPerPoint: 100, pointValue: 1 })).run();

  // --- Signed out: the route is public and reports it.
  check((await json(visitor('/api/public/me'))).data.signedIn, false);
  check((await visitor('/api/auth/chth/logout', {})).status, 200);
  check((await visitor('/api/public/me/notify', { allowTransactional: true })).status, 401);

  // --- The sign-in request: a public client with PKCE, our own callback, and no notification scope.
  let result = await signIn({ sub: 'usr_alice', name: 'Alice' }, { returnTo: '//evil.example/steal' });
  check(authorize.params.get('client_id'), 'cafe_origin:http://localhost');
  check(authorize.params.get('redirect_uri'), 'http://localhost/api/auth/chth/callback');
  check([authorize.params.get('response_type'), authorize.params.get('code_challenge_method'), authorize.params.get('scope'), authorize.params.get('ui_locales')], ['code', 'S256', 'profile phone', 'fa']);
  check(result.callback.status, 302);
  check(result.callback.headers.get('location'), '/');
  ok(result.cookie.startsWith('cafe_customer_session='));
  check(result.callback.headers.getSetCookie().find(c => c.startsWith('cafe_customer_session=')).includes('SameSite=Lax'), true);
  check(result.callback.headers.getSetCookie().find(c => c.startsWith('cafe_customer_session=')).includes('HttpOnly'), true);
  let alice = result.cookie;

  // --- Anything that does not verify signs nobody in.
  check((await signIn({ sub: 'usr_x', name: 'X' }, { tamperState: true })).callback.headers.get('location'), '/?login=expired');
  check((await signIn({ sub: 'usr_x', name: 'X', aud: 'https://other.example' })).callback.headers.get('location'), '/?login=failed');
  check((await signIn({ sub: 'usr_x', name: 'X', nonce: 'wrong' })).callback.headers.get('location'), '/?login=failed');
  check((await signIn({ sub: 'usr_x', name: 'X', exp: 1 })).callback.headers.get('location'), '/?login=failed');
  const denied = await request('/api/auth/chth/callback?error=access_denied&state=nothing');
  check(denied.headers.get('location'), '/?login=expired');
  check((await db.prepare("SELECT COUNT(*) AS n FROM customer_chth WHERE chth_user_id = 'usr_x'").first()).n, 0);

  // --- A first sign-in makes a club member with no phone; staff see them without a fake number.
  let me = (await json(request('/api/public/me', undefined, 'GET', 'localhost', alice))).data;
  check([me.signedIn, me.name, me.hasPhone, me.telegramLinked, me.notify, me.club, me.orders], [true, 'Alice', false, false, { transactional: false, promo: false, pending: false }, { stamps: 0, points: 0 }, []]);
  let members = (await json(panel('/api/customers'))).data;
  const aliceMember = members.find(m => m.name === 'Alice');
  check([aliceMember.phone, aliceMember.chth], ['', 1]);
  check((await panel(`/api/customers/${aliceMember.id}`, { name: 'Alice B.', phone: '', notes: 'Oat milk' }, 'PUT')).status, 200);
  check((await db.prepare('SELECT phone FROM customers WHERE id = ?').bind(aliceMember.id).first()).phone, 'chth:usr_alice');
  check((await panel(`/api/customers/${aliceMember.id}`, { name: 'Alice', phone: '', notes: '' }, 'PUT')).status, 200);
  check((await panel('/api/customers', { name: 'Bad', phone: '' })).status, 400);

  // --- Signing in again keeps the same member; login never turns notifications on.
  result = await signIn({ sub: 'usr_alice', name: 'Alice', telegram_linked: true });
  alice = result.cookie;
  check((await db.prepare('SELECT COUNT(*) AS n FROM customers').first()).n >= 1, true);
  check((await db.prepare("SELECT COUNT(*) AS n FROM customer_chth WHERE chth_user_id = 'usr_alice'").first()).n, 1);
  check((await db.prepare("SELECT notify_token, allow_transactional, allow_promos, telegram_linked FROM customer_chth WHERE chth_user_id = 'usr_alice'").first()), { notify_token: null, allow_transactional: 0, allow_promos: 0, telegram_linked: 1 });
  check(idCalls.some(c => c.path === '/api/cafe-optin'), false);

  // --- Ordering while signed in links the order to the member with no phone typed, and keeps the name typed.
  const memberOrder = (await json(publicOrder(alice))).data;
  check([memberOrder.customerId, memberOrder.customerName], [aliceMember.id, 'Typed Name']);
  const aliceOrderId = memberOrder.id;

  // --- A guest order can be tracked in Telegram with its tracking token, once, and claimed after signing in.
  const guestOrder = (await json(publicOrder(''))).data;
  check(guestOrder.customerId ?? null, null);
  check((await visitor(`/api/orders/${guestOrder.id}/telegram`, { token: 'nope' })).status, 404);
  check((await visitor(`/api/orders/${guestOrder.id}/telegram`, {})).status, 404);
  const link = (await json(visitor(`/api/orders/${guestOrder.id}/telegram`, { token: guestOrder.trackingToken }))).data;
  check(link.url, `https://t.me/chththcbot?start=ord_${'g'.repeat(24)}`);
  const orderLink = idCalls.find(c => c.path === '/api/cafe-order-link');
  check([orderLink.body.order_id, orderLink.body.origin, orderLink.body.tracking_url], [guestOrder.id, 'http://localhost', 'http://localhost/']);
  check((await json(visitor(`/api/orders/${guestOrder.id}/telegram`, { token: guestOrder.trackingToken }))).data.url, link.url);
  check(idCalls.filter(c => c.path === '/api/cafe-order-link').length, 1);

  check((await visitor(`/api/orders/${guestOrder.id}/claim`, { token: guestOrder.trackingToken })).status, 401);
  check((await request(`/api/orders/${guestOrder.id}/claim`, { token: 'nope' }, 'POST', 'localhost', alice)).status, 404);
  check((await json(request(`/api/orders/${guestOrder.id}/claim`, { token: guestOrder.trackingToken }, 'POST', 'localhost', alice))).data.linked, true);
  check((await db.prepare('SELECT customer_id FROM orders WHERE id = ?').bind(guestOrder.id).first()).customer_id, aliceMember.id);
  const stranger = (await json(publicOrder(''))).data;
  result = await signIn({ sub: 'usr_bob', name: 'Bob' });
  const bob = result.cookie;
  check((await request(`/api/orders/${guestOrder.id}/claim`, { token: guestOrder.trackingToken }, 'POST', 'localhost', bob)).status, 409);
  check((await request(`/api/orders/${stranger.id}/claim`, { token: stranger.trackingToken }, 'POST', 'localhost', bob)).status, 200);

  // --- Order updates: nothing is sent until the customer opts in; then each step of the order goes out once.
  const move = (id, status) => panel(`/api/orders/${id}/status`, { status }, 'PUT');
  check((await move(aliceOrderId, 'preparing')).status, 200);
  await new Promise(resolve => setTimeout(resolve, 100));
  check(notifies().length, 0);

  check((await request('/api/public/me/notify', { allowTransactional: true }, 'POST', 'localhost', alice)).status, 200);
  me = (await json(request('/api/public/me', undefined, 'GET', 'localhost', alice))).data;
  check([me.notify.transactional, me.notify.promo, me.telegramLinked], [true, false, true]);
  const optin = idCalls.filter(c => c.path === '/api/cafe-optin').at(-1);
  check(optin.body, { ticket: 'otk_testticket0123456789abcdef', origin: 'http://localhost', prefs: { allow_transactional: true, allow_promos: false } });
  // The ticket is spent: another change goes back through sign-in.
  check((await json(request('/api/public/me/notify', { allowTransactional: true, allowPromos: true }, 'POST', 'localhost', alice))).data.status, 'reauth');

  check((await move(aliceOrderId, 'ready')).status, 200);
  await waitFor(() => notifies().length === 1, 'the ready message');
  check([notifies()[0].auth, notifies()[0].body.template, notifies()[0].body.data.status, notifies()[0].body.data.order], [`Bearer cnt_${'m'.repeat(24)}`, 'cafe.order_status', 'ready', memberOrder.orderNumber]);
  check((await move(aliceOrderId, 'ready')).status, 200);
  check((await move(aliceOrderId, 'completed')).status, 200);
  await waitFor(() => notifies().length === 2, 'the completed message');
  check(notifies()[1].body.data.status, 'completed');
  check((await json(request('/api/public/me', undefined, 'GET', 'localhost', alice))).data.club, { stamps: 1, points: 1 });

  // An order claimed by the member tells the member; a guest order tells the guest's own Telegram; others stay quiet.
  const guestTwo = (await json(publicOrder(''))).data;
  check((await visitor(`/api/orders/${guestTwo.id}/telegram`, { token: guestTwo.trackingToken })).status, 200);
  check((await move(guestOrder.id, 'preparing')).status, 200);
  check((await move(guestTwo.id, 'preparing')).status, 200);
  check((await move(stranger.id, 'preparing')).status, 200);
  await waitFor(() => notifies().length === 4, 'the other messages');
  await new Promise(resolve => setTimeout(resolve, 100));
  check(notifies().length, 4);
  const byOrder = number => notifies().find(c => c.body.data.order === number)?.auth;
  check(byOrder(guestOrder.orderNumber), `Bearer cnt_${'m'.repeat(24)}`);
  check(byOrder(guestTwo.orderNumber), `Bearer ord_${'g'.repeat(24)}`);
  check(byOrder(stranger.orderNumber), undefined);

  // Turning updates off tells CHTH ID and stops the messages.
  check((await json(request('/api/public/me/notify', {}, 'POST', 'localhost', alice))).data, { status: 'ok', transactional: false, promo: false });
  check(idCalls.some(c => c.path === '/api/cafe-optout' && c.auth === `Bearer cnt_${'m'.repeat(24)}`), true);
  check((await db.prepare("SELECT notify_token FROM customer_chth WHERE chth_user_id = 'usr_alice'").first()).notify_token, null);

  // --- Telegram not linked yet: the person approves in the bot, and the café polls.
  optinMode = 'needs_telegram';
  result = await signIn({ sub: 'usr_alice', name: 'Alice' });
  const aliceAgain = result.cookie;
  const pending = (await json(request('/api/public/me/notify', { allowTransactional: true, allowPromos: true }, 'POST', 'localhost', aliceAgain))).data;
  check(pending, { status: 'needs_telegram', url: 'https://t.me/chththcbot?start=optin_abc' });
  check((await json(request('/api/public/me', undefined, 'GET', 'localhost', aliceAgain))).data.notify.pending, true);
  check((await json(request('/api/public/me/notify/poll', undefined, 'GET', 'localhost', aliceAgain))).data.status, 'pending');
  pollAnswer = { status: 'ok', notify_token: `cnt_${'p'.repeat(24)}` };
  check((await json(request('/api/public/me/notify/poll', undefined, 'GET', 'localhost', aliceAgain))).data, { status: 'ok', transactional: true, promo: true });
  check((await json(request('/api/public/me/notify/poll', undefined, 'GET', 'localhost', aliceAgain))).data.status, 'idle');
  check((await db.prepare("SELECT notify_token, allow_transactional, allow_promos FROM customer_chth WHERE chth_user_id = 'usr_alice'").first()), { notify_token: `cnt_${'p'.repeat(24)}`, allow_transactional: 1, allow_promos: 1 });

  // --- Offers go to the members who asked for them, and only the admin can send them.
  const promo = (await json(admin('/api/promotions', { name: 'Happy hour', kind: 'percent', value: 15 }))).data;
  check((await panel(`/api/promotions/${promo.id}/announce`, {})).status, 403);
  check((await visitor(`/api/promotions/${promo.id}/announce`, {})).status, 401);
  check((await admin('/api/promotions/missing/announce', {})).status, 404);
  const before = notifies().length;
  check((await json(admin(`/api/promotions/${promo.id}/announce`, {}))).data, { audience: 1, sent: 1 });
  const offer = notifies().at(-1);
  check(notifies().length, before + 1);
  check([offer.auth, offer.body.template, offer.body.data.title, offer.body.data.discount], [`Bearer cnt_${'p'.repeat(24)}`, 'cafe.promotion', 'Happy hour', '15%']);

  // --- A phone shared later joins the member to the club account that already has the number.
  const regular = (await json(panel('/api/customers', { name: 'Regular', phone: '0912 555 1234' }))).data;
  await db.prepare("INSERT INTO customer_ledger (id, customer_id, kind, stamps, points, note, created_at) VALUES ('led-1', ?, 'adjust', 3, 0, 'Welcome', ?)").bind(regular.id, new Date().toISOString()).run();
  result = await signIn({ sub: 'usr_carol', name: 'Carol', phone: '09125551234' });
  check((await db.prepare("SELECT customer_id FROM customer_chth WHERE chth_user_id = 'usr_carol'").first()).customer_id, regular.id);
  check((await json(request('/api/public/me', undefined, 'GET', 'localhost', result.cookie))).data.club.stamps, 3);
  // Another sign-in cannot take over a number that already belongs to Carol.
  result = await signIn({ sub: 'usr_mallory', name: 'Mallory', phone: '+98 912 555 1234' });
  const mallory = (await db.prepare("SELECT customer_id FROM customer_chth WHERE chth_user_id = 'usr_mallory'").first()).customer_id;
  ok(mallory !== regular.id);
  check((await db.prepare('SELECT phone FROM customers WHERE id = ?').bind(mallory).first()).phone, 'chth:usr_mallory');
  // Alice shares a number she did not before: her record takes it.
  result = await signIn({ sub: 'usr_alice', name: 'Alice', phone: '0935 111 2222' });
  check((await db.prepare('SELECT phone FROM customers WHERE id = ?').bind(aliceMember.id).first()).phone, '09351112222');
  check((await json(request('/api/public/me', undefined, 'GET', 'localhost', result.cookie))).data.hasPhone, true);
  // And a sign-in that brings a number staff already hold for someone else folds the order history in.
  const dave = (await json(panel('/api/customers', { name: 'Dave', phone: '0990 000 0001' }))).data;
  result = await signIn({ sub: 'usr_dave', name: 'Dave' });
  const daveCookie = result.cookie;
  const daveOrder = (await json(publicOrder(daveCookie))).data;
  result = await signIn({ sub: 'usr_dave', name: 'Dave', phone: '0990 000 0001' });
  check((await db.prepare("SELECT customer_id FROM customer_chth WHERE chth_user_id = 'usr_dave'").first()).customer_id, dave.id);
  check((await db.prepare('SELECT customer_id FROM orders WHERE id = ?').bind(daveOrder.id).first()).customer_id, dave.id);
  check((await db.prepare("SELECT COUNT(*) AS n FROM customers WHERE phone = 'chth:usr_dave'").first()).n, 0);

  // --- Signing out ends the session; deleting a member forgets the link.
  check((await request('/api/auth/chth/logout', {}, 'POST', 'localhost', alice)).status, 200);
  check((await json(request('/api/public/me', undefined, 'GET', 'localhost', alice))).data.signedIn, false);
  check((await admin(`/api/customers/${regular.id}`, undefined, 'DELETE')).status, 200);
  check((await db.prepare("SELECT COUNT(*) AS n FROM customer_chth WHERE chth_user_id = 'usr_carol'").first()).n, 0);

  // --- The café can switch the sign-in off.
  const off = new Miniflare(convertV4MiniflareOptions({
    log: new Log(LogLevel.NONE), modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-01',
    d1Databases: { DB: 'chth-login-off' }, kvNamespaces: ['KV'], outboundService,
    bindings: { ADMIN_PASSWORD: 'test-admin-password', PANEL_PASSWORD: 'test-panel-password', SESSION_SECRET: SECRET, CHTH_LOGIN: 'off' }
  }));
  try {
    const offDb = await off.getD1Database('DB');
    for (const sql of schema.match(/CREATE TRIGGER[\s\S]*?\nEND;|CREATE TABLE[\s\S]*?;|INSERT[\s\S]*?;/g)) await offDb.prepare(sql).run();
    check((await (await off.dispatchFetch('http://localhost/api/public/me')).json()).data, { enabled: false, signedIn: false });
    check((await off.dispatchFetch('http://localhost/api/auth/chth/start', { redirect: 'manual' })).headers.get('location'), '/?login=unavailable');
  } finally {
    await off.dispose();
  }

  console.log(`Passed ${checks} CHTH login assertions.`);
} finally {
  await mf.dispose();
}
