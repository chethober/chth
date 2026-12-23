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

test('cafe parity: /menu excludes store/service categories, POST /orders uses IRT + variants + promo + balanced journal, PO receive increments stock', async () => {
  const env = setupEnv();
  const app = createTenantApp();
  const adminCookie = await loginAs(app, env, 'admin');

  // Seed cafe, store, and service categories + items
  for (const cat of [
    { id: 'cat_espresso', name: 'Espresso' },
    { id: 'cat_store', name: 'Merchandise' },
    { id: 'cat_service', name: 'Coaching' },
  ]) {
    await app.fetch(
      new Request('https://admin.tenant.test/api/catalog/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify(cat),
      }),
      env,
    );
  }
  await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        id: 'itm_capp',
        category_id: 'cat_espresso',
        item_type: 'menu_item',
        name: 'Cappuccino',
        base_price: 100000,
        variants: [{ id: 'var_oat', group_name: 'Milk', name: 'Oat', price_modifier: 20000 }],
      }),
    }),
    env,
  );
  await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ id: 'itm_mug', category_id: 'cat_store', item_type: 'physical', name: 'Mug', base_price: 300000 }),
    }),
    env,
  );
  await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ id: 'itm_svc', category_id: 'cat_service', item_type: 'service', name: 'Lesson', base_price: 500000 }),
    }),
    env,
  );

  // Create active 10% promo on Espresso
  await app.fetch(
    new Request('https://admin.tenant.test/api/promotions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ name: 'Morning 10%', kind: 'percent', value: 10, category_ids: ['cat_espresso'], active: true }),
    }),
    env,
  );

  // /menu must ONLY list cat_espresso (NOT cat_store or cat_service)
  const menuRes = await app.fetch(new Request('https://tenant.test/api/modules/cafe/menu?branch_id=main'), env);
  const menu = (await menuRes.json()) as any;
  assert.deepEqual(menu.categories.map((c: any) => c.id), ['cat_espresso']);
  assert.equal(menu.items.length, 1);
  assert.equal(menu.variants.length, 1);
  assert.equal(menu.promotions.length, 1);

  // Place cafe order with variant + for_person -> subtotal 120000, promo 12000 -> total 108000, currency IRT
  const varId = menu.variants[0].id;
  const ordRes = await app.fetch(
    new Request('https://tenant.test/api/modules/cafe/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Nima',
        fulfillment_type: 'pickup',
        items: [{ catalog_item_id: 'itm_capp', quantity: 1, variant_ids: [varId], for_person: 'Nima' }],
      }),
    }),
    env,
  );
  assert.equal(ordRes.status, 201);
  const ord = (await ordRes.json()) as any;
  assert.equal(ord.currency, 'IRT');
  assert.equal(ord.discount_amount, 12000);
  assert.equal(ord.total_amount, 108000);

  // Verify balanced journal lines exist for the order
  const je = await env.DB.prepare("SELECT * FROM journal_entries WHERE reference_id = ?").bind(ord.id).first<any>();
  assert.ok(je);
  const jl = (await env.DB.prepare('SELECT * FROM journal_lines WHERE entry_id = ?').bind(je.id).all<any>()).results ?? [];
  const dr = jl.reduce((s: number, l: any) => s + Number(l.debit_cents), 0);
  const cr = jl.reduce((s: number, l: any) => s + Number(l.credit_cents), 0);
  assert.equal(dr, cr);
  assert.equal(dr, 10800000);

  // Verify Purchase Order creation and receiving auto-increments stock_items
  const stk = (await (await app.fetch(
    new Request('https://admin.tenant.test/api/modules/inventory/stock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ name: 'Arabica Beans', quantity: 5, unit: 'kg', unit_cost: 600000 }),
    }),
    env,
  )).json()) as any;

  const po = (await (await app.fetch(
    new Request('https://admin.tenant.test/api/modules/inventory/purchase-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ lines: [{ stock_item_id: stk.id, quantity: 8, unit_cost: 590000 }] }),
    }),
    env,
  )).json()) as any;
  assert.ok(po.id);

  assert.equal(
    (await app.fetch(
      new Request(`https://admin.tenant.test/api/modules/inventory/purchase-orders/${po.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ status: 'received' }),
      }),
      env,
    )).status,
    200,
  );
  const updatedStk = await env.DB.prepare('SELECT quantity FROM stock_items WHERE id = ?').bind(stk.id).first<{ quantity: number }>();
  assert.equal(Number(updatedStk?.quantity), 13);
});
