import test from 'node:test';
import assert from 'node:assert/strict';
import { createTenantApp } from '../src/worker/index.ts';
import { verticalModules } from '../src/worker/modules/verticals.ts';
import { TENANT_MODULE_OFFLINE_HOOKS } from '../src/shared/offlineHooks.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

function makeEnv() {
  const db = createMemoryD1(new URL('../src/db/tenant-schema.sql', import.meta.url).pathname);
  const kv = createMemoryKv();
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_offline',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    CHTH_JWKS_URL: 'https://jwks.test/.well-known/jwks.json',
    ASSETS: { fetch: async () => new Response('html', { status: 200 }) },
  };
}

async function loginAs(app: ReturnType<typeof createTenantApp>, env: ReturnType<typeof makeEnv>, workspace: 'admin' | 'desk') {
  const res = await app.fetch(
    new Request(`https://${workspace}.tenant.test/api/auth/login`, {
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
  return res.headers.get('Set-Cookie')!.split(';')[0]!;
}

test('TENANT_MODULE_OFFLINE_HOOKS stays in parity with every vertical module manifest', () => {
  for (const mod of verticalModules) {
    for (const k of mod.offline.cacheKeys) {
      assert.ok(TENANT_MODULE_OFFLINE_HOOKS.cacheKeys.includes(k), `missing cacheKey ${k} from ${mod.id}`);
    }
    for (const h of mod.offline.outboxHandlers) {
      assert.ok(TENANT_MODULE_OFFLINE_HOOKS.outboxHandlers.includes(h), `missing outboxHandler ${h} from ${mod.id}`);
    }
  }
});

test('server idempotency replays 2xx, versions orders/catalog/settings, returns 409 conflicts, and serves safe /sw.js', async () => {
  const env = makeEnv();
  const app = createTenantApp();
  const adminCookie = await loginAs(app, env, 'admin');
  const deskCookie = await loginAs(app, env, 'desk');

  // Seed category + item
  const catRes = await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ name: 'Coffee' }),
    }),
    env,
  );
  assert.equal(catRes.status, 201);
  const { id: catId } = (await catRes.json()) as { id: string };

  const itemRes = await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        category_id: catId,
        item_type: 'physical',
        name: 'Ethiopian Beans',
        base_price: 450000,
        track_inventory: true,
        stock_qty: 10,
      }),
    }),
    env,
  );
  assert.equal(itemRes.status, 201);
  const { id: itemId } = (await itemRes.json()) as { id: string };

  // Confirm 0003_offline_sync migration table exists
  const tbl = await env.DB.prepare("SELECT name FROM sqlite_master WHERE name = 'idempotency_keys'").first<{ name: string }>();
  assert.equal(tbl?.name, 'idempotency_keys');

  // Idempotency-Key replay on POST /api/orders creates only ONE order row
  const req1 = await app.fetch(
    new Request('https://desk.tenant.test/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: deskCookie,
        'Idempotency-Key': 'idem_order_test_1',
      },
      body: JSON.stringify({
        customer_name: 'Guest A',
        order_type: 'dine_in',
        items: [{ catalog_item_id: itemId, quantity: 1 }],
      }),
    }),
    env,
  );
  assert.equal(req1.status, 201);
  const ord1 = (await req1.json()) as any;
  const orderId = ord1.data.id as string;

  const req2 = await app.fetch(
    new Request('https://desk.tenant.test/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: deskCookie,
        'Idempotency-Key': 'idem_order_test_1',
      },
      body: JSON.stringify({
        customer_name: 'Guest A',
        order_type: 'dine_in',
        items: [{ catalog_item_id: itemId, quantity: 1 }],
      }),
    }),
    env,
  );
  assert.equal(req2.status, 201);
  assert.equal(req2.headers.get('X-CHTH-Idempotent-Replay'), 'true');
  const countRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM orders').first<{ n: number }>();
  assert.equal(Number(countRow?.n), 1);

  // PUT /api/orders/:id/status increments version (1 -> 2), stale baseVersion 1 returns 409
  const s1 = await app.fetch(
    new Request(`https://desk.tenant.test/api/orders/${orderId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie, 'X-CHTH-Base-Version': '1' },
      body: JSON.stringify({ status: 'in_progress' }),
    }),
    env,
  );
  assert.equal(s1.status, 200);
  const s1Json = (await s1.json()) as { version: number };
  assert.equal(s1Json.version, 2);

  const staleOrder = await app.fetch(
    new Request(`https://desk.tenant.test/api/orders/${orderId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie, 'X-CHTH-Base-Version': '1' },
      body: JSON.stringify({ status: 'cancelled' }),
    }),
    env,
  );
  assert.equal(staleOrder.status, 409);
  const conflictBody = (await staleOrder.json()) as any;
  assert.equal(conflictBody.error, 'version_conflict');
  assert.equal(conflictBody.fieldPolicy, 'never_auto_overwrite');
  assert.equal(conflictBody.serverVersion, 2);
  assert.equal(conflictBody.serverState.status, 'in_progress');

  // PUT /api/catalog/items/:id increments version and blocks stale stock/price update with 409
  const c1 = await app.fetch(
    new Request(`https://admin.tenant.test/api/catalog/items/${itemId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CHTH-Base-Version': '1' },
      body: JSON.stringify({ stock_qty: 20 }),
    }),
    env,
  );
  assert.equal(c1.status, 200);
  const staleItem = await app.fetch(
    new Request(`https://admin.tenant.test/api/catalog/items/${itemId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-CHTH-Base-Version': '1' },
      body: JSON.stringify({ base_price: 999000 }),
    }),
    env,
  );
  assert.equal(staleItem.status, 409);
  const itemConflict = (await staleItem.json()) as any;
  assert.equal(itemConflict.fieldPolicy, 'never_auto_overwrite');
  assert.equal(itemConflict.serverVersion, 2);

  // PUT /api/settings applies LWW and increments version
  const set1 = await app.fetch(
    new Request('https://admin.tenant.test/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ tagline: 'Updated offline test' }),
    }),
    env,
  );
  assert.equal(set1.status, 200);
  const setJson = (await set1.json()) as any;
  assert.ok(typeof setJson.updated_at === 'string');
  const setRow = await env.DB.prepare('SELECT version, tagline FROM business_settings WHERE id = ?')
    .bind('business_config')
    .first<{ version: number; tagline: string }>();
  assert.ok(Number(setRow?.version) >= 2);
  assert.equal(setRow?.tagline, 'Updated offline test');

  // Dynamic /sw.js serves @chth/offline service worker scoped to surface
  const swRes = await app.fetch(new Request('https://desk.tenant.test/sw.js'), env);
  assert.equal(swRes.status, 200);
  const swText = await swRes.text();
  assert.ok(swText.includes('chth-desk-v2'));
  assert.ok(swText.includes('CHTH_WIPE_OFFLINE'));
  assert.ok(swText.includes('AUTH_API_RE'));
});
