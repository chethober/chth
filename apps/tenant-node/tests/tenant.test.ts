import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto as crypto } from 'node:crypto';
import { signEdDsaJwt } from '@chth/auth-sdk';
import type { ModuleId } from '@chth/types';
import { createTenantApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

const SCHEMA_PATH = new URL('../src/db/tenant-schema.sql', import.meta.url).pathname;
const asJson = (res: Response): Promise<any> => res.json();

async function generateSigningKey(kid = 'test-k1') {
  const kp = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const priv = (await crypto.subtle.exportKey('jwk', kp.privateKey)) as any;
  return { kty: 'OKP' as const, crv: 'Ed25519' as const, x: priv.x as string, d: priv.d as string, kid };
}

async function mintLicense(
  privJwk: { kty: 'OKP'; crv: 'Ed25519'; x: string; d: string; kid: string },
  modules: ModuleId[],
  expOffsetSec = 3600,
) {
  const now = Math.floor(Date.now() / 1000);
  return signEdDsaJwt(
    privJwk,
    {
      iss: 'https://id.chth.me',
      sub: 'tnt_test',
      aud: 'chth-tenant-node',
      iat: now - 10,
      exp: now + expOffsetSec,
      jti: 'lic_1',
      ver: 1,
      tenant_id: 'tnt_test',
      cf_account_id: 'cf_1',
      vertical: 'cafe',
      tier: 'pro',
      modules,
      limits: { max_staff: 20, max_locations: 1 },
    },
    'chth-license+jwt',
  );
}

function makeEnv(db: D1Database, kv: KVNamespace, licenseJwt: string, pubKey: any) {
  return {
    DB: db,
    KV: kv,
    LICENSE_JWT: licenseJwt,
    TENANT_ID: 'tnt_test',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    CHTH_JWKS_URL: 'https://jwks.test/.well-known/jwks.json',
    GYM_CDN_BASE_URL: 'https://cdn.chth.me/gym-gifs',
    ASSETS: { fetch: async () => new Response('html', { status: 200 }) } as any,
    _pubKey: pubKey,
  };
}

async function loginCookie(app: ReturnType<typeof createTenantApp>, env: any, workspace: 'admin' | 'desk') {
  const res = await app.fetch(
    new Request('https://tenant.test/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CHTH-Surface': workspace },
      body: JSON.stringify({
        workspace,
        password: workspace === 'admin' ? env.ADMIN_PASSWORD : env.DESK_PASSWORD,
      }),
    }),
    env,
  );
  assert.equal(res.status, 200);
  return res.headers.get('Set-Cookie')!.split(';')[0];
}

test('4 Free Product Modules + Subdomain Surface Routing + Dynamic PWA Manifests', async () => {
  const key = await generateSigningKey('k1');
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();
  await kv.put('chth:jwks', JSON.stringify([{ kty: 'OKP', crv: 'Ed25519', x: key.x, kid: key.kid }]));

  const app = createTenantApp();
  const envFree = makeEnv(db, kv, '', key);
  const adminCookie = await loginCookie(app, envFree, 'admin');

  for (const modPath of ['/api/modules/cafe/tables', '/api/modules/gym/exercises', '/api/modules/book/availability?catalog_item_id=x', '/api/modules/store/shipping-zones']) {
    const res = await app.fetch(
      new Request(`https://admin.tenant.test${modPath}`, { headers: { Cookie: adminCookie } }),
      envFree,
    );
    assert.equal(res.status, 200, `Expected 200 for ${modPath}`);
  }

  const adminManifest = (await asJson(await app.fetch(new Request('https://admin.tenant.test/manifest.webmanifest'), envFree))) as { name: string };
  const dailyManifest = (await asJson(await app.fetch(new Request('https://daily.tenant.test/manifest.webmanifest'), envFree))) as { name: string };
  const pubManifest = (await asJson(await app.fetch(new Request('https://tenant.test/manifest.webmanifest'), envFree))) as { name: string };
  assert.ok(adminManifest.name.includes('Admin'));
  assert.ok(dailyManifest.name.includes('Daily'));
  assert.ok(!pubManifest.name.includes('Admin') && !pubManifest.name.includes('Daily'));

  const swRes = await app.fetch(new Request('https://tenant.test/sw.js'), envFree);
  assert.equal(swRes.status, 200);
});

test('Full Core & 4-Product Integration: Catalog+Inventory, Double-Entry, Commission Payroll, BOM, Booking conflict, Gym, Storefront, CRM+Loyalty, /panel 301', async () => {
  const key = await generateSigningKey('k2');
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();
  await kv.put('chth:jwks', JSON.stringify([{ kty: 'OKP', crv: 'Ed25519', x: key.x, kid: key.kid }]));

  const jwt = await mintLicense(key, ['cafe', 'gym', 'book', 'store'], 3600);
  const env = makeEnv(db, kv, jwt, key);
  const app = createTenantApp();
  const adminCookie = await loginCookie(app, env, 'admin');

  const redir = await app.fetch(new Request('https://tenant.test/panel/orders'), env);
  assert.equal(redir.status, 301);
  assert.ok(redir.headers.get('Location')?.endsWith('/daily/orders'));

  const hdrs = { Cookie: adminCookie, 'X-CHTH-Surface': 'admin', 'Content-Type': 'application/json' };
  await app.fetch(new Request('https://tenant.test/api/catalog/categories', { method: 'POST', headers: hdrs, body: JSON.stringify({ id: 'cat1', name: 'All' }) }), env);

  const staffRes = await app.fetch(new Request('https://tenant.test/api/staff', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ name: 'Sam', role: 'Coach & Barista', commission_type: 'percent_revenue', commission_rate: 10, hourly_rate: 20 }),
  }), env);
  const { id: staffId } = await asJson(staffRes);

  const custRes = await app.fetch(new Request('https://tenant.test/api/customers', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ name: 'Jane Doe', phone: '+15551234567' }),
  }), env);
  const { id: custId } = await asJson(custRes);

  const itemRes = await app.fetch(new Request('https://tenant.test/api/catalog/items', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ id: 'itm_matcha', category_id: 'cat1', item_type: 'menu_item', name: 'Matcha Latte', base_price: 10, cost_price: 3 }),
  }), env);
  assert.equal(itemRes.status, 201);

  const svcRes = await app.fetch(new Request('https://tenant.test/api/catalog/items', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ id: 'itm_pt', category_id: 'cat1', item_type: 'bookable', name: '1-on-1 Coaching', base_price: 60, duration_minutes: 60 }),
  }), env);
  assert.equal(svcRes.status, 201);

  const stkRes = await app.fetch(new Request('https://tenant.test/api/modules/inventory/stock', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ name: 'Matcha Powder', quantity: 5, unit: 'kg', unit_cost: 100 }),
  }), env);
  const { id: stockId } = await asJson(stkRes);
  await app.fetch(new Request('https://tenant.test/api/modules/inventory/recipes', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ catalog_item_id: 'itm_matcha', lines: [{ stock_item_id: stockId, quantity_required: 0.5 }] }),
  }), env);

  const ordRes = await app.fetch(new Request('https://tenant.test/api/orders', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({
      customer_id: custId,
      order_type: 'pos_sale',
      payment_method: 'card',
      items: [{ catalog_item_id: 'itm_matcha', quantity: 2, assigned_staff_id: staffId }],
    }),
  }), env);
  assert.equal(ordRes.status, 201);

  const stockList = await asJson(await app.fetch(new Request('https://tenant.test/api/modules/inventory/stock', { headers: hdrs }), env));
  assert.equal(stockList.data[0].quantity, 4);

  const kdsList = await asJson(await app.fetch(new Request('https://tenant.test/api/modules/cafe-menu/kds', { headers: hdrs }), env));
  assert.equal(kdsList.data.length, 1);

  const loy = await asJson(await app.fetch(new Request(`https://tenant.test/api/modules/loyalty/balance/${custId}`, { headers: hdrs }), env));
  assert.equal(loy.points, 20);
  assert.equal(loy.wallet_cents, 40);

  const payRes = await app.fetch(new Request('https://tenant.test/api/payroll/runs', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ post_to_ledger: true }),
  }), env);
  assert.equal(payRes.status, 201);
  assert.equal((await asJson(payRes)).total_gross_cents, 200);

  const unbal = await app.fetch(new Request('https://tenant.test/api/accounting/journal', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({
      description: 'Bad entry',
      lines: [
        { accountCode: '5200', debitCents: 100 },
        { accountCode: '1000', creditCents: 90 },
      ],
    }),
  }), env);
  assert.equal(unbal.status, 400);

  const b1 = await app.fetch(new Request('https://tenant.test/api/modules/booking/appointments', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ catalog_item_id: 'itm_pt', staff_id: staffId, customer_name: 'Jane', start_at: '2026-12-10T10:00:00.000Z' }),
  }), env);
  assert.equal(b1.status, 201);
  const b2 = await app.fetch(new Request('https://tenant.test/api/modules/booking/appointments', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ catalog_item_id: 'itm_pt', staff_id: staffId, customer_name: 'Bob', start_at: '2026-12-10T10:30:00.000Z' }),
  }), env);
  assert.equal(b2.status, 409);

  await app.fetch(new Request('https://tenant.test/api/modules/gym/exercises', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ id: 'ex_squat', name: 'Back Squat', muscle_group: 'legs', gif_path: '0025.gif' }),
  }), env);
  const exList = await asJson(await app.fetch(new Request('https://tenant.test/api/modules/gym/exercises', { headers: hdrs }), env));
  assert.equal(exList.data[0].gif_url, 'https://cdn.chth.me/gym-gifs/0025.gif');

  const sessRes = await app.fetch(new Request('https://tenant.test/api/modules/gym/sessions', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ customer_id: custId, title: 'Leg Day', sets: [{ exercise_id: 'ex_squat', reps: 5, weight_kg: 100 }] }),
  }), env);
  assert.equal(sessRes.status, 201);
  assert.equal((await asJson(sessRes)).total_volume_kg, 500);

  const zoneRes = await app.fetch(new Request('https://tenant.test/api/modules/storefront/shipping-zones', {
    method: 'POST', headers: hdrs,
    body: JSON.stringify({ name: 'US Ground', flat_rate: 8.5 }),
  }), env);
  assert.equal(zoneRes.status, 201);
});
