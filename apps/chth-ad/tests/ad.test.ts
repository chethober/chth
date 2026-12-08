import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from '../../tenant-node/tests/d1-shim.ts';

const SCHEMA_PATH = new URL('../src/db/schema.sql', import.meta.url).pathname;

test('chth.ad /serve vertical/city targeting + HMAC fraud-protected /track/click single-use billing', async () => {
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();
  const app = createAdApp();
  const env = {
    DB: db,
    KV: kv,
    AD_ORIGIN: 'https://chth.ad',
    AD_SIGNING_SECRET: 'ad-hmac-signing-secret-123456',
    SESSION_SECRET: 'ad-session-secret-123456',
  };

  // Seed advertiser with $10.00 wallet + targeted cafe/Austin CPC campaign ($0.75 bid)
  db.raw.prepare("INSERT INTO advertisers (id, chth_account_id, company_name, status, created_at, updated_at) VALUES ('adv_1', 'usr_a1', 'BeanRoast Wholesale', 'active', 1000, 1000)").run();
  db.raw.prepare("INSERT INTO ad_wallets (advertiser_id, currency, balance_cents, reserved_cents, lifetime_spend_cents, updated_at) VALUES ('adv_1', 'USD', 1000, 0, 0, 1000)").run();
  db.raw.prepare("INSERT INTO campaigns (id, advertiser_id, name, status, billing_model, bid_cents, daily_budget_cents, total_budget_cents, spent_day_key, created_at, updated_at) VALUES ('cmp_1', 'adv_1', 'Austin Cafes', 'active', 'cpc', 75, 500, 1000, '2026-12-07', 1000, 1000)").run();
  db.raw.prepare("INSERT INTO creatives (id, campaign_id, format, headline, body, cta_label, destination_url, status, created_at, updated_at) VALUES ('crt_1', 'cmp_1', 'compact_banner', 'Fresh Single-Origin Beans', '20% off first wholesale pallet', 'Claim Offer', 'https://beanroast.example.com/offer', 'active', 1000, 1000)").run();
  db.raw.prepare("INSERT INTO targeting_rules (id, campaign_id, verticals_json, cities_json, countries_json, modules_json, placements_json, locales_json) VALUES ('tgt_1', 'cmp_1', '[\"cafe\"]', '[\"Austin\"]', '[]', '[]', '[\"admin_banner\"]', '[]')").run();

  // Mismatched vertical/city should NOT fill
  const missRes = await app.fetch(
    new Request('https://chth.ad/serve?tenant_id=tnt_gym&vertical=gym&city=Austin&placement=admin_banner'),
    env,
  );
  assert.equal(missRes.status, 200);
  assert.equal(((await missRes.json()) as { filled: boolean }).filled, false);

  // Matching cafe in Austin SHOULD fill
  const hitRes = await app.fetch(
    new Request('https://chth.ad/serve?tenant_id=tnt_cafe&vertical=cafe&city=Austin&placement=admin_banner'),
    env,
  );
  const hitBody = (await hitRes.json()) as any;
  assert.equal(hitBody.filled, true);
  assert.equal(hitBody.ad.headline, 'Fresh Single-Origin Beans');

  // Viewable impression ping
  const impRes = await app.fetch(new Request(hitBody.ad.impression_url, { method: 'POST' }), env);
  assert.equal(impRes.status, 200);

  // First valid click bills $0.75 (75 cents)
  const clickUrl = `${hitBody.ad.click_url}?mode=json`;
  const click1 = await app.fetch(
    new Request(clickUrl, { headers: { 'User-Agent': 'Mozilla/5.0 Chrome/120.0', 'CF-Connecting-IP': '1.2.3.4' } }),
    env,
  );
  const click1Body = (await click1.json()) as any;
  assert.equal(click1Body.ok, true);
  assert.equal(click1Body.billed_cents, 75);

  // Replay of same click URL must be flagged duplicate and bill 0 cents
  const click2 = await app.fetch(
    new Request(clickUrl, { headers: { 'User-Agent': 'Mozilla/5.0 Chrome/120.0', 'CF-Connecting-IP': '1.2.3.4' } }),
    env,
  );
  const click2Body = (await click2.json()) as any;
  assert.equal(click2Body.duplicate, true);
  assert.equal(click2Body.billed_cents, 0);

  // Tampered click token rejected with 403
  const tampered = await app.fetch(new Request('https://chth.ad/track/click/tampered.token'), env);
  assert.equal(tampered.status, 403);

  // Verify wallet balance is 1000 - 75 = 925 cents
  const wallet = db.raw.prepare("SELECT balance_cents, lifetime_spend_cents FROM ad_wallets WHERE advertiser_id = 'adv_1'").get() as any;
  assert.equal(wallet.balance_cents, 925);
  assert.equal(wallet.lifetime_spend_cents, 75);
});

test('chth.ad works in KV-only mode (without DB) and redirects public_pkce SSO to id.chth.wtf', async () => {
  const kv = createMemoryKv();
  const app = createAdApp();
  const env = {
    KV: kv,
    AD_ORIGIN: 'https://ad.chth.xyz',
    CHTH_ID_ORIGIN: 'https://id.chth.wtf',
    AUTH_MODE: 'public_pkce' as const,
    AD_SIGNING_SECRET: 'ad-kv-hmac-secret-123456',
    SESSION_SECRET: 'ad-kv-session-secret-123456',
  };

  const health = await app.fetch(new Request('https://ad.chth.xyz/api/health'), env);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true, service: 'chth-ad' });

  // Empty KV returns unfilled cleanly
  const miss = await app.fetch(new Request('https://ad.chth.xyz/serve?vertical=cafe'), env);
  assert.equal(miss.status, 200);
  assert.equal(((await miss.json()) as { filled: boolean }).filled, false);

  // Public PKCE SSO redirects to id.chth.wtf for ad.chth.xyz
  const start = await app.fetch(new Request('https://ad.chth.xyz/api/auth/chth/start'), env);
  assert.equal(start.status, 302);
  const location = start.headers.get('location') || '';
  assert.ok(location.startsWith('https://id.chth.wtf/authorize?'), `Unexpected Location: ${location}`);
  assert.ok(location.includes('client_id=cafe_origin%3Ahttps%3A%2F%2Fad.chth.xyz'));

  // KV campaign serving + click deduction
  await kv.put('ad:wallet:adv_kv', JSON.stringify({
    advertiser_id: 'adv_kv', currency: 'USD', balance_cents: 500, reserved_cents: 0, lifetime_spend_cents: 0, updated_at: 1000,
  }));
  await kv.put('ad:campaigns:all', JSON.stringify([{
    id: 'cmp_kv', advertiser_id: 'adv_kv', advertiser_name: 'KV Partner', name: 'Cafe Boost', status: 'active',
    billing_model: 'cpc', bid_cents: 60, daily_budget_cents: 500, total_budget_cents: 1000, spent_today_cents: 0,
    spent_total_cents: 0, spent_day_key: new Date().toISOString().slice(0, 10), creative_id: 'crt_kv', format: 'compact_banner',
    headline: 'Roaster Supply', body: 'Direct beans', cta_label: 'Open', badge: 'Sponsored', destination_url: 'https://roast.example',
    verticals_json: '["cafe"]', cities_json: '[]', countries_json: '[]', modules_json: '[]', placements_json: '["admin_banner"]', locales_json: '[]',
    created_at: 1000, updated_at: 1000,
  }]));

  const hit = await (await app.fetch(new Request('https://ad.chth.xyz/serve?vertical=cafe&placement=admin_banner'), env)).json() as any;
  assert.equal(hit.filled, true);
  const clickRes = await (await app.fetch(new Request(`${hit.ad.click_url}?mode=json`, { headers: { 'User-Agent': 'Mozilla/5.0' } }), env)).json() as any;
  assert.equal(clickRes.ok, true);
  assert.equal(clickRes.billed_cents, 60);
});
