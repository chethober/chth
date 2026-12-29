import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createMemoryD1 } from '../../tenant-node/tests/d1-shim.ts';
import worker from '../src/index.ts';
import { resolveClient } from '../src/clients.ts';
import { normalizeScopes } from '../src/clients.ts';
import { columnOfScope } from '../src/scopes.ts';
import { createSession, currentSession, endSession } from '../src/sessions.ts';
import { securityHeaders } from '../src/pages.ts';
import { pkcePair, verifyIdToken } from '@chth/ui/auth-protocol';
import { signedHeaders } from '@chth/ui/hub';

const SCHEMA = new URL('../schema.sql', import.meta.url).pathname;
const BOT_SECRET = 'b'.repeat(32);

const pair = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const jwk = await webcrypto.subtle.exportKey('jwk', pair.privateKey);
const signingKey = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, d: jwk.d, kid: 'test-sso' };
const retired = { kty: 'OKP', crv: 'Ed25519', x: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', kid: 'retired-1' };

function envFor(extra = {}) {
  const db = createMemoryD1(SCHEMA);
  return {
    db,
    env: {
      DB: db,
      ASSETS: { fetch: async () => new Response('flag', { headers: { 'Content-Type': 'image/svg+xml' } }) },
      ID_ORIGIN: 'https://id.chth.me',
      GOOGLE_CLIENT_ID: 'google-client',
      GOOGLE_CLIENT_SECRET: 'google-secret',
      CHTHTHCBOT_TOKEN: '123456:test-bot-token',
      ID_SIGNING_KEY: JSON.stringify(signingKey),
      ID_PREVIOUS_PUBLIC_KEYS: JSON.stringify([retired]),
      SOURCE_SECRET_CHTHTHCBOT: BOT_SECRET,
      ...extra,
    },
  };
}

const hit = (env, url, init) => worker.fetch(new Request(url, init), env);

test('legacy hosts and /id on chth.app serve the same identity routes', async () => {
  const { env } = envFor();
  for (const url of ['https://id.chth.me/health', 'https://id.chth.wtf/health', 'https://chth.app/id/health', 'https://id.chth.me/id/health']) {
    const res = await hit(env, url);
    assert.equal(res.status, 200, url);
    assert.deepEqual(await res.json(), { ok: true });
  }

  const page = await hit(env, 'https://chth.app/id/authorize', { headers: { 'Accept-Language': 'fa' } });
  assert.equal(page.status, 400);
  const html = await page.text();
  assert.match(html, /lang="fa"/);
  assert.match(html, /dir="rtl"/);
  assert.match(html, /action="\/id\/auth\/start"/);
  assert.match(html, /chth-lang-toggle/);
  assert.match(html, /lang=en/);
  assert.match(html, /href="\/id\/assets\/brand.css"/);
  assert.match(html, /class="chth-nav__lead" href="\/id"/);
  assert.match(html, /<svg /);
  assert.doesNotMatch(html, /href="https:\/\/id\.chth\.wtf"/);

  const legacy = await hit(env, 'https://id.chth.wtf/authorize', { headers: { 'Accept-Language': 'en' } });
  const legacyHtml = await legacy.text();
  assert.match(legacyHtml, /action="\/auth\/start"/);
  assert.doesNotMatch(legacyHtml, /action="\/id\/auth\/start"/);
  assert.match(legacyHtml, /href="\/assets\/brand.css"/);
  assert.match(legacyHtml, /class="chth-nav__lead" href="\/"/);

  const logout = await hit(env, 'https://chth.app/id/auth/logout', { method: 'POST', headers: { Origin: 'https://chth.app' } });
  assert.equal(logout.status, 303);
  assert.equal(logout.headers.get('Location'), '/id');
  const evil = await hit(env, 'https://chth.app/id/auth/logout', { method: 'POST', headers: { Origin: 'https://evil.example' } });
  assert.equal(evil.status, 403);
});

test('JWKS publishes the active key and retired keys on both mounts', async () => {
  const { db, env } = envFor();
  db.raw.prepare(
    "INSERT INTO signing_keys (kid, purpose, status, public_jwk_json, created_at) VALUES ('db-1', 'sso', 'retired', ?, 1)",
  ).run(JSON.stringify({ kty: 'OKP', crv: 'Ed25519', x: 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB', kid: 'db-1' }));

  for (const url of ['https://id.chth.me/.well-known/jwks.json', 'https://chth.app/id/.well-known/jwks.json']) {
    const res = await hit(env, url);
    assert.equal(res.status, 200, url);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    const body = await res.json();
    const kids = body.keys.map((k) => k.kid);
    assert.deepEqual(kids.sort(), ['db-1', 'retired-1', 'test-sso']);
    assert.ok(body.keys.every((k) => k.alg === 'EdDSA' && k.use === 'sig' && !k.d));
  }
});

test('PKCE code exchange issues an id_token whose issuer follows the host', async () => {
  const { db, env } = envFor();
  const now = Math.floor(Date.now() / 1000);
  db.raw.prepare("INSERT INTO accounts (id, display_name, locale, created_at) VALUES ('usr_cafe', 'Neda', 'fa', ?)").run(now);
  const redirect = 'https://beans.chth.app/api/auth/chth/callback';
  const clientId = 'cafe_origin:https://beans.chth.app';

  let n = 0;
  function codeFor(pair) {
    const id = `cod_pkce${++n}pad`;
    db.raw.prepare(
      `INSERT INTO login_requests (id, kind, client_id, redirect_uri, scopes_json, code_challenge, account_id, status, meta_json, created_at, expires_at)
       VALUES (?, 'oauth_code', ?, ?, '["profile","email"]', ?, 'usr_cafe', 'pending', '{"nonce":"n-1","share_phone":false}', ?, ?)`,
    ).run(id, clientId, redirect, pair.challenge, now, now + 120);
    return id;
  }

  const good = await pkcePair();
  const goodId = codeFor(good);
  const platform = await hit(env, 'https://chth.app/id/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'authorization_code', client_id: clientId, code: goodId, code_verifier: good.verifier, redirect_uri: redirect }),
  });
  assert.equal(platform.status, 200);
  const issued = await platform.json();
  const keys = (await (await hit(env, 'https://chth.app/id/.well-known/jwks.json')).json()).keys;
  const verified = await verifyIdToken(issued.id_token, { keys, issuer: 'https://chth.app/id', audience: 'https://beans.chth.app', nonce: 'n-1' });
  assert.equal(verified.ok, true);
  assert.equal(verified.claims.sub, 'usr_cafe');
  assert.equal(verified.claims.email, undefined);

  const again = await hit(env, 'https://chth.app/id/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'authorization_code', client_id: clientId, code: goodId, code_verifier: good.verifier, redirect_uri: redirect }),
  });
  assert.equal(again.status, 400);

  const legacyPair = await pkcePair();
  const legacyId = codeFor(legacyPair);
  const legacy = await hit(env, 'https://id.chth.me/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'authorization_code', client_id: clientId, code: legacyId, code_verifier: legacyPair.verifier, redirect_uri: redirect }),
  });
  assert.equal(legacy.status, 200);
  const legacyToken = await legacy.json();
  const legacyCheck = await verifyIdToken(legacyToken.id_token, { keys, issuer: 'https://id.chth.me', audience: 'https://beans.chth.app', nonce: 'n-1' });
  assert.equal(legacyCheck.ok, true);
});

test('a browser session is host-only and ends when the cookie is revoked', async () => {
  const { db, env } = envFor();
  const now = Math.floor(Date.now() / 1000);
  db.raw.prepare("INSERT INTO accounts (id, display_name, locale, created_at) VALUES ('usr_ada', 'Ada', 'en', ?)").run(now);
  const live = await createSession(env, new Request('https://id.chth.me/', { headers: { 'User-Agent': 'Safari', 'CF-IPCountry': 'IR' } }), 'usr_ada');
  assert.match(live.cookie, /^__Host-chth_sso=/);
  assert.match(live.cookie, /Path=\//);
  assert.match(live.cookie, /Secure/);
  assert.doesNotMatch(live.cookie, /Domain=/);
  const liveValue = live.cookie.split(';')[0].split('=').slice(1).join('=');
  const seen = await currentSession(env, new Request('https://id.chth.me/', { headers: { Cookie: `__Host-chth_sso=${liveValue}` } }));
  assert.equal(seen.account.display_name, 'Ada');
  assert.equal(seen.session.ip_country, 'IR');
  const cleared = await endSession(env, new Request('https://id.chth.me/', { headers: { Cookie: `__Host-chth_sso=${liveValue}` } }));
  assert.match(cleared, /Max-Age=0/);
  assert.equal(await currentSession(env, new Request('https://id.chth.me/', { headers: { Cookie: `__Host-chth_sso=${liveValue}` } })), null);
});

test('redirect allowlist covers chth.app, tenant subdomains and custom domains', () => {
  const callback = (origin) => `${origin}/api/auth/chth/callback`;
  const app = resolveClient({}, 'app', callback('https://chth.app'));
  assert.equal(app?.kind, 'first_party');
  assert.equal(resolveClient({}, 'app', callback('https://chth.xyz'))?.origin, 'https://chth.xyz');
  assert.equal(resolveClient({}, 'app', callback('https://evil.example')), null);

  const sub = resolveClient({}, 'cafe_origin:https://beans.chth.app', callback('https://beans.chth.app'));
  assert.equal(sub?.kind, 'cafe');
  assert.equal(sub?.verified, false);
  const custom = resolveClient({}, 'tenant_origin:https://daily.cafe.example', callback('https://daily.cafe.example'));
  assert.equal(custom?.origin, 'https://daily.cafe.example');

  assert.equal(resolveClient({}, 'cafe_origin:https://beans.chth.app', callback('https://other.chth.app')), null);
  assert.equal(resolveClient({}, 'cafe_origin:https://beans.chth.app', 'https://beans.chth.app/steal'), null);
  assert.equal(resolveClient({}, 'cafe_origin:http://beans.chth.app', callback('http://beans.chth.app')), null);
  assert.equal(resolveClient({}, 'cafe_origin:https://localhost', callback('https://localhost')), null);
  assert.equal(resolveClient({}, 'cafe_origin:https://127.0.0.1', callback('https://127.0.0.1')), null);

  const cafe = { id: 'c', kind: 'cafe', name: 'Beans', origin: 'https://beans.chth.app', verified: false };
  assert.deepEqual(normalizeScopes(cafe, 'email phone profile extra'), ['profile', 'email', 'phone']);
  const first = { ...cafe, kind: 'first_party' };
  assert.equal(normalizeScopes(first, 'email phone').includes('phone'), false);
  assert.equal(columnOfScope('gym'), 'gym_reminders');
  assert.equal(columnOfScope('gym_reminders'), 'gym_reminders');
  assert.equal(columnOfScope('nope'), null);
});

test('Telegram approval opens a session under /id', async () => {
  const { db, env } = envFor();
  const now = Math.floor(Date.now() / 1000);
  db.raw.prepare(
    `INSERT INTO login_requests (id, kind, client_id, status, created_at, expires_at) VALUES ('req_telegram01', 'authorize', 'direct', 'pending', ?, ?)`,
  ).run(now, now + 600);

  const start = await hit(env, 'https://chth.app/id/auth/start', {
    method: 'POST',
    headers: { Origin: 'https://chth.app', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'req=req_telegram01&provider=telegram',
  });
  assert.equal(start.status, 303);
  const wait = new URL(start.headers.get('Location'), 'https://chth.app');
  assert.equal(wait.pathname, '/id/auth/wait');
  const loginId = wait.searchParams.get('id');
  assert.match(loginId, /^lgn_/);
  const poll = (start.headers.get('set-cookie') ?? '').split(';')[0];
  assert.match(poll, /^__Host-chth_lg=/);

  const body = JSON.stringify({ kind: 'login', token: loginId.slice(4), approve: true, user: { id: 42, first_name: 'آوا', language_code: 'fa' } });
  const url = 'https://chth.app/id/internal/bot/approve';
  const approved = await hit(env, url, { method: 'POST', headers: await signedHeaders({ source: 'chththcbot', secret: BOT_SECRET, url, body }), body });
  assert.equal(approved.status, 200, await approved.clone().text());

  const polled = await hit(env, `https://chth.app/id/auth/poll?id=${loginId}`, { headers: { Cookie: poll } });
  const pollBody = await polled.json();
  assert.equal(pollBody.status, 'approved');
  assert.equal(pollBody.redirect, '/id/auth/continue?req=req_telegram01');
  const session = polled.headers.get('set-cookie') ?? '';
  assert.match(session, /__Host-chth_sso=/);
  assert.doesNotMatch(session, /Domain=/);

  const home = await hit(env, 'https://chth.app/id', { headers: { Cookie: session.split(';')[0] } });
  const html = await home.text();
  assert.match(html, /آوا/);
  assert.match(html, /dir="rtl"/);
});

test('/id mount keeps stylesheet, Google error redirects, and cafe poll_url under /id', async () => {
  const { db, env } = envFor();
  const authorize = await hit(env, 'https://chth.xyz/id/authorize', { headers: { 'Accept-Language': 'fa' } });
  const html = await authorize.text();
  assert.match(html, /href="\/id\/assets\/brand.css"/);
  assert.match(html, /class="chth-nav__lead" href="\/id"/);

  const start = await hit(env, 'https://chth.xyz/id/auth/start', {
    method: 'POST',
    headers: { Origin: 'https://chth.xyz', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'provider=google',
  });
  assert.equal(start.status, 303);
  const google = new URL(start.headers.get('Location') ?? '');
  const state = google.searchParams.get('state');
  assert.ok(state);
  const cookie = (start.headers.get('set-cookie') ?? '').split(';')[0];
  const failed = await hit(env, `https://chth.xyz/id/oauth/google/callback?error=access_denied&state=${state}`, {
    headers: { Cookie: cookie },
  });
  assert.equal(failed.status, 303);
  assert.match(failed.headers.get('Location') ?? '', /^\/id\/authorize\?/);
  assert.match(failed.headers.get('Location') ?? '', /error=access_denied/);

  const ticket = 'otk_phase1ticketvalue01';
  const hashBuf = await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(ticket));
  const ticketHash = [...new Uint8Array(hashBuf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const now = Math.floor(Date.now() / 1000);
  db.raw.prepare(
    'INSERT INTO accounts (id, display_name, locale, created_at) VALUES (?, ?, ?, ?)',
  ).run('usr_phase1cafe000000000001', 'Cafe Guest', 'fa', now);
  db.raw.prepare(
    `INSERT INTO cafe_grants (account_id, cafe_origin, cafe_name, cafe_ref, scopes_json, ticket_hash, ticket_expires_at, created_at, last_used_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run('usr_phase1cafe000000000001', 'https://cafe.example', 'Demo Cafe', 'cafe_demo', '["profile"]', ticketHash, now + 600, now, now);

  const optin = await hit(env, 'https://chth.xyz/id/api/cafe-optin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket, origin: 'https://cafe.example', prefs: { allow_transactional: true } }),
  });
  assert.equal(optin.status, 200);
  const body = await optin.json();
  assert.equal(body.status, 'needs_telegram');
  assert.match(body.poll_url, /^https:\/\/chth\.xyz\/id\/api\/cafe-optin\/poll\?/);
});

test('CSP font-src allows self-hosted fonts and preserves nonce script-src and other directives', async () => {
  const noNonceCsp = securityHeaders()['Content-Security-Policy'];
  assert.equal(
    noNonceCsp,
    [
      "default-src 'none'",
      "script-src 'none'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' https: data:",
      "connect-src 'self'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ].join('; '),
  );

  const nonceCsp = securityHeaders('abc123')['Content-Security-Policy'];
  assert.ok(nonceCsp.includes("script-src 'nonce-abc123'"));
  assert.ok(nonceCsp.includes("font-src 'self' https://fonts.gstatic.com"));

  const { env } = envFor();
  for (const url of ['https://chth.app/id/authorize', 'https://chth.app/id']) {
    const res = await hit(env, url, { headers: { 'Accept-Language': 'fa' } });
    const csp = res.headers.get('Content-Security-Policy') ?? '';
    assert.match(csp, /default-src 'none'/, url);
    assert.match(csp, /script-src 'nonce-[^']+'/, url);
    assert.match(csp, /style-src 'self' 'unsafe-inline' https:\/\/fonts\.googleapis\.com/, url);
    assert.match(csp, /font-src 'self' https:\/\/fonts\.gstatic\.com/, url);
    assert.match(csp, /img-src 'self' https: data:/, url);
    assert.match(csp, /connect-src 'self'/, url);
    assert.match(csp, /base-uri 'none'/, url);
    assert.match(csp, /frame-ancestors 'none'/, url);
  }
});
