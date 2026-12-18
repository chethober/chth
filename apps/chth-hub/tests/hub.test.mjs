import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { Miniflare, Log, LogLevel, convertV4MiniflareOptions } from 'miniflare';
import { signedHeaders, verifySigned, pseudonym, verifyCommand } from '@chth/ui/hub';

// The hub against a fake Telegram and fake sites: signed ingest, replay protection, the admin
// bot's screens, shop order buttons, stats pulls and the daily digest.

const SECRETS = { chthgamesbot: 'g'.repeat(32), shop: 's'.repeat(32), gym: 'y'.repeat(32), cafe: 'c'.repeat(32), ideas: 'i'.repeat(32), chththcbot: 'h'.repeat(32) };
const ADMIN = 111;
const telegram = [];
let shopOrders = { 'ord-1': { id: 'ord-1', status: 'PENDING', total: 40, currency: 'USD', items: 2 } };
let gymUp = true;
let gymBanner = null;
const gymCalls = [];
const bannerCalls = [];
// A fake café control plane: its signed /internal API.
// Fake GitHub: each repository's releases, newest first. `githubLimited` makes the API refuse, so
// the Atom feed is read instead.
const github = { 'chethober/chth.cafe': [], 'chethober/bots': [] };
let githubLimited = false;
// Fake GitHub issues API for the idea buttons: every call is recorded.
const issueCalls = [];
const cafeCalls = [];
let cafes = [{ id: 'cafe-1', name: 'Corner Beans', worker: 'cafe-corner-beans', status: 'live', version: '1.0.0', url: 'https://cb.workers.dev', customDomain: null, lastError: null, ownerId: 'acc1', reachable: true, notice: 'global' }];
async function cafeApi(url, method, body) {
  cafeCalls.push({ method, path: url.pathname, body });
  const p = url.pathname;
  if (p === '/internal/stats') return { cafes: cafes.length, live: cafes.length, latest: '1.1.0' };
  if (p === '/internal/cafes') return { latest: '1.1.0', notice: null, accounts: [{ id: 'acc1', name: 'Corner Beans Ltd', method: 'token', connectedAt: '2026-10-01T00:00:00Z', cafes }] };
  let m = /^\/internal\/cafes\/([\w-]+)(?:\/(\w+))?$/.exec(p);
  if (m) {
    const cafe = cafes.find((c) => c.id === m[1]);
    if (!cafe) return [404, { ok: false, error: 'café not found' }];
    if (!m[2]) return { latest: '1.1.0', cafe: { ...cafe, ownerName: 'Corner Beans Ltd', customNotice: null }, history: [] };
    if (m[2] === 'rename') { cafe.name = body.name; return { ok: true }; }
    if (m[2] === 'deploy') { cafe.version = '1.1.0'; return { ok: true, version: '1.1.0' }; }
    if (m[2] === 'delete') return body.confirm === cafe.worker ? (cafes = cafes.filter((c) => c !== cafe), { ok: true }) : [400, { ok: false, error: 'The Worker name does not match. Nothing was deleted.' }];
    if (m[2] === 'notice') { cafe.notice = body.mode; return { ok: true }; }
  }
  if ((m = /^\/internal\/accounts\/(\w+)\/remove$/.exec(p))) { cafes = []; return { ok: true }; }
  if (p === '/internal/notice') return { ok: true };
  return [404, { ok: false, error: 'not found' }];
}

async function outbound(request) {
  const url = new URL(request.url);
  if (url.hostname === 'api.telegram.org') {
    const method = url.pathname.split('/').pop();
    const body = await request.json();
    telegram.push({ method, body });
    return Response.json({ ok: true, result: method === 'sendMessage' ? { message_id: telegram.length } : true });
  }
  if (url.hostname === 'api.github.com' && !url.pathname.endsWith('/releases')) {
    issueCalls.push({ method: request.method, path: url.pathname, auth: request.headers.get('Authorization'), body: request.method === 'GET' ? null : await request.json().catch(() => null) });
    if (url.pathname.endsWith('/labels') && url.pathname.split('/').length === 5) return Response.json({ message: 'already_exists' }, { status: 422 });
    if (url.pathname.endsWith('/dispatches')) return new Response(null, { status: 204 });
    return Response.json({ ok: true });
  }
  if (url.hostname === 'api.github.com') {
    if (githubLimited) return Response.json({ message: 'API rate limit exceeded' }, { status: 403 });
    const list = github[url.pathname.replace(/^\/repos\/|\/releases$/g, '')] ?? [];
    const etag = `"${list.map((r) => r.tag_name).join(',')}"`;
    if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304 });
    return Response.json(list, { headers: { ETag: etag } });
  }
  if (url.hostname === 'github.com' && url.pathname.endsWith('/releases.atom')) {
    const list = github[url.pathname.slice(1).replace(/\/releases\.atom$/, '')] ?? [];
    const x = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return new Response(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">${list.map((r) =>
      `<entry><id>tag:github.com,2008:Repository/1/${r.tag_name}</id><link rel="alternate" type="text/html" href="${r.html_url}"/><title>${r.tag_name}</title><content type="html">${x(`<ul><li>${x(r.body.replace(/^- /, ''))}</li></ul>`)}</content></entry>`).join('')}</feed>`,
    { headers: { 'Content-Type': 'application/atom+xml' } });
  }
  const site = { 'shop.test': 'shop', 'gym.test': 'gym', 'cafe.test': 'cafe' }[url.hostname];
  if (site) {
    const ok = await verifySigned(request.clone(), (s) => (s === 'hub' ? SECRETS[site] : null));
    if (!ok) return Response.json({ ok: false, error: 'bad signature' }, { status: 401 });
    if (site === 'gym' && !gymUp) return new Response('down', { status: 503 });
    if (url.pathname === '/internal/announcement') {
      const body = JSON.parse(ok.body);
      bannerCalls.push({ site, ...body });
      if (site !== 'gym') return Response.json({ ok: true });
      gymCalls.push(body);
      gymBanner = body.text ? { text: body.text, url: body.url || null } : null;
      return Response.json({ ok: true, announcement: gymBanner });
    }
    if (site === 'cafe') {
      const out = await cafeApi(url, request.method, ok.body ? JSON.parse(ok.body) : undefined);
      return Array.isArray(out) ? Response.json(out[1], { status: out[0] }) : Response.json(out);
    }
    if (url.pathname === '/internal/stats') {
      return Response.json(site === 'shop'
        ? { users: 10, products: 4, orders: { PENDING: 1 }, openOrders: Object.values(shopOrders).filter((o) => o.status !== 'DELIVERED') }
        : { users: 50, workouts7d: 120, topPrograms: [{ name: 'PPL', count: 9 }], marketing: {
          signupsByDay: [{ date: '2026-10-30', n: 1 }, { date: '2026-10-31', n: 4 }],
          activation: { signedUp30d: 20, trained30d: 12 }, retention: { cohort: 10, returned: 4 }, dormant: 7, remindersOn: 3,
          announcement: gymBanner } });
    }
    if (url.pathname === '/internal/orders/status') {
      const { id, status } = JSON.parse(ok.body);
      if (!shopOrders[id]) return Response.json({ ok: false, error: 'not found' }, { status: 404 });
      shopOrders[id] = { ...shopOrders[id], status };
      return Response.json({ ok: true, order: shopOrders[id] });
    }
  }
  return new Response('unexpected ' + request.url, { status: 500 });
}

const bundle = await build({ entryPoints: ['worker/src/index.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral', target: 'es2022' });
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  script: bundle.outputFiles[0].text,
  compatibilityDate: '2025-01-01',
  d1Databases: ['DB'],
  bindings: {
    TELEGRAM_BOT_TOKEN: 'bot-token',
    TELEGRAM_WEBHOOK_SECRET: 'hook-secret',
    SETUP_TOKEN: 'setup-token',
    ADMIN_IDS: String(ADMIN),
    // The gym entry here is stale on purpose: SOURCE_SECRET_GYM overrides it, so every gym call
    // below only passes if the override wins.
    SOURCE_SECRETS: JSON.stringify({ ...SECRETS, gym: 'stale'.repeat(8), chththcbot: undefined }),
    SOURCE_SECRET_CHTHTHCBOT: SECRETS.chththcbot,
    SOURCE_SECRET_GYM: SECRETS.gym,
    SITES: JSON.stringify({ shop: { url: 'https://shop.test' }, gym: { url: 'https://gym.test' }, cafe: { url: 'https://cafe.test' } }),
    RELEASE_CHANNEL: '@chth_updates',
    RELEASE_REPOS: JSON.stringify({ 'chethober/chth.cafe': 'cafe', 'chethober/chth': 'app', 'chethober/bots': 'bots' }),
    DIGEST_HOUR: '9',
    UTC_OFFSET_MINUTES: '0',
    GITHUB_TOKEN: 'gh-token',
  },
  outboundService: outbound,
  log: new Log(LogLevel.ERROR),
}));

const db = await mf.getD1Database('DB');
for (const stmt of readFileSync('schema.sql', 'utf8').replace(/--.*$/gm, '').split(';').map((s) => s.trim()).filter(Boolean)) await db.prepare(stmt).run();

const HUB = 'https://hub.test';
const ingest = async (source, events, { secret = SECRETS[source], headers } = {}) => {
  const url = `${HUB}/ingest`;
  const body = JSON.stringify({ events });
  const h = headers ?? await signedHeaders({ source, secret, url, body });
  const res = await mf.dispatchFetch(url, { method: 'POST', headers: h, body });
  return { status: res.status, body: await res.json(), headers: h, raw: body };
};
// The bot answers in the background (waitUntil), so after a webhook call settle() waits for
// its first Telegram call and then for Telegram to go quiet, instead of a fixed delay that a
// slow CI runner can overrun.
let expectAfter = null;
const hook = (update, secret = 'hook-secret') => {
  if (secret === 'hook-secret') expectAfter = telegram.length;
  return mf.dispatchFetch(`${HUB}/telegram/webhook`, {
    method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': secret, 'Content-Type': 'application/json' }, body: JSON.stringify(update),
  });
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (check) => {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const found = check();
    if (found) return found;
    if (Date.now() > deadline) throw new Error('timed out waiting');
    await sleep(20);
  }
};
const settle = async () => {
  const deadline = Date.now() + 10_000;
  if (expectAfter !== null) while (telegram.length <= expectAfter && Date.now() < deadline) await sleep(20);
  expectAfter = null;
  // Then quiet for 800 ms: follow-up calls (a screen edit after a D1 query, a reply after a site
  // call) land too, even on a slow CI runner.
  let seen = telegram.length;
  for (let quiet = 0; quiet < 800 && Date.now() < deadline; quiet = telegram.length === seen ? quiet + 20 : 0) {
    seen = telegram.length;
    await sleep(20);
  }
};
const lastSent = (method = 'sendMessage') => telegram.filter((t) => t.method === method).at(-1)?.body;

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log(`  ✓ ${name}`); };

try {
  await test('ingest accepts signed events once and refuses forgeries and replays', async () => {
    const uid = await pseudonym(SECRETS.chthgamesbot, 42);
    const first = await ingest('chthgamesbot', [{ type: 'start', uid, data: { src: 'gym' } }, { type: 'tip', uid, data: { stars: 50 } }]);
    assert.equal(first.status, 200);
    assert.equal(first.body.accepted, 2);
    const replay = await mf.dispatchFetch(`${HUB}/ingest`, { method: 'POST', headers: first.headers, body: first.raw });
    assert.equal(replay.status, 409);
    assert.equal((await ingest('chthgamesbot', [{ type: 'start' }], { secret: SECRETS.shop })).status, 401, 'another source\'s secret');
    assert.equal((await ingest('unknown', [{ type: 'start' }], { secret: 'u'.repeat(32) })).status, 401);
    assert.equal((await ingest('gym', [{ type: 'Bad Type!' }])).status, 400);
    assert.equal((await ingest('gym', [])).status, 400);
    const users = await db.prepare('SELECT COUNT(*) AS n FROM users').first();
    assert.equal(users.n, 1);
  });

  await test('non-admins are told the bot is private, and the webhook needs its secret', async () => {
    assert.equal((await hook({ message: { chat: { id: 5, type: 'private' }, from: { id: 5 }, text: '/start' } }, 'wrong')).status, 403);
    await hook({ message: { chat: { id: 5, type: 'private' }, from: { id: 5 }, text: '/today' } });
    await settle();
    assert.match(lastSent().text, /private bot[\s\S]*<code>5<\/code>/);
  });

  await test('admins get the menu and screens with live numbers', async () => {
    await hook({ message: { chat: { id: ADMIN, type: 'private' }, from: { id: ADMIN }, text: '/start' } });
    await settle();
    const menu = lastSent();
    assert.match(menu.text, /CHTH hub/);
    const buttons = menu.reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
    for (const s of ['m|today', 'm|week', 'm|month', 'm|site:app', 'm|site:ad', 'm|bots', 'm|errors', 'm|reports', 'm|bn']) assert.ok(buttons.includes(s), s);

    await hook({ message: { chat: { id: ADMIN, type: 'private' }, from: { id: ADMIN }, text: '/today' } });
    await settle();
    const today = lastSent().text;
    assert.match(today, /New users: <b>1<\/b>/);
    assert.match(today, /Tips: <b>50<\/b> Stars/);
    assert.match(today, /Games: 1 new · 1 active/);

    await hook({ callback_query: { id: 'q1', from: { id: ADMIN }, data: 'm|bots', message: { chat: { id: ADMIN }, message_id: 9 } } });
    await settle();
    const bots = lastSent('editMessageText');
    assert.equal(bots.message_id, 9);
    assert.match(bots.text, /Games: <b>1<\/b> · \+1 · 1/);
    assert.match(bots.text, /Music sync: <i>not reporting yet<\/i>/);

    await hook({ callback_query: { id: 'q2', from: { id: ADMIN }, data: 'm|funnel', message: { chat: { id: ADMIN }, message_id: 9 } } });
    await settle();
    assert.match(lastSent('editMessageText').text, /gym → 🎰 Games: <b>1<\/b>/);
  });

  await test('a new shop order alerts admins; its buttons update the shop and every copy', async () => {
    await ingest('shop', [{ type: 'order.created', data: { id: 'ord-1', total: 40, currency: 'USD', items: 2, status: 'PENDING' } }]);
    await settle();
    const alert = lastSent();
    assert.match(alert.text, /Order<\/b> <code>ord-1<\/code>[\s\S]*40\.00 USD/);
    const data = alert.reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
    assert.deepEqual(data, ['o|shop|ord-1|CONFIRMED', 'o|shop|ord-1|SHIPPED', 'oc|shop|ord-1']);
    const alertId = telegram.filter((t) => t.method === 'sendMessage').length;

    await hook({ callback_query: { id: 'q3', from: { id: ADMIN, first_name: 'Owner' }, data: 'o|shop|ord-1|SHIPPED', message: { chat: { id: ADMIN }, message_id: alertId } } });
    await settle();
    assert.equal(shopOrders['ord-1'].status, 'SHIPPED');
    const edited = lastSent('editMessageText');
    assert.equal(edited.message_id, alertId);
    assert.match(edited.text, /Status: <b>SHIPPED<\/b>[\s\S]*by Owner/);
    assert.deepEqual(edited.reply_markup.inline_keyboard.flat().map((b) => b.callback_data), ['o|shop|ord-1|DELIVERED', 'oc|shop|ord-1']);

    await hook({ callback_query: { id: 'q4', from: { id: ADMIN }, data: 'oc|shop|ord-1', message: { chat: { id: ADMIN }, message_id: alertId } } });
    await settle();
    assert.equal(shopOrders['ord-1'].status, 'SHIPPED', 'cancel needs a second tap');
    assert.equal(lastSent('editMessageReplyMarkup').reply_markup.inline_keyboard[0][0].callback_data, 'o|shop|ord-1|CANCELLED');

    await hook({ callback_query: { id: 'q5', from: { id: 999 }, data: 'o|shop|ord-1|CANCELLED', message: { chat: { id: 999 }, message_id: 1 } } });
    await settle();
    assert.equal(shopOrders['ord-1'].status, 'SHIPPED', 'non-admins can\'t press order buttons');
  });

  await test('the cron pulls site stats, shows them, and alerts once when a site keeps failing', async () => {
    const at = Date.UTC(2026, 9, 31, 8, 0); // before the digest hour
    const cron = (now) => mf.getWorker().then((w) => w.scheduled({ scheduledTime: new Date(now), cron: '*/15 * * * *' }));
    await cron(at);
    await settle();
    const snaps = await db.prepare('SELECT source FROM snapshots ORDER BY source').all();
    assert.deepEqual(snaps.results.map((r) => r.source), ['cafe', 'gym', 'shop']);

    await hook({ callback_query: { id: 'q6', from: { id: ADMIN }, data: 'm|site:gym', message: { chat: { id: ADMIN }, message_id: 9 } } });
    await settle();
    const gym = lastSent('editMessageText').text;
    assert.match(gym, /Users: <b>50<\/b>/);
    assert.match(gym, /PPL \(9\)/);
    assert.doesNotMatch(gym, /signupsByDay|marketing/);
    assert.ok(lastSent('editMessageText').reply_markup.inline_keyboard.flat().some((b) => b.callback_data === 'mk|v|gym'));

    await hook({ callback_query: { id: 'q7', from: { id: ADMIN }, data: 'm|site:shop', message: { chat: { id: ADMIN }, message_id: 9 } } });
    await settle();
    const shopKb = lastSent('editMessageText').reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
    assert.ok(shopKb.includes('os|shop|ord-1'));

    gymUp = false;
    const before = telegram.filter((t) => t.method === 'sendMessage').length;
    for (let i = 0; i < 4; i++) await cron(at + i * 60_000);
    await settle();
    const downAlerts = telegram.slice().filter((t) => t.method === 'sendMessage').slice(before).filter((t) => /gym<\/b> hasn't answered/.test(t.body.text));
    assert.equal(downAlerts.length, 1);
    // The gym screen says why the pull failed.
    await hook({ callback_query: { id: 'q8', from: { id: ADMIN }, data: 'm|site:gym', message: { chat: { id: ADMIN }, message_id: 9 } } });
    await settle();
    assert.match(lastSent('editMessageText').text, /Last pull failed[\s\S]*HTTP 503[\s\S]*server error/);
    gymUp = true;
    await cron(at + 10 * 60_000);
    await settle();
    assert.match(lastSent().text, /gym<\/b> answers again/);
    await hook({ callback_query: { id: 'q9', from: { id: ADMIN }, data: 'm|site:gym', message: { chat: { id: ADMIN }, message_id: 9 } } });
    await settle();
    assert.doesNotMatch(lastSent('editMessageText').text, /Last pull failed/);
  });

  await test('gym marketing: growth numbers, campaign links with visits and sign-ups, and the site banner', async () => {
    const tap = async (data, id = 'qm') => { await hook({ callback_query: { id, from: { id: ADMIN }, data, message: { chat: { id: ADMIN }, message_id: 60 } } }); await settle(); return lastSent('editMessageText'); };
    const say = async (text) => { await hook({ message: { chat: { id: ADMIN, type: 'private' }, from: { id: ADMIN }, text } }); await settle(); return lastSent(); };
    const uid = await pseudonym(SECRETS.gym, 7);
    await ingest('gym', [{ type: 'visit', data: { ref: 'insta_nov' } }, { type: 'visit', data: { ref: 'insta_nov' } }, { type: 'signup', uid, data: { ref: 'insta_nov' } }]);
    const screen = await tap('mk|v|gym');
    assert.match(screen.text, /Sign-ups, 2 days: <b>5<\/b>/);
    assert.match(screen.text, /<b>12<\/b> of 20[\s\S]*60%/);
    assert.match(screen.text, /<b>4<\/b> of 10/);
    assert.match(screen.text, /insta_nov<\/code>: 2 → <b>1<\/b> \(50%\)/);
    assert.match(screen.text, /Site banner<\/b>: <i>none/);
    // A campaign link: bad names are refused, good ones get tagged links.
    await tap('mk|ref|gym');
    assert.equal(lastSent().reply_markup.force_reply, true);
    assert.match((await say('bad name!')).text, /letters, digits/);
    await tap('mk|ref|gym');
    assert.match((await say('tiktok_1')).text, /https:\/\/gym\.test\/\?ref=tiktok_1/);
    // The banner: set with a link, then cleared.
    await tap('mk|bn|gym');
    assert.match((await say('New program | https://gym.test/programs')).text, /Banner saved[\s\S]*/);
    assert.deepEqual(gymCalls.at(-1), { text: 'New program', url: 'https://gym.test/programs' });
    assert.match(lastSent().text, /“New program”/);
    assert.ok(lastSent().reply_markup.inline_keyboard.flat().some((b) => b.callback_data === 'mk|bc|gym'));
    await tap('mk|bc|gym');
    assert.deepEqual(gymCalls.at(-1), { text: '', url: '' });
    // /marketing opens the gym's screen.
    assert.match((await say('/marketing')).text, /gym marketing/);
  });

  await test('banners: set on every site at once, cleared on one, from 📢 Banners', async () => {
    const tap = async (data, id = 'qb') => { await hook({ callback_query: { id, from: { id: ADMIN }, data, message: { chat: { id: ADMIN }, message_id: 61 } } }); await settle(); return lastSent('editMessageText'); };
    const say = async (text) => { await hook({ message: { chat: { id: ADMIN, type: 'private' }, from: { id: ADMIN }, text } }); await settle(); return lastSent(); };
    const screen = await say('/banner');
    assert.match(screen.text, /Banners[\s\S]*<b>gym<\/b>: <i>none/);
    assert.ok(screen.reply_markup.inline_keyboard.flat().some((b) => b.callback_data === 'bn|set|all'));
    bannerCalls.length = 0;
    await tap('bn|set|all');
    assert.equal(lastSent().reply_markup.force_reply, true);
    const done = await say('Spring sale on every CHTH site | https://chth.wtf');
    assert.deepEqual(bannerCalls.map((c) => c.site).sort(), ['cafe', 'gym', 'shop']);
    assert.ok(bannerCalls.every((c) => c.text === 'Spring sale on every CHTH site' && c.url === 'https://chth.wtf'));
    assert.match(done.text, /<b>shop<\/b>: “Spring sale on every CHTH site” → https:\/\/chth\.wtf/);
    const cleared = await tap('bn|clear|shop');
    assert.deepEqual(bannerCalls.at(-1), { site: 'shop', text: '', url: '' });
    assert.match(cleared.text, /<b>shop<\/b>: <i>none/);
    assert.match(cleared.text, /<b>gym<\/b>: “Spring sale/);
  });

  await test('error spikes alert once an hour per source', async () => {
    const before = telegram.length;
    const errs = Array.from({ length: 12 }, (_, i) => ({ type: 'error', data: { where: 'handlers/message', message: `boom ${i}` } }));
    await ingest('chthgamesbot', errs);
    await settle();
    await ingest('chthgamesbot', [{ type: 'error', data: { where: 'x', message: 'again' } }]);
    await settle();
    const spikes = telegram.slice(before).filter((t) => /errors in the last hour/.test(t.body.text ?? ''));
    assert.equal(spikes.length, 1);
  });

  await test('alerts can be switched off', async () => {
    await hook({ callback_query: { id: 'q8', from: { id: ADMIN }, data: 'a|orders', message: { chat: { id: ADMIN }, message_id: 9 } } });
    await settle();
    assert.match(JSON.stringify(lastSent('editMessageText').reply_markup), /⚪️ 🛍 New shop orders/);
    const before = telegram.length;
    await ingest('shop', [{ type: 'order.created', data: { id: 'ord-2', total: 5, currency: 'USD' } }]);
    await settle();
    assert.equal(telegram.slice(before).filter((t) => t.method === 'sendMessage').length, 0);
  });

  await test('the daily digest goes out once, after the digest hour', async () => {
    const worker = await mf.getWorker();
    const run = (now) => worker.scheduled({ scheduledTime: new Date(now), cron: '*/15 * * * *' });
    const count = () => telegram.filter((t) => /Yesterday/.test(t.body.text ?? '')).length;
    await run(Date.UTC(2026, 10, 1, 9, 5));
    await settle();
    await run(Date.UTC(2026, 10, 1, 9, 20));
    await settle();
    assert.equal(count(), 1);
    assert.match(telegram.find((t) => /Yesterday/.test(t.body.text ?? '')).body.text, /2026-10-31/);
  });

  await test('the café platform admin works from the bot: list, update, rename, notice, delete, accounts', async () => {
    const tap = async (data, id = 'qc') => { await hook({ callback_query: { id, from: { id: ADMIN }, data, message: { chat: { id: ADMIN }, message_id: 50 } } }); await settle(); return lastSent('editMessageText'); };
    const say = async (text) => { await hook({ message: { chat: { id: ADMIN, type: 'private' }, from: { id: ADMIN }, text } }); await settle(); return lastSent(); };
    const cafeScreen = await tap('m|site:cafe');
    const data = cafeScreen.reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
    for (const d of ['ca|list|0', 'ca|accs|0', 'ca|gn']) assert.ok(data.includes(d), d);
    const list = await tap('ca|list|0');
    assert.match(list.text, /Corner Beans<\/b> · 1\.0\.0 ⬆️/);
    const detail = await tap('ca|c|cafe-1');
    assert.match(detail.text, /→ latest <code>1\.1\.0<\/code>/);
    assert.ok(detail.reply_markup.inline_keyboard.flat().some((b) => b.callback_data === 'ca|up|cafe-1'));
    assert.match((await tap('ca|up|cafe-1')).text, /Deployed <code>1\.1\.0<\/code>/);
    // Rename: a reply prompt, then the typed name.
    await tap('ca|rn|cafe-1');
    assert.equal(lastSent().reply_markup.force_reply, true);
    assert.match((await say('Corner Beans HQ')).text, /Corner Beans HQ[\s\S]*Renamed/);
    assert.deepEqual(cafeCalls.find((c) => c.path.endsWith('/rename')).body, { name: 'Corner Beans HQ' });
    // A command cancels a prompt.
    await tap('ca|rn|cafe-1');
    assert.match((await say('/menu')).text, /CHTH hub/);
    assert.equal(cafeCalls.filter((c) => c.path.endsWith('/rename')).length, 1);
    // Notice: platform line, none, or its own (text | link).
    await tap('ca|nt|cafe-1');
    await tap('ca|nm|cafe-1|none');
    assert.deepEqual(cafeCalls.filter((c) => c.path.endsWith('/notice')).at(-1).body, { mode: 'none' });
    await tap('ca|nc|cafe-1');
    await say('Live music Friday | https://example.com');
    assert.deepEqual(cafeCalls.filter((c) => c.path.endsWith('/notice')).at(-1).body, { mode: 'custom', text: 'Live music Friday', url: 'https://example.com' });
    await tap('ca|gns');
    await say('New: online ordering');
    assert.deepEqual(cafeCalls.find((c) => c.path === '/internal/notice').body, { text: 'New: online ordering', url: '' });
    // Delete needs the Worker name typed out.
    await tap('ca|del|cafe-1');
    assert.match(lastSent().text, /cafe-corner-beans/);
    assert.match((await say('wrong')).text, /does not match/);
    assert.equal(cafes.length, 1);
    await tap('ca|del|cafe-1');
    assert.match((await say('cafe-corner-beans')).text, /Deleted from Cloudflare/);
    assert.equal(cafes.length, 0);
    // Removing an account asks first.
    const confirm = await tap('ca|ar?|acc1');
    assert.equal(confirm.reply_markup.inline_keyboard[0][0].callback_data, 'ca|ar|acc1');
    await tap('ca|ar|acc1');
    assert.ok(cafeCalls.some((c) => c.path === '/internal/accounts/acc1/remove'));
  });

  await test('new GitHub releases are posted to the channel once; a new product starts at its latest', async () => {
    const worker = await mf.getWorker();
    const run = () => worker.scheduled({ scheduledTime: new Date(Date.UTC(2026, 10, 14, 8, 0)), cron: '*/15 * * * *' });
    const posts = () => telegram.filter((t) => t.method === 'sendMessage' && t.body.chat_id === '@chth_updates');
    const rel = (repo, tag, body) => ({ tag_name: tag, html_url: `https://github.com/${repo}/releases/tag/${tag}`, body, draft: false });
    const start = posts().length;
    assert.equal(start, 0);
    // The café has history: only v1.0.1 is posted. Tags that are not vX.Y.Z are never posted.
    github['chethober/chth.cafe'] = [rel('chethober/chth.cafe', 'v1.0.1', '- Real flags <in> the switcher (#16)\n- Faster menu'),
      rel('chethober/chth.cafe', 'v1.0.0', '- First'), rel('chethober/chth.cafe', 'cafe-v1.0.0-20261112.dc23d62', 'old')];
    await run();
    await waitFor(() => posts().length === 1);
    assert.match(posts()[0].body.text, /^☕ <b><a href="https:\/\/chth\.cafe">CHTH Café<\/a><\/b> · <code>v1\.0\.1<\/code>\n\n• Real flags &lt;in&gt; the switcher\n• Faster menu\n\n<a href="https:\/\/github\.com\/chethober\/chth\.cafe\/releases\/tag\/v1\.0\.1">Details<\/a>$/);
    // Nothing new: nothing posted. Then one new café release and two bots' first releases.
    await run();
    await settle();
    assert.equal(posts().length, 1);
    github['chethober/chth.cafe'].unshift(rel('chethober/chth.cafe', 'v1.0.2', '- Stock alerts'));
    github['chethober/bots'] = [rel('chethober/bots', 'chthvpnbot-v1.0.1', '- Usage widget'), rel('chethober/bots', 'chthgamesbot-v1.0.0', '- Top players'), rel('chethober/bots', 'chthvpnbot-v1.0.0', '- First')];
    await run();
    await waitFor(() => posts().length === 4);
    await settle();
    const texts = posts().slice(1).map((p) => p.body.text.split('\n')[0]);
    assert.match(texts[0], /CHTH Café<\/a><\/b> · <code>v1\.0\.2<\/code>/);
    assert.deepEqual(texts.slice(1).map((t) => /t\.me\/(\w+)">.*<code>(.+)<\/code>/.exec(t).slice(1).join(' ')), ['chthgamesbot v1.0.0', 'chthvpnbot v1.0.1']);
    // Both app-v0.0.1 and ad-v0.0.1 in chethober/chth are caught and posted.
    github['chethober/chth'] = [rel('chethober/chth', 'ad-v0.0.1', '- B2B Ad Network'), rel('chethober/chth', 'app-v0.0.1', '- 2-step onboarding')];
    await run();
    await waitFor(() => posts().length === 6);
    const chthPosts = posts().slice(4).map((p) => p.body.text.split('\n')[0]);
    assert.match(chthPosts[0], /CHTH Business OS<\/a><\/b> · <code>v0\.0\.1<\/code>/);
    assert.match(chthPosts[1], /CHTH B2B Ads<\/a><\/b> · <code>v0\.0\.1<\/code>/);
    // With the API rate limited the Atom feed is read, and a bot the hub knows gets every new release.
    githubLimited = true;
    github['chethober/bots'].unshift(rel('chethober/bots', 'chthvpnbot-v1.0.2', '- Members & servers'));
    await run();
    await waitFor(() => posts().length === 7);
    await settle();
    githubLimited = false;
    assert.equal(posts().length, 7);
    assert.match(posts()[6].body.text, /<code>v1\.0\.2<\/code>\n\n• Members &amp; servers\n/);
  });

  await test('setup registers the webhook with its secret and the admin command menu', async () => {
    assert.equal((await mf.dispatchFetch(`${HUB}/setup`, { method: 'POST' })).status, 403);
    const res = await mf.dispatchFetch(`${HUB}/setup`, { method: 'POST', headers: { Authorization: 'Bearer setup-token' } });
    assert.deepEqual(await res.json(), { webhook: true, admins: 1 });
    const hookCall = telegram.find((t) => t.method === 'setWebhook').body;
    assert.equal(hookCall.url, `${HUB}/telegram/webhook`);
    assert.equal(hookCall.secret_token, 'hook-secret');
    assert.ok(telegram.some((t) => t.method === 'setMyCommands' && t.body.scope?.chat_id === ADMIN));
  });

  await test('a ping reaches a bot as a signed private message, and only with the setup token', async () => {
    const ping = (bot, headers = { Authorization: 'Bearer setup-token' }) =>
      mf.dispatchFetch(`${HUB}/bots/ping`, { method: 'POST', headers, body: JSON.stringify({ bot }) });
    assert.equal((await ping('chthgamesbot', {})).status, 403);
    assert.equal((await (await ping('nosuchbot')).json()).ok, false);
    const sent = await (await ping('chthgamesbot')).json();
    assert.equal(sent.ok, true);
    const call = telegram.filter((t) => t.method === 'sendMessage').at(-1).body;
    assert.equal(call.chat_id, '@chthgamesbot');
    const command = await verifyCommand(SECRETS.chthgamesbot, call.text);
    assert.equal(command.cmd, 'ping');
    assert.equal(command.id, sent.id);
  });

  await test('bot admin: a command runs, its result reaches the chat, and only { id, cmd, ok } is stored', async () => {
    const tap = (data, id = 900) => hook({ callback_query: { id: 'q', from: { id: ADMIN }, data, message: { message_id: id, chat: { id: ADMIN } } } });
    const toBot = () => telegram.filter((t) => t.method === 'sendMessage' && t.body.chat_id === '@chthgamesbot');
    const before = toBot().length;
    await tap('bt|c|chthgamesbot|stats');
    await waitFor(() => toBot().length > before);
    const call = toBot().at(-1);
    const command = await verifyCommand(SECRETS.chthgamesbot, call.body.text);
    assert.equal(command.cmd, 'stats');
    const secretName = 'Sensitive Player';
    const sign = async (source, data) => {
      const body = JSON.stringify({ events: [{ type: 'admin.result', data }] });
      const url = `${HUB}/ingest`;
      return mf.dispatchFetch(url, { method: 'POST', body, headers: await signedHeaders({ source, secret: SECRETS[source], url, body }) });
    };
    // Another product can't answer for this bot.
    assert.equal((await sign('gym', { id: command.id, cmd: 'stats', ok: true, result: { text: 'forged' } })).status, 200);
    assert.equal((await sign('chthgamesbot', { id: command.id, cmd: 'stats', ok: true, result: { text: `<b>${secretName}</b>`, html: true } })).status, 200);
    const shown = await waitFor(() => telegram.find((t) => t.method === 'editMessageText' && t.body.text.includes(secretName)));
    assert.equal(shown.body.message_id, 900);
    assert.ok(!telegram.some((t) => String(t.body.text).includes('forged')));
    const stored = await (await mf.getD1Database('DB')).prepare("SELECT data FROM events WHERE type = 'admin.result'").all();
    assert.ok(stored.results.length >= 1);
    assert.ok(stored.results.every((r) => !r.data.includes(secretName) && !r.data.includes('result')));
  });

  await test('bot admin: a risky action asks for input, then confirms before it is sent', async () => {
    const tap = (data, id = 901) => hook({ callback_query: { id: 'q', from: { id: ADMIN }, data, message: { message_id: id, chat: { id: ADMIN } } } });
    const toBot = () => telegram.filter((t) => t.method === 'sendMessage' && t.body.chat_id === '@chthgamesbot').length;
    const before = toBot();
    await tap('bt|c|chthgamesbot|grant');
    await waitFor(() => telegram.find((t) => t.method === 'editMessageText' && t.body.message_id === 901));
    await hook({ message: { message_id: 5, from: { id: ADMIN }, chat: { id: ADMIN, type: 'private' }, text: '42 500' } });
    const ask = await waitFor(() => telegram.filter((t) => t.method === 'sendMessage' && t.body.reply_markup?.inline_keyboard?.[0]?.[0]?.text === '✅ Yes').at(-1));
    assert.equal(toBot(), before);
    await tap(ask.body.reply_markup.inline_keyboard[0][0].callback_data);
    await waitFor(() => toBot() === before + 1);
    const sent = telegram.filter((t) => t.method === 'sendMessage' && t.body.chat_id === '@chthgamesbot').at(-1);
    const command = await verifyCommand(SECRETS.chthgamesbot, sent.body.text);
    assert.equal(command.cmd, 'grant');
    assert.equal(command.args.input, '42 500');
    assert.equal(command.args.admin, ADMIN);
    // The same confirmation can't be tapped twice.
    await tap(ask.body.reply_markup.inline_keyboard[0][0].callback_data);
    await waitFor(() => telegram.find((t) => String(t.body.text).includes('expired')));
    assert.equal(toBot(), before + 1);
  });

  await test('ideas: each new task reaches the bot once with four buttons; taps change the issue and start the sync', async () => {
    const idea = { repo: 'chth.gym', number: 12, title: 'Leaderboard <b>', notes: 'top 10', url: 'https://github.com/chethober/chth.gym/issues/12' };
    assert.equal((await ingest('ideas', [{ type: 'idea.new', data: idea }])).status, 200);
    await settle();
    const msg = lastSent();
    assert.match(msg.text, /💡 <b>chth\.gym<\/b> · <a href="https:\/\/github\.com\/chethober\/chth\.gym\/issues\/12">#12<\/a>\nLeaderboard &lt;b&gt;\n\n<i>top 10<\/i>/);
    assert.deepEqual(msg.reply_markup.inline_keyboard.map((r) => r.map((b) => b.text)), [['📝 Plan', '🔨 Build'], ['✅ Done', '🗑 Delete']]);
    const msgId = telegram.filter((t) => t.method === 'sendMessage').length;
    // Sent again by the sync, or by another source: no second message.
    const sends = telegram.filter((t) => t.method === 'sendMessage').length;
    await ingest('ideas', [{ type: 'idea.new', data: idea }]);
    await ingest('shop', [{ type: 'idea.new', data: { ...idea, number: 13 } }]);
    await sleep(300);
    assert.equal(telegram.filter((t) => t.method === 'sendMessage').length, sends);
    // Only which issue it is rests in the hub, not the text.
    const stored = await db.prepare("SELECT data FROM events WHERE type = 'idea.new' AND source = 'ideas' LIMIT 1").first();
    assert.deepEqual(JSON.parse(stored.data), { repo: 'chth.gym', number: 12 });

    const tap = async (data, id = 'qi') => {
      issueCalls.length = 0;
      await hook({ callback_query: { id, from: { id: ADMIN }, data, message: { chat: { id: ADMIN }, message_id: msgId } } });
      await settle();
    };
    await tap('id|plan|chth.gym|12');
    assert.deepEqual(issueCalls.map((c) => `${c.method} ${c.path}`), [
      'POST /repos/chethober/chth.gym/labels', 'POST /repos/chethober/chth.gym/issues/12/labels',
      'POST /repos/chethober/chth.hub/actions/workflows/ideas.yml/dispatches']);
    assert.deepEqual(issueCalls[1].body, { labels: ['claude:plan'] });
    assert.equal(issueCalls[0].auth, 'Bearer gh-token');
    assert.deepEqual(issueCalls[2].body, { ref: 'main' });
    let edited = lastSent('editMessageText');
    assert.equal(edited.message_id, msgId);
    assert.match(edited.text, /In the build queue: <b>plan<\/b>/);
    assert.deepEqual(edited.reply_markup.inline_keyboard.map((r) => r.map((b) => b.text)), [['🔨 Build'], ['✅ Done', '🗑 Delete']]);

    await tap('id|build|chth.gym|12');
    assert.deepEqual(issueCalls[1].body, { labels: ['claude:build'] });
    edited = lastSent('editMessageText');
    assert.match(edited.text, /build queue: <b>build<\/b>/);
    assert.deepEqual(edited.reply_markup.inline_keyboard.map((r) => r.map((b) => b.text)), [['✅ Done', '🗑 Delete']]);

    // Delete asks first; "keep" puts the buttons back without touching GitHub.
    await tap('id|del?|chth.gym|12');
    assert.equal(issueCalls.length, 0);
    assert.deepEqual(lastSent('editMessageReplyMarkup').reply_markup.inline_keyboard.flat().map((b) => b.callback_data), ['id|del|chth.gym|12', 'id|keep|chth.gym|12']);
    await tap('id|keep|chth.gym|12');
    assert.equal(issueCalls.length, 0);
    await tap('id|del|chth.gym|12');
    assert.deepEqual(issueCalls.map((c) => `${c.method} ${c.path}`), [
      'POST /repos/chethober/chth.gym/labels', 'POST /repos/chethober/chth.gym/issues/12/labels',
      'PATCH /repos/chethober/chth.gym/issues/12', 'POST /repos/chethober/chth.hub/actions/workflows/ideas.yml/dispatches']);
    assert.deepEqual(issueCalls[1].body, { labels: ['idea:deleted'] });
    assert.deepEqual(issueCalls[2].body, { state: 'closed', state_reason: 'not_planned' });
    edited = lastSent('editMessageText');
    assert.match(edited.text, /Deleted/);
    assert.deepEqual(edited.reply_markup.inline_keyboard, []);

    // Done on another idea closes it as completed.
    await ingest('ideas', [{ type: 'idea.new', data: { ...idea, number: 14 } }]);
    await settle();
    await tap('id|done|chth.gym|14');
    assert.deepEqual(issueCalls[0], { method: 'PATCH', path: '/repos/chethober/chth.gym/issues/14', auth: 'Bearer gh-token', body: { state: 'closed', state_reason: 'completed' } });

    // Non-admins and malformed buttons change nothing.
    issueCalls.length = 0;
    await hook({ callback_query: { id: 'qx', from: { id: 999 }, data: 'id|done|chth.gym|12', message: { chat: { id: 999 }, message_id: 1 } } });
    await tap('id|done|../evil|1');
    await tap('id|done|chth.gym|0');
    assert.equal(issueCalls.length, 0);
  });

  await test('bot admin: the CHTH ID bot is listed, and its commands are signed with its own secret', async () => {
    const tap = (data) => hook({ callback_query: { id: 'q', from: { id: ADMIN }, data, message: { message_id: 901, chat: { id: ADMIN } } } });
    const toBot = () => telegram.filter((t) => t.method === 'sendMessage' && t.body.chat_id === '@chththcbot');
    const before = toBot().length;
    await tap('bt|c|chththcbot|idping');
    await waitFor(() => toBot().length > before);
    const ping = await verifyCommand(SECRETS.chththcbot, toBot().at(-1).body.text);
    assert.equal(ping.cmd, 'idping');
    assert.equal(await verifyCommand(SECRETS.gym, toBot().at(-1).body.text).catch(() => null), null, 'another source\'s secret does not verify it');
    await tap('bt|c|chththcbot|notifytest');
    await waitFor(() => toBot().length > before + 1);
    const test = await verifyCommand(SECRETS.chththcbot, toBot().at(-1).body.text);
    assert.equal(test.cmd, 'notifytest');
    assert.equal(Number(test.args?.admin), ADMIN, 'the hub tells the bot which admin asked');
    await settle();
  });

  await test('/bots/ping refuses anything that changes data', async () => {
    const res = await mf.dispatchFetch(`${HUB}/bots/ping`, { method: 'POST', headers: { Authorization: 'Bearer setup-token' }, body: JSON.stringify({ bot: 'chthgamesbot', cmd: 'grant' }) });
    assert.equal(res.status, 400);
  });
} finally {
  await mf.dispose();
}
console.log(`hub: ${passed} passed`);
