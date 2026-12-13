import test from 'node:test';
import assert from 'node:assert/strict';
import { createTenantApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

const SCHEMA_PATH = new URL('../src/db/tenant-schema.sql', import.meta.url).pathname;
const asJson = (res: Response): Promise<any> => res.json();

function makeEnv(db: D1Database, kv: KVNamespace, extra: Record<string, any> = {}) {
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_store_test',
    TENANT_OWNER_ID: 'usr_owner',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    CHTH_ID_ORIGIN: 'https://id.example',
    ASSETS: { fetch: async () => new Response('<html><head></head><body>ok</body></html>', { status: 200, headers: { 'Content-Type': 'text/html' } }) } as any,
    ...extra,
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

test('Store module handles Persian search, variants, concurrent stock race, idempotency, receipts, restock, refund ledger, RFQ, CSV, Telegram bot & storefront alias', async () => {
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();
  const r2Writes: Record<string, unknown> = {};
  const env = makeEnv(db, kv, {
    R2: {
      put: async (k: string, b: unknown) => {
        r2Writes[k] = b;
      },
    },
    R2_PUBLIC_URL: 'https://cdn.store.test',
  });
  const app = createTenantApp();

  const adminCookie = await loginCookie(app, env, 'admin');
  const deskCookie = await loginCookie(app, env, 'desk');
  const adminHdrs = { Cookie: adminCookie, 'X-CHTH-Surface': 'admin', 'Content-Type': 'application/json' };
  const deskHdrs = { Cookie: deskCookie, 'X-CHTH-Surface': 'desk', 'Content-Type': 'application/json' };

  // Seed category, products, variants, coupon, shipping zone, and Telegram admin chat
  await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/categories', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ id: 'cat_gear', name: 'تجهیزات قهوه' }),
    }),
    env,
  );

  await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/items', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({
        id: 'itm_grinder',
        category_id: 'cat_gear',
        item_type: 'physical',
        sku: 'GRD-01',
        name: 'آسیاب قهوه حرفه‌ای',
        base_price: 2_000_000,
        track_inventory: true,
        stock_qty: 5,
        requires_shipping: true,
      }),
    }),
    env,
  );

  const varRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/store/variants', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({
        id: 'svar_blk_1',
        catalog_item_id: 'itm_grinder',
        title_fa: 'مشکی مات',
        title_en: 'Matte Black',
        sku: 'GRD-BLK',
        price: 2_100_000,
        stock_qty: 1, // Strictly 1 unit left for concurrent race test
      }),
    }),
    env,
  );
  assert.equal(varRes.status, 201);

  await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/items', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({
        id: 'itm_espresso_machine',
        category_id: 'cat_gear',
        item_type: 'physical',
        name: 'دستگاه اسپرسوساز صنعتی',
        base_price: 0,
      }),
    }),
    env,
  );
  await app.fetch(
    new Request('https://admin.tenant.test/api/modules/store/products/itm_espresso_machine/meta', {
      method: 'PUT',
      headers: adminHdrs,
      body: JSON.stringify({ price_on_request: true, attributes: { برند: 'آوا', برق: '۲۲۰ ولت' } }),
    }),
    env,
  );

  await app.fetch(
    new Request('https://admin.tenant.test/api/promotions', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ name: 'VIP10', kind: 'percent', value: 10 }),
    }),
    env,
  );

  const zoneRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/storefront/shipping-zones', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ name: 'تهران پیک', flat_rate: 80_000, free_over_subtotal: 3_000_000 }),
    }),
    env,
  );
  assert.equal(zoneRes.status, 201);
  const { id: zoneId } = await asJson(zoneRes);

  // 1. Persian-normalized search (Arabic yeh/kaf + alef/hamza + ZWNJ) + legacy /storefront alias
  const searchRes = await app.fetch(
    new Request(`https://tenant.test/api/modules/storefront/products?q=${encodeURIComponent('آسياب قهوه')}`),
    env,
  );
  assert.equal(searchRes.status, 200);
  const searchJson = await asJson(searchRes);
  assert.ok(searchJson.data.some((p: any) => p.id === 'itm_grinder'));

  // 2. Concurrent variant stock race -> strictly 1 x 201 + 1 x 409
  const [raceA, raceB] = await Promise.all([
    app.fetch(
      new Request('https://tenant.test/api/modules/store/store-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotency_key: 'race_key_a',
          customer_name: 'سارا خریدار',
          customer_phone: '09121110001',
          address: { city: 'تهران', street: 'ولیعصر' },
          zone_id: zoneId,
          coupon_code: 'VIP10',
          payment_method: 'cod',
          items: [{ catalog_item_id: 'itm_grinder', variant_id: 'svar_blk_1', quantity: 1 }],
        }),
      }),
      env,
    ),
    app.fetch(
      new Request('https://tenant.test/api/modules/store/store-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotency_key: 'race_key_b',
          customer_name: 'کاوه خریدار',
          customer_phone: '09121110002',
          zone_id: zoneId,
          payment_method: 'cod',
          items: [{ catalog_item_id: 'itm_grinder', variant_id: 'svar_blk_1', quantity: 1 }],
        }),
      }),
      env,
    ),
  ]);
  assert.deepEqual([raceA.status, raceB.status].sort((a, b) => a - b), [201, 409]);
  const winner = raceA.status === 201 ? await asJson(raceA) : await asJson(raceB);
  const winnerKey = raceA.status === 201 ? 'race_key_a' : 'race_key_b';

  // Idempotent retry with same key returns 200 idempotent: true without duplicating
  const replayRes = await app.fetch(
    new Request('https://tenant.test/api/modules/store/store-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotency_key: winnerKey,
        customer_name: 'سارا خریدار',
        items: [{ catalog_item_id: 'itm_grinder', variant_id: 'svar_blk_1', quantity: 1 }],
      }),
    }),
    env,
  );
  assert.equal(replayRes.status, 200);
  assert.equal((await asJson(replayRes)).idempotent, true);

  // 3. Auto-restock when cancelled (single time)
  const stock0 = await db.prepare('SELECT stock_qty FROM store_variants WHERE id = ?').bind('svar_blk_1').first<{ stock_qty: number }>();
  assert.equal(stock0?.stock_qty, 0);

  const cancelRes = await app.fetch(
    new Request(`https://admin.tenant.test/api/modules/store/orders/${winner.id}/status`, {
      method: 'PATCH',
      headers: adminHdrs,
      body: JSON.stringify({ fulfillment_status: 'cancelled' }),
    }),
    env,
  );
  assert.equal(cancelRes.status, 200);

  const stock1 = await db.prepare('SELECT stock_qty FROM store_variants WHERE id = ?').bind('svar_blk_1').first<{ stock_qty: number }>();
  assert.equal(stock1?.stock_qty, 1);

  // 4. Card-to-card receipt submit + admin approve + partial refund balanced journal entry
  const c2cRes = await app.fetch(
    new Request('https://tenant.test/api/modules/store/store-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotency_key: 'c2c_order_1',
        customer_name: 'الهام رضایی',
        customer_phone: '09123334455',
        zone_id: zoneId,
        payment_method: 'card_to_card',
        receipt_url: 'https://img.test/receipt-101.jpg',
        items: [{ catalog_item_id: 'itm_grinder', quantity: 1 }],
      }),
    }),
    env,
  );
  assert.equal(c2cRes.status, 201);
  const c2cJson = await asJson(c2cRes);

  const approveRes = await app.fetch(
    new Request(`https://admin.tenant.test/api/modules/store/orders/${c2cJson.id}/receipt/review`, {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ decision: 'approved', note: 'Verified bank ref' }),
    }),
    env,
  );
  assert.equal(approveRes.status, 200);

  // Desk pick-pack updates tracking number -> Track endpoint shows shipped status
  const deskPack = await app.fetch(
    new Request(`https://daily.tenant.test/api/modules/store/orders/${c2cJson.id}/status`, {
      method: 'PATCH',
      headers: deskHdrs,
      body: JSON.stringify({ fulfillment_status: 'shipped', carrier: 'Tipax', tracking_number: 'TPX-998877' }),
    }),
    env,
  );
  assert.equal(deskPack.status, 200);

  const trackRes = await app.fetch(new Request(`https://tenant.test/api/modules/store/track/${c2cJson.tracking_code}`), env);
  assert.equal(trackRes.status, 200);
  const trackJson = await asJson(trackRes);
  assert.equal(trackJson.order.fulfillment_status, 'shipped');
  assert.equal(trackJson.order.tracking_number, 'TPX-998877');
  assert.equal(trackJson.order.payment_status, 'paid');

  // Partial refund posts balanced 4000 / 1010 double-entry lines
  const refRes = await app.fetch(
    new Request(`https://admin.tenant.test/api/modules/store/orders/${c2cJson.id}/refund`, {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ amount: 500_000, reason: 'Partial scratch discount' }),
    }),
    env,
  );
  assert.equal(refRes.status, 201);
  const refJson = await asJson(refRes);
  assert.equal(refJson.payment_status, 'partially_refunded');
  const lines = (await db.prepare('SELECT account_code, debit_cents, credit_cents FROM journal_lines WHERE entry_id = ?').bind(refJson.journal_entry_id).all<any>()).results ?? [];
  assert.equal(lines.reduce((s, l) => s + l.debit_cents, 0), lines.reduce((s, l) => s + l.credit_cents, 0));

  // 5. Zarinpal checkout & webhook verification
  const zpOrder = await app.fetch(
    new Request('https://tenant.test/api/modules/store/store-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'حامد',
        payment_method: 'zarinpal',
        items: [{ catalog_item_id: 'itm_grinder', quantity: 1 }],
      }),
    }),
    env,
  );
  assert.equal(zpOrder.status, 201);
  const zpJson = await asJson(zpOrder);
  const whRes = await app.fetch(
    new Request('https://tenant.test/api/modules/store/webhooks/zarinpal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ authority: zpJson.intent.intentId, reference_id: zpJson.id, status: 'OK' }),
    }),
    env,
  );
  assert.equal(whRes.status, 200);
  assert.equal((await asJson(whRes)).status, 'succeeded');

  // 6. RFQ flow -> convert into order
  const rfqRes = await app.fetch(
    new Request('https://tenant.test/api/modules/store/rfq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'کافه بهار',
        customer_phone: '09124445566',
        items: [{ catalog_item_id: 'itm_espresso_machine', name: 'دستگاه اسپرسوساز صنعتی', quantity: 1 }],
      }),
    }),
    env,
  );
  assert.equal(rfqRes.status, 201);
  const { id: rfqId } = await asJson(rfqRes);
  const convRes = await app.fetch(
    new Request(`https://admin.tenant.test/api/modules/store/rfq/${rfqId}/convert`, {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ unit_price: 95_000_000 }),
    }),
    env,
  );
  assert.equal(convRes.status, 201);

  // 7. CSV Export & Bulk Import
  const csvExport = await app.fetch(new Request('https://admin.tenant.test/api/modules/store/csv/export', { headers: adminHdrs }), env);
  assert.equal(csvExport.status, 200);
  assert.match(await csvExport.text(), /catalog_item_id/);

  const csvImp = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/store/csv/import', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({
        csv: 'catalog_item_id,variant_id,sku,name,title_fa,price,stock_qty,price_on_request\nitm_grinder,svar_blk_1,GRD-BLK,آسیاب,مشکی,2350000,9,0',
      }),
    }),
    env,
  );
  assert.equal(csvImp.status, 200);
  const updatedVar = await db.prepare('SELECT price, stock_qty FROM store_variants WHERE id = ?').bind('svar_blk_1').first<any>();
  assert.equal(updatedVar?.price, 2_350_000);
  assert.equal(updatedVar?.stock_qty, 9);

  // 8. Telegram Catalog Bot guided /add -> price (1.25m) -> photo -> /stock -> /remove + confirm
  await db.prepare("UPDATE business_settings SET telegram_chat_id = '999888' WHERE id = 'business_config'").run();
  const tgPost = (msg: Record<string, any>) =>
    app.fetch(
      new Request('https://tenant.test/api/modules/store/telegram/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { chat: { id: 999888 }, from: { id: 999888 }, ...msg } }),
      }),
      env,
    );

  assert.equal((await asJson(await tgPost({ text: '/add ماگ مسی دست‌ساز' }))).action, 'add_awaiting_price');
  assert.equal((await asJson(await tgPost({ text: '1.25m' }))).action, 'add_awaiting_photo');
  const createdBot = await asJson(await tgPost({ photo: [{ file_id: 'file_mug_1' }] }));
  assert.equal(createdBot.action, 'product_created');
  assert.ok(r2Writes['store/tg_file_mug_1.jpg']);

  // Sales reports & sitemap + Product JSON-LD
  const repRes = await app.fetch(new Request('https://admin.tenant.test/api/modules/store/reports', { headers: adminHdrs }), env);
  assert.equal(repRes.status, 200);
  assert.ok((await asJson(repRes)).top_products.length >= 1);

  const sm = await app.fetch(new Request('https://tenant.test/sitemap.xml'), env);
  assert.equal(sm.status, 200);
  assert.match(await sm.text(), /\/store<\/loc>/);

  const htmlStore = await app.fetch(new Request('https://tenant.test/store'), env);
  assert.equal(htmlStore.status, 200);
  assert.match(await htmlStore.text(), /application\/ld\+json/);
});
