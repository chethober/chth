import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { build } from 'esbuild';
import { Miniflare, Log, LogLevel, convertV4MiniflareOptions } from 'miniflare';
import { signedHeaders } from '../kit/src/hub.js';
import { pkcePair, verifyIdToken, b64urlEncode } from '../kit/src/auth-protocol.js';

// CHTH ID against a fake Telegram and a fake Google: the sign-in flows in a browser, the bot's
// /internal/bot/* contract (chththcbot/docs/id-interface.md), café and first-party tokens, and notifications.

const ID = 'https://id.test';
const CAFE = 'https://beans.example';
const CAFE2 = 'https://roast.example';
const BOT_TOKEN = '123456:test-bot-token';
const SECRETS = { chththcbot: 'b'.repeat(32), shop: 's'.repeat(32), gym: 'y'.repeat(32) };
const telegram = [];
const sent = () => telegram.filter((t) => t.method === 'sendMessage').map((t) => t.body);
let googleNonce = null;
let googleProfile = { sub: 'g-1', email: 'ada@gmail.com', email_verified: true, name: 'Ada Lovelace' };

const pair = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const jwk = await webcrypto.subtle.exportKey('jwk', pair.privateKey);
const signingKey = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, d: jwk.d, kid: 'test-key' };

const jwt = (claims) => `${b64urlEncode(new TextEncoder().encode('{"alg":"RS256"}'))}.${b64urlEncode(new TextEncoder().encode(JSON.stringify(claims)))}.sig`;
async function outbound(request) {
  const url = new URL(request.url);
  if (url.hostname === 'api.telegram.org') {
    const method = url.pathname.split('/').pop();
    telegram.push({ method, token: url.pathname.split('/')[1], body: await request.json() });
    return Response.json({ ok: true, result: { message_id: telegram.length } });
  }
  if (url.hostname === 'oauth2.googleapis.com') {
    return Response.json({ id_token: jwt({ iss: 'https://accounts.google.com', aud: 'google-client', nonce: googleNonce, exp: Math.floor(Date.now() / 1000) + 600, ...googleProfile }) });
  }
  return new Response('unexpected ' + request.url, { status: 500 });
}

const bundle = await build({ entryPoints: ['id/src/index.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral', target: 'es2022', mainFields: ['module', 'main'] });
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  script: bundle.outputFiles[0].text,
  compatibilityDate: '2025-01-01',
  d1Databases: ['DB'],
  serviceBindings: { ASSETS: () => new Response('flag', { headers: { 'Content-Type': 'image/svg+xml' } }) },
  bindings: {
    ID_ORIGIN: ID, GOOGLE_CLIENT_ID: 'google-client', GOOGLE_CLIENT_SECRET: 'google-secret', CHTHTHCBOT_TOKEN: BOT_TOKEN,
    ID_SIGNING_KEY: JSON.stringify(signingKey),
    SOURCE_SECRETS: JSON.stringify({ ...SECRETS, chththcbot: 'stale'.repeat(8) }),
    SOURCE_SECRET_CHTHTHCBOT: SECRETS.chththcbot,
    DRAIN_BATCH: '10',
  },
  outboundService: outbound,
  log: new Log(LogLevel.ERROR),
}));

const db = await mf.getD1Database('DB');
for (const stmt of readFileSync('id/schema.sql', 'utf8').replace(/--.*$/gm, '').split(';').map((s) => s.trim()).filter(Boolean)) await db.prepare(stmt).run();

// ---- helpers

const jar = () => ({ cookies: {}, absorb(res) {
  for (const line of res.headers.getSetCookie?.() ?? []) {
    const [pair0, ...attrs] = line.split('; ');
    const [name, ...rest] = pair0.split('=');
    if (attrs.some((a) => /^Max-Age=0$/i.test(a))) delete this.cookies[name]; else this.cookies[name] = rest.join('=');
  }
}, header() { return Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; '); } });

async function browse(j, path, { method = 'GET', form, headers = {} } = {}) {
  const res = await mf.dispatchFetch(path.startsWith('http') ? path : ID + path, {
    method, redirect: 'manual',
    headers: { Cookie: j.header(), Origin: ID, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}), ...headers },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  j.absorb(res);
  return res;
}
const where = (res) => new URL(res.headers.get('Location'), ID);

let ctr = 0;
async function bot(name, body) {
  const url = `${ID}/internal/bot/${name}`;
  const text = JSON.stringify({ ...body, _n: ++ctr });
  const res = await mf.dispatchFetch(url, { method: 'POST', headers: await signedHeaders({ source: 'chththcbot', secret: SECRETS.chththcbot, url, body: text }), body: text });
  return { status: res.status, ...(await res.json()) };
}
async function internal(source, path, body) {
  const url = `${ID}${path}`;
  const text = JSON.stringify({ ...body, _n: ++ctr });
  const res = await mf.dispatchFetch(url, { method: 'POST', headers: await signedHeaders({ source, secret: SECRETS[source], url, body: text }), body: text });
  return { status: res.status, ...(await res.json()) };
}
const api = async (path, body, token) => {
  const res = await mf.dispatchFetch(ID + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  return { ...(await res.json()), http: res.status };
};
const U = (id, extra = {}) => ({ id, first_name: `User${id}`, username: `user${id}`, language_code: 'en', ...extra });

// Starts an /authorize round for a café (or product) client and returns where it stands.
async function authorize(j, { client, redirect, scope = 'profile', nonce = 'n-1', state = 'st-1', extra = '' }) {
  const pk = await pkcePair();
  const q = new URLSearchParams({ client_id: client, redirect_uri: redirect, response_type: 'code', scope, state, nonce, code_challenge: pk.challenge, code_challenge_method: 'S256' });
  const res = await browse(j, `/authorize?${q}${extra}`);
  assert.equal(res.status, 302);
  return { pk, state, nonce, req: where(res).searchParams.get('req') };
}
const cafeClient = (origin) => ({ client: `cafe_origin:${origin}`, redirect: `${origin}/api/auth/chth/callback` });

async function telegramLogin(j, a, user, { share = true } = {}) {
  const start = await browse(j, '/auth/start', { method: 'POST', form: { req: a.req, provider: 'telegram', ...(share ? { share_phone: 'on' } : {}) } });
  assert.equal(start.status, 303);
  const wait = where(start);
  const page = await (await browse(j, wait.pathname + wait.search)).text();
  const token = /start=login_([A-Za-z0-9_-]+)/.exec(page)?.[1];
  assert.ok(token, 'the approval page carries the deep link');
  const pending = await (await browse(j, `/auth/poll?id=${wait.searchParams.get('id')}`)).json();
  assert.equal(pending.status, 'pending');
  const seen = await bot('start', { kind: 'login', token, user });
  assert.equal(seen.ok, true); assert.equal(seen.code.length, 3);
  assert.ok(page.includes(seen.code), 'the page shows the same match code the bot shows');
  assert.equal((await bot('approve', { kind: 'login', token, approve: true, user })).ok, true);
  const poll = await (await browse(j, `/auth/poll?id=${wait.searchParams.get('id')}`)).json();
  assert.equal(poll.status, 'approved');
  return { token, poll, seen };
}
async function finish(j, a, redirect) {
  const done = await browse(j, `/auth/continue?req=${a.req}`);
  assert.equal(done.status, 200);
  const html = await done.text();
  const target = /href="(https:\/\/[^"]+callback[^"]+)"/.exec(html)?.[1]?.replace(/&amp;/g, '&');
  assert.ok(target, 'the done card links back with a code');
  const u = new URL(target);
  assert.equal(u.searchParams.get('state'), a.state);
  return u.searchParams.get('code');
}
const exchange = (a, client, redirect, code, verifier = a.pk.verifier) => api('/oauth/token', { grant_type: 'authorization_code', client_id: client, redirect_uri: redirect, code, code_verifier: verifier });

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log(`  ✓ ${name}`); };
const keys = [{ x: signingKey.x, kid: signingKey.kid }];
const state = {};

try {
  await test('the bot contract is signed: unsigned, wrong source, wrong secret and replays are refused', async () => {
    assert.equal((await bot('ping', {})).ok, true);
    const noSig = await mf.dispatchFetch(`${ID}/internal/bot/ping`, { method: 'POST', body: '{}' });
    assert.equal(noSig.status, 401);
    const url = `${ID}/internal/bot/ping`;
    const shopOnBot = await mf.dispatchFetch(url, { method: 'POST', headers: await signedHeaders({ source: 'shop', secret: SECRETS.shop, url, body: '{}' }), body: '{}' });
    assert.equal(shopOnBot.status, 401);
    const wrong = await mf.dispatchFetch(url, { method: 'POST', headers: await signedHeaders({ source: 'chththcbot', secret: 'x'.repeat(32), url, body: '{}' }), body: '{}' });
    assert.equal(wrong.status, 401);
    const headers = await signedHeaders({ source: 'chththcbot', secret: SECRETS.chththcbot, url, body: '{}' });
    assert.equal((await mf.dispatchFetch(url, { method: 'POST', headers, body: '{}' })).status, 200);
    assert.equal((await mf.dispatchFetch(url, { method: 'POST', headers, body: '{}' })).status, 401);
    const bad = await bot('nope', { user: U(1) });
    assert.equal(bad.ok, false); assert.equal(bad.status, 404);
  });

  await test('Telegram sign-in for a café: approval card, bot approval, id_token, and nothing is switched on', async () => {
    const j = jar();
    const c = cafeClient(CAFE);
    const a = await authorize(j, { ...c, scope: 'profile phone' });
    const page = await (await browse(j, `/authorize?req=${a.req}`)).text();
    assert.match(page, /beans\.example/);
    assert.match(page, /name="share_phone"[^>]*checked|checked[^>]*name="share_phone"/, 'phone sharing is on by default');
    const { seen } = await telegramLogin(j, a, U(111, { first_name: 'Ada' }), { share: true });
    assert.equal(seen.host, 'beans.example'); assert.equal(seen.verified, false); assert.equal(seen.cafe, 'beans.example');
    assert.ok(j.cookies['__Host-chth_sso'], 'the SSO cookie is set');
    const code = await finish(j, a);
    const bad = await exchange(a, c.client, c.redirect, code, 'wrong'.repeat(10));
    assert.equal(bad.http, 400);
    const retry = await exchange(a, c.client, c.redirect, code);
    assert.equal(retry.http, 400, 'a code is single use, even after a failed try');
    // A fresh run, redeemed correctly.
    const j2 = jar(); Object.assign(j2.cookies, j.cookies);
    const b = await authorize(j2, { ...c, scope: 'profile phone', state: 'st-2', nonce: 'n-2' });
    const instant = await browse(j2, `/authorize?req=${b.req}`);
    assert.equal(instant.status, 200, 'a café that needs consent still asks (returning card)');
    const cont = await browse(j2, '/authorize/continue', { method: 'POST', form: { req: b.req } });
    assert.equal(cont.status, 303);
    assert.match(where(cont).pathname, /\/auth\/continue/);
    const code2 = await finish(j2, b);
    const token = await exchange(b, c.client, c.redirect, code2);
    assert.equal(token.http, 200);
    const v = await verifyIdToken(token.id_token, { keys, audience: CAFE, issuer: ID, nonce: 'n-2' });
    assert.equal(v.ok, true, JSON.stringify(v));
    assert.match(v.claims.sub, /^usr_/);
    assert.equal(v.claims.name, 'Ada'); assert.equal(v.claims.telegram_linked, true);
    assert.equal(v.claims.email, undefined); assert.equal(v.claims.phone, undefined);
    assert.match(token.optin_ticket, /^otk_/);
    assert.equal((await verifyIdToken(token.id_token, { keys, audience: CAFE2, issuer: ID })).ok, false, 'the audience is the café');
    state.ticket = token.optin_ticket; state.sub = v.claims.sub;
    assert.equal(sent().length, 0, 'signing in never sends or switches on notifications');
    const jwks = await (await mf.dispatchFetch(`${ID}/.well-known/jwks.json`)).json();
    assert.equal(jwks.keys[0].x, signingKey.x); assert.equal(jwks.keys[0].d, undefined);
  });

  await test('the bot shows and edits the account: account, phone, prefs', async () => {
    assert.deepEqual(await bot('account', { user: U(2) }), { status: 200, ok: true, linked: false });
    const acc = await bot('account', { user: U(111) });
    assert.equal(acc.linked, true); assert.equal(acc.name, 'Ada'); assert.equal(acc.plan, 'free'); assert.equal(acc.phone, false);
    assert.equal((await bot('phone', { user: U(111), action: 'set', phone: '12345' })).status, 400);
    assert.equal((await bot('phone', { user: U(111), action: 'set', phone: '+989121234567' })).ok, true);
    assert.equal((await bot('account', { user: U(111) })).phone, true);
    assert.equal((await bot('phone', { user: U(2), action: 'set', phone: '+989121234567' })).error, 'not_linked');
    const prefs = await bot('prefs', { user: U(111) });
    assert.equal(prefs.linked, true);
    assert.ok(prefs.items.some((i) => i.scope === 'security' && i.on === 0));
    assert.ok(prefs.items.some((i) => /^cafetx_[0-9a-f]{12}$/.test(i.scope) && i.name === 'beans.example'));
    assert.equal((await bot('prefs', { user: U(2) })).linked, false);
    const off = await bot('pref.set', { user: U(2), scope: 'shop_buyer', on: true });
    assert.equal(off.error, 'not_linked');
    assert.equal((await bot('pref.set', { user: U(2), scope: 'shop_buyer', on: false })).ok, true);
    assert.equal((await bot('pref.set', { user: U(111), scope: 'Bad Scope', on: true })).status, 400);
  });

  await test('café opt-in with Telegram linked: token, transactional messages, Mute button, promos stay off', async () => {
    const opt = await api('/api/cafe-optin', { ticket: state.ticket, origin: CAFE, prefs: { allow_transactional: true, allow_promos: false } });
    assert.equal(opt.status, 'ok');
    assert.match(opt.notify_token, /^cnt_/);
    assert.equal((await api('/api/cafe-optin', { ticket: state.ticket, origin: CAFE, prefs: { allow_transactional: true } })).http, 400, 'the ticket is spent');
    const before = sent().length;
    const msg = await api('/api/cafe-notify', { template: 'cafe.order_status', data: { order: '#42', status: 'ready', url: `${CAFE}/orders/42` }, dedupe_key: 'o42-ready' }, opt.notify_token);
    assert.equal(msg.ok, true);
    const out = sent().at(-1);
    assert.equal(sent().length, before + 1);
    assert.equal(out.chat_id, 111);
    assert.match(out.text, /#42/); assert.match(out.text, /beans\.example/);
    const buttons = out.reply_markup.inline_keyboard.flat();
    assert.ok(buttons.some((b) => b.url === `${CAFE}/orders/42`));
    const mute = buttons.find((b) => /^mute:cafetx_/.test(b.callback_data));
    assert.ok(mute && mute.callback_data.length <= 64);
    assert.equal(telegram.at(-1).token, 'bot' + BOT_TOKEN, 'id sends with the bot token');
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.order_status', data: { order: '#42', status: 'ready' }, dedupe_key: 'o42-ready' }, opt.notify_token)).queued, false, 'a repeat is ignored');
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.promotion', data: { title: 'Free cookie' } }, opt.notify_token)).skipped, 'not_opted_in');
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.order_status', data: { order: '1', status: 'exploded' } }, opt.notify_token)).http, 400);
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.order_status', data: { order: '1', status: 'ready' } }, 'cnt_nope-nope-nope-nope-nope')).http, 401);
    // The Mute button: the bot turns it into pref.set(scope, off).
    const scope = mute.callback_data.slice('mute:'.length);
    const set = await bot('pref.set', { user: U(111), scope, on: false });
    assert.equal(set.ok, true); assert.equal(set.on, 0); assert.equal(set.name, 'beans.example');
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.order_status', data: { order: '#43', status: 'ready' } }, opt.notify_token)).skipped, 'not_opted_in');
    assert.equal((await bot('pref.set', { user: U(111), scope, on: true })).on, 1);
    assert.equal((await api('/api/cafe-optout', {}, opt.notify_token)).ok, true);
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.order_status', data: { order: '#44', status: 'ready' } }, opt.notify_token)).http, 401);
  });

  await test('Google sign-in, then a café opt-in that needs Telegram: bot choices, implicit link, polling, promo cap', async () => {
    const j = jar();
    const c = cafeClient(CAFE2);
    const a = await authorize(j, { ...c, scope: 'profile email' });
    const start = await browse(j, '/auth/start', { method: 'POST', form: { req: a.req, provider: 'google' } });
    assert.equal(start.status, 303);
    const g = where(start);
    assert.equal(g.hostname, 'accounts.google.com');
    googleNonce = g.searchParams.get('nonce');
    const bad = await browse(new (class { absorb() {} header() { return ''; } })(), `/oauth/google/callback?code=x&state=${g.searchParams.get('state')}`);
    assert.match(where(bad).pathname + where(bad).search, /error=oauth_failed/, 'a callback from another browser is refused');
    const cb = await browse(j, `/oauth/google/callback?code=c&state=${g.searchParams.get('state')}`);
    assert.equal(cb.status, 303);
    const code = await finish(j, a);
    const token = await exchange(a, c.client, c.redirect, code);
    const v = await verifyIdToken(token.id_token, { keys, audience: CAFE2, issuer: ID, nonce: a.nonce });
    assert.equal(v.ok, true); assert.equal(v.claims.email, 'ada@gmail.com'); assert.equal(v.claims.telegram_linked, false);
    const opt = await api('/api/cafe-optin', { ticket: token.optin_ticket, origin: CAFE2, prefs: { allow_transactional: true, allow_promos: true } });
    assert.equal(opt.status, 'needs_telegram');
    const deep = /start=optin_([A-Za-z0-9_-]{6,52})$/.exec(opt.deep_link)?.[1];
    assert.ok(deep, opt.deep_link);
    const pollPath = new URL(opt.poll_url);
    assert.equal(pollPath.origin, ID);
    const poll = async () => { const r = await mf.dispatchFetch(opt.poll_url); return { headers: r.headers, ...(await r.json()) }; };
    const pending = await poll();
    assert.equal(pending.status, 'pending'); assert.equal(pending.headers.get('Access-Control-Allow-Origin'), CAFE2);
    const seen = await bot('start', { kind: 'optin', token: deep, user: U(999) });
    assert.deepEqual([seen.cafe, seen.tx, seen.promo], ['roast.example', 0, 0]);
    assert.equal((await bot('start', { kind: 'optin', token: 'zzzzzzzzzz', user: U(999) })).error, 'not_found');
    const done = await bot('optin', { token: deep, user: U(999), tx: true, promo: true });
    assert.deepEqual([done.ok, done.cafe, done.tx, done.promo], [true, 'roast.example', 1, 1]);
    assert.equal((await bot('optin', { token: deep, user: U(999), tx: true, promo: true })).error, 'consumed');
    const ok = await poll();
    assert.equal(ok.status, 'ok'); assert.match(ok.notify_token, /^cnt_/);
    assert.equal((await poll()).status, 'expired', 'the token is handed over once');
    assert.equal((await bot('account', { user: U(999) })).google, 'a***@gmail.com');
    for (const title of ['One', 'Two']) assert.equal((await api('/api/cafe-notify', { template: 'cafe.promotion', data: { title, discount: '10%' } }, ok.notify_token)).ok, true);
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.promotion', data: { title: 'Three' } }, ok.notify_token)).skipped, 'rate_limited', 'two offers a week at most');
    assert.ok(sent().at(-1).reply_markup.inline_keyboard.flat().some((b) => /^mute:cafepromo_/.test(b.callback_data)));
    assert.equal((await bot('mute_all', { user: U(999) })).n, 2);
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.order_status', data: { order: '7', status: 'ready' } }, ok.notify_token)).skipped, 'not_opted_in');
    state.google = { account: U(999) };
  });

  await test('a walk-in guest: order link, ord_ tracking, stop, and an explicit "also offers"', async () => {
    const link = await api('/api/cafe-order-link', { order_id: 'o-1', order_number: '#17', origin: CAFE, tracking_url: `${CAFE}/t/17` });
    const token = /start=(ord_[A-Za-z0-9_-]{6,52})$/.exec(link.deep_link)?.[1];
    assert.equal(token, link.token);
    assert.equal((await api('/api/cafe-order-link', { order_id: 'o', origin: 'http://127.0.0.1' })).http, 400);
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.order_status', data: { order: '#17', status: 'ready' } }, token)).skipped, 'not_linked');
    const seen = await bot('start', { kind: 'ord', token: token.slice(4), user: U(777) });
    assert.deepEqual([seen.cafe, seen.number], ['beans.example', '#17']);
    assert.equal((await bot('start', { kind: 'ord', token: token.slice(4), user: U(778) })).error, 'consumed');
    const prefs = await bot('prefs', { user: U(777) });
    assert.ok(prefs.items.some((i) => /^ord_[0-9a-f]{12}$/.test(i.scope) && i.on === 1));
    const m = await api('/api/cafe-notify', { template: 'cafe.order_status', data: { order: '#17', status: 'preparing', url: `${CAFE}/t/17` } }, token);
    assert.equal(m.ok, true);
    const kb = sent().at(-1).reply_markup.inline_keyboard.flat();
    assert.ok(kb.some((b) => b.url === `${CAFE}/t/17`));
    const scope = kb.find((b) => /^mute:ord_/.test(b.callback_data)).callback_data.slice(5);
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.promotion', data: { title: 'Sale' } }, token)).skipped, 'not_opted_in', 'a guest gets no offers unless they ask');
    assert.equal((await bot('pref.set', { user: U(777), scope, on: false })).ok, true);
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.order_status', data: { order: '#17', status: 'ready' } }, token)).skipped, 'muted');
    assert.equal((await bot('ord', { token: token.slice(4), user: U(777), action: 'offers' })).ok, true);
    assert.equal((await api('/api/cafe-notify', { template: 'cafe.promotion', data: { title: 'Sale' } }, token)).ok, true);
    assert.equal((await bot('ord', { token: token.slice(4), user: U(777), action: 'stop' })).ok, true);
    assert.equal((await bot('ord', { token: token.slice(4), user: U(555), action: 'stop' })).error, 'not_found');
  });

  await test('link Telegram to a Google account, then merge two accounts', async () => {
    const j = jar();
    const a = await authorize(j, { ...cafeClient(CAFE), state: 'st-9' });
    googleProfile = { sub: 'g-2', email: 'grace@gmail.com', email_verified: true, name: 'Grace Hopper' };
    const g = where(await browse(j, '/auth/start', { method: 'POST', form: { req: a.req, provider: 'google' } }));
    googleNonce = g.searchParams.get('nonce');
    assert.equal((await browse(j, `/oauth/google/callback?code=c&state=${g.searchParams.get('state')}`)).status, 303);
    assert.match(await (await browse(j, '/')).text(), /Grace Hopper/);
    // Link a new Telegram user.
    const start = await browse(j, '/link/start', { method: 'POST', form: { provider: 'telegram' } });
    const wait = where(start);
    const token = /start=link_([A-Za-z0-9_-]+)/.exec(await (await browse(j, wait.pathname + wait.search)).text())?.[1];
    const info = await bot('start', { kind: 'link', token, user: U(300) });
    assert.equal(info.account, 'Grace Hopper'); assert.deepEqual(info.identities, ['Google · g***@gmail.com']);
    assert.equal((await bot('approve', { kind: 'link', token, approve: true, user: U(300) })).account, 'Grace Hopper');
    assert.equal((await (await browse(j, `/auth/poll?id=${wait.searchParams.get('id')}`)).json()).status, 'approved');
    assert.equal((await bot('account', { user: U(300) })).name, 'Grace Hopper');
    // Telegram 111 already has its own account: linking it conflicts and offers a merge.
    const j2 = jar(); Object.assign(j2.cookies, j.cookies);
    const w2 = where(await browse(j2, '/link/start', { method: 'POST', form: { provider: 'telegram' } }));
    const t2 = /start=link_([A-Za-z0-9_-]+)/.exec(await (await browse(j2, w2.pathname + w2.search)).text())?.[1];
    // The account already has Telegram 300, so another identity of the same kind is a conflict the bot reports.
    assert.equal((await bot('approve', { kind: 'link', token: t2, approve: true, user: U(111) })).error, 'conflict');
    assert.equal((await bot('approve', { kind: 'link', token: t2, approve: false, user: U(111) })).ok, true);
    // Merge: a Google-only account links the Telegram user that already has its own account.
    const j3 = jar();
    const c3 = await authorize(j3, { ...cafeClient(CAFE), state: 'st-10' });
    await telegramLogin(j3, c3, U(888, { first_name: 'Linus' }), { share: false });
    assert.equal((await bot('account', { user: U(888) })).name, 'Linus');
    const j4 = jar();
    const c4 = await authorize(j4, { ...cafeClient(CAFE), state: 'st-12' });
    googleProfile = { sub: 'g-3', email: 'edsger@gmail.com', email_verified: true, name: 'Edsger Dijkstra' };
    const g4 = where(await browse(j4, '/auth/start', { method: 'POST', form: { req: c4.req, provider: 'google' } }));
    googleNonce = g4.searchParams.get('nonce');
    await browse(j4, `/oauth/google/callback?code=c&state=${g4.searchParams.get('state')}`);
    const w4 = where(await browse(j4, '/link/start', { method: 'POST', form: { provider: 'telegram' } }));
    const t4 = /start=link_([A-Za-z0-9_-]+)/.exec(await (await browse(j4, w4.pathname + w4.search)).text())?.[1];
    const approved = await bot('approve', { kind: 'link', token: t4, approve: true, user: U(888) });
    assert.deepEqual([approved.ok, approved.merge], [true, true]);
    const poll = await (await browse(j4, `/auth/poll?id=${w4.searchParams.get('id')}`)).json();
    assert.match(poll.redirect, /^\/link\?merge=lnk_/);
    const confirm = await (await browse(j4, poll.redirect)).text();
    assert.match(confirm, /name="merge"/);
    const merged = await browse(j4, '/link/merge', { method: 'POST', form: { merge: new URL(poll.redirect, ID).searchParams.get('merge') } });
    assert.equal(merged.status, 303);
    assert.equal((await bot('account', { user: U(888) })).name, 'Edsger Dijkstra', 'the account you were signed in to survives');
  });

  await test('the phone is shared with a café only when asked for and switched on', async () => {
    const c = cafeClient(CAFE2);
    for (const [share, expected] of [[true, '09121234567'], [false, undefined]]) {
      const j = jar();
      const a = await authorize(j, { ...c, scope: 'profile phone', state: `ph-${share}`, nonce: `nn-${share}` });
      await telegramLogin(j, a, U(111), { share });
      const token = await exchange(a, c.client, c.redirect, await finish(j, a));
      const v = await verifyIdToken(token.id_token, { keys, audience: CAFE2, issuer: ID, nonce: `nn-${share}` });
      assert.equal(v.claims.phone, expected);
    }
  });

  await test('sessions: list, sign out one device, sign out all', async () => {
    const j = jar();
    const a = await authorize(j, { ...cafeClient(CAFE2), state: 'st-11' });
    await telegramLogin(j, a, U(111), { share: false });
    const list = await bot('sessions', { user: U(111) });
    assert.equal(list.linked, true); assert.ok(list.sessions.length >= 2);
    assert.match(list.sessions[0].id, /^[0-9a-f]{16}$/);
    assert.ok(list.sessions[0].label);
    assert.equal((await bot('revoke', { user: U(111), session: 'abc' })).status, 404);
    assert.equal((await bot('revoke', { user: U(300), session: list.sessions[0].id })).status, 404, 'only your own sessions');
    assert.equal((await bot('revoke', { user: U(111), session: list.sessions[0].id })).ok, true);
    assert.equal((await bot('revoke', { user: U(111), session: list.sessions[0].id })).status, 404);
    const all = await bot('revoke_all', { user: U(111) });
    assert.equal(all.ok, true); assert.ok(all.n >= 1);
    assert.equal((await bot('sessions', { user: U(111) })).sessions.length, 0);
    assert.match(await (await browse(j, '/')).text(), /Sign in|sign in|chth-auth/i);
  });

  await test('first-party products: signed code exchange, switches, notify, security alerts', async () => {
    const j = jar();
    const redirect = 'https://chth.shop/api/auth/chth/callback';
    const a = await authorize(j, { client: 'shop', redirect, scope: 'profile email', state: 'sh-1' });
    googleProfile = { sub: 'g-9', email: 'katherine@gmail.com', email_verified: true, name: 'Katherine Johnson' };
    const g = where(await browse(j, '/auth/start', { method: 'POST', form: { req: a.req, provider: 'google' } }));
    googleNonce = g.searchParams.get('nonce');
    await browse(j, `/oauth/google/callback?code=c&state=${g.searchParams.get('state')}`);
    const code = await finish(j, a, redirect);
    const exchangeShop = (c, verifier, source = 'shop') => internal(source, '/internal/id/token', { client_id: 'shop', code: c, code_verifier: verifier, redirect_uri: redirect });
    assert.equal((await exchangeShop(code, a.pk.verifier, 'gym')).status, 403);
    const got = await exchangeShop(code, a.pk.verifier);
    assert.equal(got.status, 400, 'a code spent by a wrong caller stays spent');
    const b = await authorize(j, { client: 'shop', redirect, state: 'sh-2' });
    const instant = await browse(j, `/authorize?req=${b.req}`);
    assert.equal(instant.status, 302, 'a first-party client with a live session gets its code at once');
    const acc = await exchangeShop(where(instant).searchParams.get('code'), b.pk.verifier);
    assert.equal(acc.status, 200);
    assert.match(acc.account_id, /^usr_/); assert.equal(acc.email, 'katherine@gmail.com'); assert.deepEqual(acc.plan, { tier: 'free', active: false, expires_at: null, ver: 1 });
    assert.equal(acc.telegram.chat_id, undefined);
    const accountId = acc.account_id;
    // Switches
    const none = await internal('shop', '/internal/id/prefs', { account_id: accountId, prefs: { shop_buyer: true } });
    assert.equal(none.status === 409 && none.error, 'telegram_not_linked');
    assert.equal((await internal('shop', '/internal/id/notify', { account_id: accountId, template: 'shop.order_paid', data: { order: 'A1' } })).skipped, 'not_linked');
    // Link Telegram 400 through the web, then switch on.
    const w = where(await browse(j, '/link/start', { method: 'POST', form: { provider: 'telegram' } }));
    const tk = /start=link_([A-Za-z0-9_-]+)/.exec(await (await browse(j, w.pathname + w.search)).text())?.[1];
    assert.equal((await bot('approve', { kind: 'link', token: tk, approve: true, user: U(400) })).ok, true);
    const set = await internal('shop', '/internal/id/prefs', { account_id: accountId, prefs: { shop_buyer: true } });
    assert.deepEqual([set.ok, set.prefs.shop_buyer, set.telegram_linked], [true, true, true]);
    assert.equal((await internal('gym', '/internal/id/prefs', { account_id: accountId, prefs: { shop_buyer: true } })).status, 400, 'a product sets only its own switches');
    const before = sent().length;
    const n = await internal('shop', '/internal/id/notify', { account_id: accountId, template: 'shop.order_paid', data: { order: 'A1', total: '$40' }, dedupe_key: 'paid-A1', url: 'https://chth.shop/orders/A1' });
    assert.equal(n.ok, true);
    assert.equal(sent().length, before + 1);
    const msg = sent().at(-1);
    assert.equal(msg.chat_id, 400); assert.match(msg.text, /A1/);
    assert.ok(msg.reply_markup.inline_keyboard.flat().some((b) => b.callback_data === 'mute:shop_buyer'));
    assert.ok(msg.reply_markup.inline_keyboard.flat().some((b) => b.url === 'https://chth.shop/orders/A1'));
    const evil = await internal('shop', '/internal/id/notify', { account_id: accountId, template: 'shop.order_status', data: { order: 'A1', status: 'shipped', url: 'https://evil.example/x' }, dedupe_key: 's1' });
    assert.equal(evil.ok, true);
    assert.ok(!sent().at(-1).reply_markup.inline_keyboard.flat().some((b) => b.url?.includes('evil')), 'button links stay on the product');
    assert.equal((await internal('gym', '/internal/id/notify', { account_id: accountId, template: 'shop.order_paid', data: { order: 'x' } })).status, 400);
    assert.equal((await internal('shop', '/internal/id/notify', { account_id: accountId, template: 'gym.workout_reminder', data: {} })).status, 400);
    assert.equal((await internal('shop', '/internal/id/notify', { account_id: accountId, template: 'shop.seller_sale', data: { item: 'Mug' } })).skipped, 'not_opted_in');
    // bot-side: the product shows up in the list, and Mute turns it off
    const items = (await bot('prefs', { user: U(400) })).items;
    assert.deepEqual(items.filter((i) => ['shop_buyer', 'shop_seller'].includes(i.scope)).map((i) => [i.scope, i.on]), [['shop_buyer', 1], ['shop_seller', 0]]);
    assert.equal((await bot('pref.set', { user: U(400), scope: 'shop_buyer', on: false })).on, 0);
    assert.equal((await internal('shop', '/internal/id/notify', { account_id: accountId, template: 'shop.order_paid', data: { order: 'A3' } })).skipped, 'not_opted_in');
    // Unreachable users are skipped until they write to the bot again.
    assert.equal((await bot('pref.set', { user: U(400), scope: 'shop_buyer', on: true })).ok, true);
    assert.equal((await bot('reach', { user: { id: 400 }, blocked: true })).ok, true);
    assert.equal((await internal('shop', '/internal/id/notify', { account_id: accountId, template: 'shop.order_paid', data: { order: 'A4' } })).skipped, 'unreachable');
    assert.equal((await bot('account', { user: U(400) })).linked, true);
    assert.equal((await internal('shop', '/internal/id/notify', { account_id: accountId, template: 'shop.order_paid', data: { order: 'A5' } })).ok, true);
    // Security alert: only when switched on, only for a device not seen before.
    assert.equal((await bot('pref.set', { user: U(400), scope: 'security', on: true })).ok, true);
    const before2 = sent().length;
    const j2 = jar();
    const c = await authorize(j2, { client: 'shop', redirect, state: 'sh-3' });
    const g2 = where(await browse(j2, '/auth/start', { method: 'POST', form: { req: c.req, provider: 'google' }, headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Safari/605.1', 'CF-IPCountry': 'DE' } }));
    googleNonce = g2.searchParams.get('nonce');
    await browse(j2, `/oauth/google/callback?code=c&state=${g2.searchParams.get('state')}`, { headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Safari/605.1' } });
    const alert = sent().slice(before2).find((m) => m.reply_markup.inline_keyboard.flat().some((b) => /^rv:/.test(b.callback_data)));
    assert.ok(alert, 'a new device is reported to a person who asked');
    const rv = alert.reply_markup.inline_keyboard.flat().find((b) => /^rv:/.test(b.callback_data)).callback_data.slice(3);
    assert.equal((await bot('revoke', { user: U(400), session: rv })).ok, true);
    // Mini App initData
    const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 4242, first_name: 'Mini', language_code: 'fa' }), query_id: 'q' });
    const check = [...params.entries()].sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
    const hmac = async (key, text) => new Uint8Array(await webcrypto.subtle.sign('HMAC', await webcrypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), new TextEncoder().encode(text)));
    const hash = Buffer.from(await hmac(await hmac(new TextEncoder().encode('WebAppData'), BOT_TOKEN), check)).toString('hex');
    params.set('hash', hash);
    const web = await internal('gym', '/internal/id/telegram-webapp', { init_data: params.toString() });
    assert.equal(web.status, 200); assert.equal(web.name, 'Mini'); assert.equal(web.locale, 'fa');
    params.set('user', JSON.stringify({ id: 1, first_name: 'Forged' }));
    assert.equal((await internal('gym', '/internal/id/telegram-webapp', { init_data: params.toString() })).status, 401);
  });

  await test('pages: security headers, languages, flags, and cross-site posts are refused', async () => {
    const res = await mf.dispatchFetch(`${ID}/?lang=fa`, { redirect: 'manual' });
    assert.equal(res.status, 303);
    assert.match(res.headers.get('Set-Cookie'), /chth_lang=fa/);
    const page = await mf.dispatchFetch(`${ID}/`, { headers: { Cookie: 'chth_lang=fa' } });
    const csp = page.headers.get('Content-Security-Policy');
    assert.match(csp, /frame-ancestors 'none'/); assert.match(csp, /script-src 'nonce-/);
    assert.equal(page.headers.get('Cache-Control'), 'no-store');
    assert.match(await page.text(), /dir="rtl"/);
    assert.match(await (await mf.dispatchFetch(`${ID}/assets/brand.css`)).text(), /--chth-/);
    assert.equal((await mf.dispatchFetch(`${ID}/chth-flags/en.svg`)).status, 200);
    const cross = await mf.dispatchFetch(`${ID}/auth/start`, { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'provider=google' });
    assert.equal(cross.status, 403);
    const nullOrigin = { Origin: 'null', 'Content-Type': 'application/x-www-form-urlencoded' };
    assert.equal((await mf.dispatchFetch(`${ID}/auth/start`, { method: 'POST', headers: { ...nullOrigin, 'Sec-Fetch-Site': 'cross-site' }, body: 'provider=google' })).status, 403);
    assert.equal((await mf.dispatchFetch(`${ID}/auth/start`, { method: 'POST', headers: nullOrigin, body: 'provider=google' })).status, 403);
    assert.equal((await mf.dispatchFetch(`${ID}/auth/start`, { method: 'POST', redirect: 'manual', headers: { ...nullOrigin, 'Sec-Fetch-Site': 'same-origin' }, body: 'provider=google' })).status, 303);
    const q = new URLSearchParams({ client_id: 'cafe_origin:https://beans.example', redirect_uri: 'https://evil.example/api/auth/chth/callback', response_type: 'code' });
    assert.equal((await mf.dispatchFetch(`${ID}/authorize?${q}`)).status, 400, 'an unregistered redirect never redirects');
  });

} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
await mf.dispose();
console.log(`${passed} id tests passed`);
