import test from 'node:test';
import assert from 'node:assert/strict';
import { createTenantApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

function setupEnv() {
  const db = createMemoryD1(new URL('../src/db/tenant-schema.sql', import.meta.url).pathname);
  const kv = createMemoryKv();
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_cafe_test',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    CHTH_JWKS_URL: 'https://jwks.test/.well-known/jwks.json',
    ASSETS: { fetch: async () => new Response('html', { status: 200 }) },
  };
}

async function loginAs(app: ReturnType<typeof createTenantApp>, env: ReturnType<typeof setupEnv>, surface: 'admin' | 'desk') {
  const password = surface === 'admin' ? env.ADMIN_PASSWORD : env.DESK_PASSWORD;
  const res = await app.fetch(
    new Request(`https://${surface}.tenant.test/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CHTH-Surface': surface },
      body: JSON.stringify({ workspace: surface, password }),
    }),
    env,
  );
  assert.equal(res.status, 200);
  return res.headers.get('Set-Cookie')!.split(';')[0]!;
}

test('modules/cafe end-to-end B1-B7 + legacy /api/modules/cafe-menu parity', async () => {
  const env = setupEnv();
  const app = createTenantApp();
  const adminCookie = await loginAs(app, env, 'admin');
  const deskCookie = await loginAs(app, env, 'desk');

  // Seed catalog category + menu items via core admin API
  await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ id: 'cat_coffee', name: 'Coffee' }),
    }),
    env,
  );
  const itemRes = await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ id: 'item_latte', category_id: 'cat_coffee', item_type: 'menu_item', name: 'Oat Latte', base_price: 200000 }),
    }),
    env,
  );
  assert.equal(itemRes.status, 201);

  // Legacy /api/modules/cafe-menu & /api/modules/cafe tables parity
  const tblRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/cafe-menu/tables', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ label: 'T5', zone: 'Patio', seats: 4 }),
    }),
    env,
  );
  assert.equal(tblRes.status, 201);
  const tblList = await app.fetch(new Request('https://tenant.test/api/modules/cafe/tables'), env);
  assert.equal(((await tblList.json()) as any).data.length, 1);

  // B2 Branch creation + B3 Stock-driven availability & 86
  const brRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/cafe/branches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        id: 'main',
        name: 'Tehran Roastery',
        delivery_zones: [{ name: 'Central', fee: 35000, minOrder: 150000, freeOver: 500000 }],
      }),
    }),
    env,
  );
  assert.equal(brRes.status, 201);

  await app.fetch(
    new Request('https://desk.tenant.test/api/modules/cafe/items/item_latte/availability', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie },
      body: JSON.stringify({ branch_id: 'main', stock_qty: 2, station: 'bar' }),
    }),
    env,
  );

  const menuRes = await app.fetch(new Request('https://tenant.test/api/modules/cafe/menu?branch_id=main'), env);
  assert.equal(menuRes.status, 200);
  const menuBody = (await menuRes.json()) as any;
  assert.equal(menuBody.items.length, 1);

  // B1 OTP + Slots + Online Order (depletes stock_qty=2 -> triggers auto-86)
  const otpReq = await app.fetch(
    new Request('https://tenant.test/api/modules/cafe/auth/otp/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '09120001122' }),
    }),
    env,
  );
  const otpBody = (await otpReq.json()) as any;
  assert.equal(otpReq.status, 200);
  const otpVer = await app.fetch(
    new Request('https://tenant.test/api/modules/cafe/auth/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '09120001122', code: otpBody.dev_code, name: 'Sara' }),
    }),
    env,
  );
  assert.equal(otpVer.status, 200);

  const ordRes = await app.fetch(
    new Request('https://tenant.test/api/modules/cafe/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: 'main',
        fulfillment_type: 'delivery',
        delivery_zone: 'Central',
        delivery_address: 'Vanak Sq',
        payment_method: 'cod',
        customer_phone: '09120001122',
        customer_name: 'Sara',
        items: [{ catalog_item_id: 'item_latte', quantity: 2 }],
      }),
    }),
    env,
  );
  assert.equal(ordRes.status, 201);
  const ordData = (await ordRes.json()) as any;
  assert.equal(ordData.delivery_fee, 35000);
  assert.equal(ordData.total_amount, 435000);

  // Subsequent order for auto-86'd item must fail 409
  const ord2 = await app.fetch(
    new Request('https://tenant.test/api/modules/cafe/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ catalog_item_id: 'item_latte', quantity: 1 }] }),
    }),
    env,
  );
  assert.equal(ord2.status, 409);

  // Restore 86 via toggle-86
  const togRes = await app.fetch(
    new Request('https://desk.tenant.test/api/modules/cafe/items/item_latte/toggle-86', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie },
      body: JSON.stringify({ branch_id: 'main', is_sold_out: false }),
    }),
    env,
  );
  assert.equal(((await togRes.json()) as any).is_sold_out, false);

  // B4 Waiter call & KDS queue + course fire + thermal receipt
  const callRes = await app.fetch(
    new Request('https://tenant.test/api/modules/cafe/tables/T5/call', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ call_type: 'waiter' }),
    }),
    env,
  );
  assert.equal(callRes.status, 201);

  const kdsRes = await app.fetch(new Request('https://desk.tenant.test/api/modules/cafe-menu/kds', { headers: { Cookie: deskCookie } }), env);
  const kdsTickets = ((await kdsRes.json()) as any).data;
  assert.equal(kdsTickets.length, 1);

  const recRes = await app.fetch(
    new Request(`https://desk.tenant.test/api/modules/cafe/orders/${ordData.id}/receipt?lang=fa`, { headers: { Cookie: deskCookie } }),
    env,
  );
  assert.equal(recRes.status, 200);
  assert.match(await recRes.text(), /dir="rtl"/);

  // B5 Club tier check (member got 1 visit from order)
  const clubRes = await app.fetch(new Request('https://admin.tenant.test/api/modules/cafe/club/members', { headers: { Cookie: adminCookie } }), env);
  assert.equal(((await clubRes.json()) as any).data[0].visits, 1);

  // B6 Cash count & Waste & Prep forecast
  const cashRes = await app.fetch(
    new Request('https://desk.tenant.test/api/modules/cafe/ops/cash-counts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie },
      body: JSON.stringify({ expected_cash: 500000, counted_cash: 495000, notes: 'Short 5k' }),
    }),
    env,
  );
  assert.equal(((await cashRes.json()) as any).variance, -5000);

  // B7 Low-rating review alert
  const revRes = await app.fetch(
    new Request('https://tenant.test/api/modules/cafe/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_id: ordData.id, tracking_code: ordData.tracking_code, rating: 2, comment: 'Luke warm' }),
    }),
    env,
  );
  assert.equal(((await revRes.json()) as any).low_rating_alerted, true);
});
