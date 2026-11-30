// Sign-in through CHTH ID: the authorize redirect and its PKCE cookie, the callback that redeems
// the code with a signed call and opens a gym session, account matching, the reminder switch,
// and which reminders are due. CHTH ID itself is a stub on the service binding.
const fs = require('node:fs');
const ts = require('typescript');
const assert = require('node:assert/strict');
require.extensions['.ts'] = (mod, filename) => {
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText, filename);
};
const app = require('../src/index.ts').default;
const { reminderSlot, sendDueReminders } = require('../src/reminders.ts');
const { verifierFor } = require('../src/auth/chth.ts');
const { isPlaceholderEmail, publicUser } = require('../src/lib/identity.ts');

const SECRET = 's'.repeat(32);
const users = [];
const profiles = new Map();
const kv = new Map();
const KV_SESSIONS = {
  get: async (k) => kv.get(k) ?? null,
  put: async (k, v) => { kv.set(k, v); },
  delete: async (k) => { kv.delete(k); },
};
const DB = {
  prepare(sql) {
    let args = [];
    const stmt = {
      bind(...a) { args = a; return stmt; },
      async first() {
        if (/WHERE chth_user_id IN/.test(sql)) {
          const ids = args.slice(0, -1);
          const hits = users.filter((u) => ids.includes(u.chth_user_id));
          return hits.find((u) => u.chth_user_id === args.at(-1)) ?? hits[0] ?? null;
        }
        if (/lower\(email\) = \? AND chth_user_id IS NULL/.test(sql)) return users.find((u) => u.email.toLowerCase() === args[0] && !u.chth_user_id) ?? null;
        if (/SELECT 1 AS n FROM users/.test(sql)) return users.find((u) => u.email.toLowerCase() === args[0]) ? { n: 1 } : null;
        if (/FROM users WHERE id = \?/.test(sql)) return users.find((u) => u.id === args[0]) ?? null;
        return null;
      },
      async all() { return { results: [] }; },
      async run() {
        if (/^\s*INSERT INTO users/.test(sql)) {
          const [id, chth_user_id, email, name, avatar_url] = args;
          users.push({ id, chth_user_id, email, name, avatar_url });
        } else if (/^\s*UPDATE users SET chth_user_id/.test(sql)) {
          const [chth_user_id, name, avatar_url, , id] = args;
          Object.assign(users.find((u) => u.id === id), { chth_user_id, name, avatar_url });
        }
        return { success: true };
      },
    };
    return stmt;
  },
};

const idCalls = [];
let account = { account_id: 'usr_01A', name: 'Sara', picture: null, email: 'sara@example.com', email_verified: true, locale: 'fa', providers: ['google'], telegram: { linked: false, handle: null }, plan: { tier: 'free', active: false, expires_at: null, ver: 1 }, aliases: [] };
let prefs = { telegram_linked: false, prefs: { gym_reminders: false } };
const ID = {
  fetch: async (url, init) => {
    const u = new URL(String(url));
    const body = init?.body ? JSON.parse(init.body) : {};
    const headers = new Headers(init?.headers);
    idCalls.push({ path: u.pathname, body, source: headers.get('x-chth-source'), signed: !!headers.get('x-chth-signature') });
    if (u.pathname === '/internal/id/token') return Response.json(body.code === 'good' ? account : { error: 'invalid_grant' }, { status: body.code === 'good' ? 200 : 400 });
    if (u.pathname === '/internal/id/prefs') {
      if (body.prefs?.gym_reminders && !prefs.telegram_linked) return Response.json({ error: 'telegram_not_linked' }, { status: 409 });
      if (body.prefs) prefs = { ...prefs, prefs: { ...prefs.prefs, ...body.prefs } };
      return Response.json({ ok: true, ...prefs });
    }
    if (u.pathname === '/internal/id/notify') return Response.json({ ok: true, queued: true });
    return Response.json({}, { status: 404 });
  },
};
const env = { DB, KV_SESSIONS, ID, SOURCE_SECRET_GYM: SECRET };
const ctx = { waitUntil: () => {}, passThroughOnException: () => {} };
const get = (path, init, e = env) => app.request('https://chth.space' + path, { redirect: 'manual', ...init }, e, ctx);
const cookieOf = (res, name) => (res.headers.getSetCookie?.() ?? [res.headers.get('set-cookie')]).find((c) => c?.startsWith(name + '='));

(async () => {
  // 1. /api/auth/login sends the browser to CHTH ID with a PKCE challenge and keeps the verifier in a cookie.
  const login = await get('/api/auth/login');
  assert.equal(login.status, 302);
  const to = new URL(login.headers.get('location'));
  assert.equal(to.origin + to.pathname, 'https://id.chth.wtf/authorize');
  assert.equal(to.searchParams.get('client_id'), 'gym');
  assert.equal(to.searchParams.get('redirect_uri'), 'https://chth.space/api/auth/chth/callback');
  assert.equal(to.searchParams.get('code_challenge_method'), 'S256');
  const state = to.searchParams.get('state');
  const loginCookie = cookieOf(login, 'chth_login');
  assert.match(loginCookie, /Path=\/api\/auth\/chth\/callback; HttpOnly; SameSite=Lax; Max-Age=600; Secure/);
  const pair = loginCookie.split(';')[0];
  assert.ok(pair.startsWith(`chth_login=${state}.`));
  assert.equal((await get('/api/auth/login?prompt=login')).headers.get('location').includes('prompt=login'), true);
  assert.equal((await get('/api/auth/google')).headers.get('location'), '/api/auth/login');

  // 2. Without SOURCE_SECRET_GYM the sign-in fails with a message instead of a broken redirect.
  const unset = await get('/api/auth/login', {}, { ...env, SOURCE_SECRET_GYM: undefined });
  assert.match(unset.headers.get('location'), /^\/\?auth_error=/);

  // 3. The callback: refuses a missing cookie, a wrong state or a bad code; then signs in.
  assert.match((await get(`/api/auth/chth/callback?code=good&state=${state}`)).headers.get('location'), /^\/\?auth_error=/);
  assert.match((await get('/api/auth/chth/callback?code=good&state=other', { headers: { cookie: pair } })).headers.get('location'), /^\/\?auth_error=/);
  assert.match((await get(`/api/auth/chth/callback?code=bad&state=${state}`, { headers: { cookie: pair } })).headers.get('location'), /^\/\?auth_error=/);
  assert.match((await get('/api/auth/chth/callback?error=access_denied', { headers: { cookie: pair } })).headers.get('location'), /^\/\?auth_error=/);
  assert.equal(users.length, 0);

  const ok = await get(`/api/auth/chth/callback?code=good&state=${state}`, { headers: { cookie: pair } });
  assert.equal(ok.headers.get('location'), '/?auth=success');
  const redeem = idCalls.find((c) => c.path === '/internal/id/token' && c.body.code === 'good');
  assert.equal(redeem.source, 'gym');
  assert.ok(redeem.signed);
  assert.equal(redeem.body.client_id, 'gym');
  assert.equal(users.length, 1);
  assert.equal(users[0].chth_user_id, 'usr_01A');
  assert.match(cookieOf(ok, 'jesm_session'), /HttpOnly/);
  assert.match(cookieOf(ok, 'chth_login'), /Max-Age=0/);
  const session = cookieOf(ok, 'jesm_session').split(';')[0];
  const me = await (await get('/api/auth/me', { headers: { cookie: session } })).json();
  assert.equal(me.authenticated, true);
  assert.equal(me.user.name, 'Sara');
  assert.equal('chth_user_id' in me.user, false);

  // 4. The same account signs in to the same person; a Telegram-only account gets a hidden placeholder email.
  const again = await get(`/api/auth/chth/callback?code=good&state=${state}`, { headers: { cookie: pair } });
  assert.equal(again.headers.get('location'), '/?auth=success');
  assert.equal(users.length, 1);
  account = { ...account, account_id: 'usr_01B', name: 'Reza', email: undefined, email_verified: false, providers: ['telegram'], telegram: { linked: true, handle: '@reza' } };
  await get(`/api/auth/chth/callback?code=good&state=${state}`, { headers: { cookie: pair } });
  assert.equal(users.length, 2);
  assert.ok(isPlaceholderEmail(users[1].email));
  assert.deepEqual(publicUser(users[1]).email, '');

  // An older gym user with the same verified Google email is claimed once, not duplicated.
  users.push({ id: 'old', chth_user_id: null, email: 'old@example.com', name: 'Old', avatar_url: null });
  account = { ...account, account_id: 'usr_01C', name: 'Old Name', email: 'Old@Example.com', email_verified: true };
  await get(`/api/auth/chth/callback?code=good&state=${state}`, { headers: { cookie: pair } });
  assert.equal(users.length, 3);
  assert.equal(users[2].chth_user_id, 'usr_01C');

  // An unverified email never claims an existing user.
  account = { ...account, account_id: 'usr_01D', email: 'old@example.com', email_verified: false };
  await get(`/api/auth/chth/callback?code=good&state=${state}`, { headers: { cookie: pair } });
  assert.equal(users.length, 4);

  // 5. Notification consent: the switch is read from CHTH ID, never turned on by signing in.
  assert.ok(!idCalls.some((c) => c.path === '/internal/id/prefs' || c.path === '/internal/id/notify'));
  assert.equal((await get('/api/profile/notifications')).status, 401);
  const auth = { headers: { cookie: session, 'content-type': 'application/json' } };
  const card = await (await get('/api/profile/notifications', auth)).json();
  assert.equal(card.available, true);
  assert.equal(card.linked, false);
  assert.match(card.html, /chth-auth/);
  assert.ok(!card.html.includes('data-auth-notify'));
  const refused = await get('/api/profile/notifications', { method: 'PUT', ...auth, body: JSON.stringify({ enabled: true }) });
  assert.equal(refused.status, 409);
  assert.equal((await get('/api/profile/notifications', { method: 'PUT', ...auth, body: JSON.stringify({ time: '25:99' }) })).status, 400);
  prefs = { telegram_linked: true, prefs: { gym_reminders: false } };
  const linkedCard = await (await get('/api/profile/notifications', auth)).json();
  assert.equal(linkedCard.linked, true);
  assert.equal(linkedCard.enabled, false);
  assert.match(linkedCard.html, /data-auth-notify/);
  assert.ok(!/ checked/.test(linkedCard.html));
  const enabled = await (await get('/api/profile/notifications', { method: 'PUT', ...auth, body: JSON.stringify({ enabled: true }) })).json();
  assert.equal(enabled.enabled, true);
  assert.match(enabled.html, / checked/);
  assert.equal(verifierFor('chth_login=abc.def', 'abc'), 'def');
  assert.equal(verifierFor('chth_login=abc.def', 'zzz'), null);

  // 6. Reminder slots are Tehran quarter hours (UTC+3:30, no daylight saving).
  assert.deepEqual(reminderSlot(Date.parse('2026-11-30T16:37:00Z')), { date: '2026-11-30', time: '20:00', dayStartUtc: '2026-11-29T20:30:00.000Z' });
  assert.equal(reminderSlot(Date.parse('2026-11-30T21:00:00Z')).date, '2026-12-01');
  assert.equal(reminderSlot(Date.parse('2026-11-30T21:00:00Z')).time, '00:30');
  const sent = await sendDueReminders({ ...env, DB: { prepare: () => ({ bind() { return this; }, all: async () => ({ results: [{ account_id: 'usr_01A' }] }) }) } }, Date.parse('2026-11-30T16:37:00Z'));
  assert.deepEqual(sent, { due: 1, sent: 1 });
  const notify = idCalls.find((c) => c.path === '/internal/id/notify');
  assert.equal(notify.body.template, 'gym.workout_reminder');
  assert.equal(notify.body.dedupe_key ?? notify.body.dedupeKey, 'reminder:2026-11-30');
  assert.deepEqual(await sendDueReminders({ ...env, SOURCE_SECRET_GYM: undefined }), { due: 0, sent: 0 });

  console.log('chth login tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
