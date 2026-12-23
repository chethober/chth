import test from 'node:test';
import assert from 'node:assert/strict';
import { createTenantApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

const asJson = (res: Response): Promise<any> => res.json();

function makeEnv(db: D1Database, kv: KVNamespace) {
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_orders_ledger',
    TENANT_OWNER_ID: 'usr_owner',
    TENANT_VERTICAL: 'cafe',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    CHTH_ID_ORIGIN: 'https://id.example',
    ASSETS: { fetch: async () => new Response('html', { status: 200 }) } as any,
  };
}

async function login(app: ReturnType<typeof createTenantApp>, env: any, workspace: 'admin' | 'desk') {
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

async function journalForOrder(db: D1Database, orderId: string) {
  const entry = await db.prepare("SELECT * FROM journal_entries WHERE reference_type = 'order' AND reference_id = ?").bind(orderId).first<any>();
  if (!entry) return { entry: null, lines: [], debit: 0, credit: 0 };
  const lines = (await db.prepare('SELECT * FROM journal_lines WHERE entry_id = ?').bind(entry.id).all<any>()).results ?? [];
  const debit = lines.reduce((s, l) => s + Number(l.debit_cents || 0), 0);
  const credit = lines.reduce((s, l) => s + Number(l.credit_cents || 0), 0);
  return { entry, lines, debit, credit };
}

test('Admin, Daily POS, and Public orders all post balanced journal lines on a fresh empty D1 tenant', async () => {
  const db = createMemoryD1();
  const kv = createMemoryKv();
  const env = makeEnv(db, kv);
  const app = createTenantApp();

  assert.equal((await app.fetch(new Request('https://tenant.test/api/health'), env)).status, 200);
  const adminCookie = await login(app, env, 'admin');
  const deskCookie = await login(app, env, 'desk');

  // Set 9% tax rate to verify tax payable (2200) split
  await app.fetch(
    new Request('https://admin.tenant.test/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CHTH-Surface': 'admin' },
      body: JSON.stringify({ business_name: 'کافه تست', tax_rate: 9, currency: 'IRT' }),
    }),
    env,
  );

  // Seed category + menu item
  const cat = await asJson(
    await app.fetch(
      new Request('https://admin.tenant.test/api/catalog/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CHTH-Surface': 'admin' },
        body: JSON.stringify({ name: 'Coffee' }),
      }),
      env,
    ),
  );
  const item = await asJson(
    await app.fetch(
      new Request('https://admin.tenant.test/api/catalog/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CHTH-Surface': 'admin' },
        body: JSON.stringify({ category_id: cat.id, item_type: 'menu_item', name: 'اسپرسو', base_price: 100000 }),
      }),
      env,
    ),
  );

  // 1. Admin cash order -> debits 1000
  const adminOrd = await app.fetch(
    new Request('https://admin.tenant.test/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CHTH-Surface': 'admin' },
      body: JSON.stringify({
        customer_name: 'Admin Buyer',
        payment_method: 'cash',
        order_type: 'pos_sale',
        items: [{ catalog_item_id: item.id, quantity: 1 }],
      }),
    }),
    env,
  );
  assert.equal(adminOrd.status, 201);
  const adminOrdData = (await asJson(adminOrd)).data;
  const jAdmin = await journalForOrder(db, adminOrdData.id);
  assert.ok(jAdmin.entry);
  assert.equal(jAdmin.debit, jAdmin.credit);
  assert.ok(jAdmin.debit > 0);
  assert.ok(jAdmin.lines.some((l) => l.account_code === '1000' && l.debit_cents > 0));
  assert.ok(jAdmin.lines.some((l) => l.account_code === '4000' && l.credit_cents > 0));
  assert.ok(jAdmin.lines.some((l) => l.account_code === '2200' && l.credit_cents > 0));

  // 2. Daily POS card order -> debits 1010
  const deskOrd = await app.fetch(
    new Request('https://daily.tenant.test/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie, 'X-CHTH-Surface': 'desk' },
      body: JSON.stringify({
        customer_name: '<b>Guest</b>',
        payment_method: 'card',
        order_type: 'pos_sale',
        items: [{ catalog_item_id: item.id, quantity: 2 }],
      }),
    }),
    env,
  );
  assert.equal(deskOrd.status, 201);
  const deskOrdData = (await asJson(deskOrd)).data;
  const jDesk = await journalForOrder(db, deskOrdData.id);
  assert.equal(jDesk.debit, jDesk.credit);
  assert.ok(jDesk.lines.some((l) => l.account_code === '1010' && l.debit_cents > 0));

  // 3. Public unpaid order -> debits 1100 (Accounts Receivable)
  const pubOrd = await app.fetch(
    new Request('https://tenant.test/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Web Guest',
        order_type: 'pickup',
        items: [{ catalog_item_id: item.id, quantity: 1 }],
      }),
    }),
    env,
  );
  assert.equal(pubOrd.status, 201);
  const pubOrdData = (await asJson(pubOrd)).data;
  const jPub = await journalForOrder(db, pubOrdData.id);
  assert.equal(jPub.debit, jPub.credit);
  assert.ok(jPub.lines.some((l) => l.account_code === '1100' && l.debit_cents > 0));

  // 4. Status transition + thermal receipt (fa default, en override, HTML escaping)
  const statusRes = await app.fetch(
    new Request(`https://daily.tenant.test/api/orders/${deskOrdData.id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie, 'X-CHTH-Surface': 'desk' },
      body: JSON.stringify({ status: 'in_progress' }),
    }),
    env,
  );
  assert.equal(statusRes.status, 200);

  const faReceiptRes = await app.fetch(
    new Request(`https://daily.tenant.test/api/orders/${deskOrdData.id}/receipt`, {
      headers: { Cookie: deskCookie, 'X-CHTH-Surface': 'desk' },
    }),
    env,
  );
  assert.equal(faReceiptRes.status, 200);
  const faHtml = await faReceiptRes.text();
  assert.ok(faHtml.includes('lang="fa" dir="rtl"'));
  assert.ok(faHtml.includes('تومان'));
  assert.ok(faHtml.includes('80mm'));
  assert.ok(faHtml.includes('&lt;b&gt;Guest&lt;/b&gt;'));
  assert.ok(!faHtml.includes('<b>Guest</b>'));

  const enReceiptRes = await app.fetch(
    new Request(`https://daily.tenant.test/api/orders/${deskOrdData.id}/receipt?lang=en`, {
      headers: { Cookie: deskCookie, 'X-CHTH-Surface': 'desk' },
    }),
    env,
  );
  assert.equal(enReceiptRes.status, 200);
  const enHtml = await enReceiptRes.text();
  assert.ok(enHtml.includes('lang="en" dir="ltr"'));
  assert.ok(enHtml.includes('Toman'));
});

test('Ledger posting failure never loses the order and returns clear order_saved error', async () => {
  const db = createMemoryD1();
  const kv = createMemoryKv();
  const env = makeEnv(db, kv);
  const app = createTenantApp();

  assert.equal((await app.fetch(new Request('https://tenant.test/api/health'), env)).status, 200);
  const adminCookie = await login(app, env, 'admin');

  const cat = await asJson(
    await app.fetch(
      new Request('https://admin.tenant.test/api/catalog/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CHTH-Surface': 'admin' },
        body: JSON.stringify({ name: 'Tea' }),
      }),
      env,
    ),
  );
  const item = await asJson(
    await app.fetch(
      new Request('https://admin.tenant.test/api/catalog/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CHTH-Surface': 'admin' },
        body: JSON.stringify({ category_id: cat.id, item_type: 'menu_item', name: 'چای', base_price: 50000 }),
      }),
      env,
    ),
  );

  // Simulate broken ledger account causing FK failure when posting journal_lines
  await db.prepare("DELETE FROM ledger_accounts WHERE code = '4000'").run();

  const res = await app.fetch(
    new Request('https://admin.tenant.test/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CHTH-Surface': 'admin' },
      body: JSON.stringify({
        order_type: 'pos_sale',
        payment_method: 'cash',
        items: [{ catalog_item_id: item.id, quantity: 1 }],
      }),
    }),
    env,
  );
  assert.equal(res.status, 500);
  const body = await asJson(res);
  assert.equal(body.success, false);
  assert.equal(body.order_saved, true);
  assert.equal(body.error, 'ledger_posting_failed');
  assert.ok(body.data?.id);

  // Verify the order and its item are preserved in D1
  const savedOrder = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(body.data.id).first<any>();
  assert.ok(savedOrder);
  const savedItems = (await db.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(body.data.id).all<any>()).results ?? [];
  assert.equal(savedItems.length, 1);
});
