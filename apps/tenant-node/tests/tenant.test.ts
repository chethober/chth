import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword } from '@chth/auth-sdk';
import { createTenantApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

const SCHEMA_PATH = new URL('../src/db/tenant-schema.sql', import.meta.url).pathname;
const asJson = (res: Response): Promise<any> => res.json();

function makeEnv(db: D1Database, kv: KVNamespace) {
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_test',
    TENANT_OWNER_ID: 'usr_owner',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    CHTH_ID_ORIGIN: 'https://id.example',
    GYM_CDN_BASE_URL: 'https://cdn.chth.me/gym-gifs',
    ASSETS: { fetch: async () => new Response('html', { status: 200 }) } as any,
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

test('product modules, surfaces and PWA manifests work with no licence input', async () => {
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();

  const app = createTenantApp();
  const envFree = makeEnv(db, kv);
  const adminCookie = await loginCookie(app, envFree, 'admin');

  const gone = await app.fetch(new Request('https://tenant.test/api/license'), envFree);
  const goneBody = await gone.text();
  let goneJson: { state?: string } | null = null;
  try { goneJson = JSON.parse(goneBody); } catch { goneJson = null; }
  assert.equal(goneJson?.state, undefined);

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
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();
  const env = makeEnv(db, kv);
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

test('SSO start, invites and staff PIN work with no licence input', async () => {
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();
  const env = makeEnv(db, kv);
  const app = createTenantApp();
  const adminCookie = await loginCookie(app, env, 'admin');
  const hdrs = { Cookie: adminCookie, 'X-CHTH-Surface': 'admin', 'Content-Type': 'application/json' };

  const start = await app.fetch(new Request('https://tenant.test/api/auth/chth/start'), env);
  assert.equal(start.status, 302);
  const location = start.headers.get('Location') || '';
  assert.ok(location.startsWith('https://id.example/authorize?'), location);
  assert.ok(location.includes('code_challenge='));
  assert.ok(location.includes('code_challenge_method=S256'));

  const inviteRes = await app.fetch(new Request('https://tenant.test/api/auth/invites', {
    method: 'POST',
    headers: hdrs,
    body: JSON.stringify({ role: 'staff', permissions: ['cafe', 'orders'] }),
  }), env);
  assert.equal(inviteRes.status, 201);
  const invite = await asJson(inviteRes);
  assert.equal(typeof invite.token, 'string');
  assert.ok(String(invite.inviteUrl).includes(invite.token));

  const listed = await asJson(await app.fetch(new Request('https://tenant.test/api/auth/invites', { headers: hdrs }), env));
  assert.ok((listed.data as { token: string }[]).some((row) => row.token === invite.token));

  const now = new Date().toISOString();
  await db.prepare(
    `INSERT INTO tenant_users (chth_user_id, name, email, avatar_url, role, surfaces_json, permissions_json, staff_pin_hash, created_at, last_seen_at)
     VALUES (?, ?, '', '', 'staff', '["daily"]', '["orders"]', ?, ?, ?)`,
  ).bind('usr_staff', 'Nila', await hashPassword('1234'), now, now).run();

  const bad = await app.fetch(new Request('https://tenant.test/api/auth/staff-pin', {
    method: 'POST',
    headers: hdrs,
    body: JSON.stringify({ chth_user_id: 'usr_staff', pin: '0000' }),
  }), env);
  assert.equal(bad.status, 401);

  const ok = await asJson(await app.fetch(new Request('https://tenant.test/api/auth/staff-pin', {
    method: 'POST',
    headers: hdrs,
    body: JSON.stringify({ chth_user_id: 'usr_staff', pin: '1234' }),
  }), env));
  assert.equal(ok.success, true);
  assert.equal(ok.staff.id, 'usr_staff');
  assert.equal(ok.staff.role, 'staff');
});

test('fresh empty D1 runs triggers cleanly, seeds IRT/vertical/11 ledger accounts, and saves onboarding settings', async () => {
  const db = createMemoryD1();
  const kv = createMemoryKv();
  const env = {
    ...makeEnv(db, kv),
    ADMIN_PASSWORD: '',
    DESK_PASSWORD: '',
    TENANT_VERTICAL: 'cafe',
    TENANT_CITY: 'Tehran',
    TENANT_COUNTRY: 'IR',
    ENABLED_MODULES: 'cafe,service',
  };
  const app = createTenantApp();

  // First request initializes schema (including triggers with CASE..END), module migrations, and seeds
  const healthRes = await app.fetch(new Request('https://tenant.test/api/health'), env);
  assert.equal(healthRes.status, 200);

  const triggers = (await db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY name").all<{ name: string }>()).results ?? [];
  assert.deepEqual(triggers.map((t) => t.name), ['movement_apply', 'movement_validate']);

  const ledger = (await db.prepare('SELECT code FROM ledger_accounts ORDER BY code').all<{ code: string }>()).results ?? [];
  assert.equal(ledger.length, 11);
  assert.ok(ledger.some((r) => r.code === '1100'));
  assert.ok(ledger.some((r) => r.code === '4000'));

  const tables = (await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('purchase_orders','customer_ledger','sync_state') ORDER BY name").all<{ name: string }>()).results ?? [];
  assert.equal(tables.length, 3);

  const setupRes = await app.fetch(
    new Request('https://tenant.test/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CHTH-Surface': 'admin' },
      body: JSON.stringify({
        businessName: 'کافه نمونه',
        adminPassword: 'admin-password-1234',
        deskPassword: 'desk-password-1234',
      }),
    }),
    env,
  );
  assert.equal(setupRes.status, 200);
  const setupCookie = setupRes.headers.get('Set-Cookie')!.split(';')[0];

  const settingsRes = await app.fetch(
    new Request('https://tenant.test/api/settings', { headers: { Cookie: setupCookie, 'X-CHTH-Surface': 'admin' } }),
    env,
  );
  assert.equal(settingsRes.status, 200);
  const { data } = await asJson(settingsRes);
  assert.equal(data.business_name, 'کافه نمونه');
  assert.equal(data.currency, 'IRT');
  assert.equal(data.vertical, 'cafe');
  assert.equal(data.time_zone, 'Asia/Tehran');
  assert.equal(data.calendar_system, 'jalali');
  assert.equal(data.enabled_modules_json, '["cafe","service"]');

  // Pre-created schema with deleted business_config row: PUT /api/settings must upsert instead of silently updating 0 rows
  await db.prepare("DELETE FROM business_settings WHERE id = 'business_config'").run();
  const putRes = await app.fetch(
    new Request('https://tenant.test/api/settings', {
      method: 'PUT',
      headers: { Cookie: setupCookie, 'X-CHTH-Surface': 'admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ business_name: 'کافه جدید', tagline: 'قهوه تازه' }),
    }),
    env,
  );
  assert.equal(putRes.status, 200);

  const reloaded = await asJson(
    await app.fetch(
      new Request('https://tenant.test/api/settings', { headers: { Cookie: setupCookie, 'X-CHTH-Surface': 'admin' } }),
      env,
    ),
  );
  assert.equal(reloaded.data.business_name, 'کافه جدید');
  assert.equal(reloaded.data.tagline, 'قهوه تازه');
  assert.equal(reloaded.data.currency, 'IRT');
  assert.equal(reloaded.data.vertical, 'cafe');
});

