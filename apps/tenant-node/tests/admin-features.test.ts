import test from 'node:test';
import assert from 'node:assert/strict';
import { createTenantApp } from '../src/worker/index.ts';
import {
  DEFAULT_CAFE_DAILY_TABS,
  DEFAULT_CAFE_PUBLIC_SECTIONS,
  parseCafeModuleConfig,
  parseEnabledModules,
  serializeCafeModuleConfig,
} from '../src/web/cafeConfig.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

const asJson = (res: Response): Promise<any> => res.json();

function makeEnv(db: D1Database, kv: KVNamespace) {
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_admin_feat',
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

function req(path: string, cookie: string, init: RequestInit = {}, surface: 'admin' | 'desk' | 'public' = 'admin') {
  const host = surface === 'admin' ? 'admin.tenant.test' : surface === 'desk' ? 'daily.tenant.test' : 'tenant.test';
  return new Request(`https://${host}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CHTH-Surface': surface,
      ...(init.headers || {}),
    },
  });
}

test('cafeConfig parses, normalizes, and serializes preserving other module configs', () => {
  const defaults = parseCafeModuleConfig(null);
  assert.deepEqual(defaults.publicSections.map((s) => s.id), [...DEFAULT_CAFE_PUBLIC_SECTIONS]);
  assert.deepEqual(defaults.dailyTabs.map((t) => t.id), [...DEFAULT_CAFE_DAILY_TABS]);

  const serialized = serializeCafeModuleConfig(JSON.stringify({ store: { custom: true } }), {
    publicSections: [
      { id: 'menu', enabled: true },
      { id: 'hero', enabled: false },
      { id: 'promos', enabled: true },
      { id: 'hours', enabled: true },
      { id: 'about', enabled: true },
      { id: 'contact', enabled: true },
      { id: 'reviews', enabled: false },
    ],
    dailyTabs: [
      { id: 'orders', enabled: true },
      { id: 'pos', enabled: true },
      { id: 'kds', enabled: false },
      { id: 'inbox', enabled: true },
      { id: 'tasks', enabled: true },
      { id: 'shifts', enabled: true },
    ],
  });
  const parsedRaw = JSON.parse(serialized);
  assert.equal(parsedRaw.store.custom, true);

  const reParsed = parseCafeModuleConfig(serialized);
  assert.equal(reParsed.publicSections[0]?.id, 'menu');
  assert.equal(reParsed.publicSections[1]?.enabled, false);
  assert.equal(reParsed.dailyTabs[0]?.id, 'orders');
  assert.equal(reParsed.dailyTabs[2]?.enabled, false);

  assert.deepEqual(parseEnabledModules('["cafe","book"]'), ['cafe', 'service']);
});

test('Admin features end-to-end on a fresh empty D1 tenant', async () => {
  const db = createMemoryD1();
  const kv = createMemoryKv();
  const env = makeEnv(db, kv);
  const app = createTenantApp();

  // Trigger schema + seed initialization on a fresh DB
  assert.equal((await app.fetch(new Request('https://tenant.test/api/health'), env)).status, 200);
  const adminCookie = await login(app, env, 'admin');

  // 1. Accounting: manual balanced journal, reject unbalanced, expense, period filter
  const badJe = await app.fetch(
    req('/api/accounting/journal', adminCookie, {
      method: 'POST',
      body: JSON.stringify({
        description: 'Bad entry',
        entryDate: '2026-12-01',
        lines: [
          { accountCode: '1000', debitCents: 1000 },
          { accountCode: '4000', creditCents: 500 },
        ],
      }),
    }),
    env,
  );
  assert.equal(badJe.status, 400);

  const goodJe = await app.fetch(
    req('/api/accounting/journal', adminCookie, {
      method: 'POST',
      body: JSON.stringify({
        description: 'Opening cash sale',
        entryDate: '2026-12-10',
        lines: [
          { accountCode: '1000', debitCents: 5000000 },
          { accountCode: '4000', creditCents: 5000000 },
        ],
      }),
    }),
    env,
  );
  assert.equal(goodJe.status, 201);

  const expRes = await app.fetch(
    req('/api/expenses', adminCookie, {
      method: 'POST',
      body: JSON.stringify({
        category: 'Supplies & Ingredients',
        description: 'Milk & beans',
        amount: 10000,
        date: '2026-12-15',
        payment_method: 'cash',
      }),
    }),
    env,
  );
  assert.equal(expRes.status, 201);

  const dec10Report = await asJson(await app.fetch(req('/api/accounting/reports?from=2026-12-01&to=2026-12-12', adminCookie), env));
  assert.equal(dec10Report.summary.revenueCents, 5000000);
  assert.equal(dec10Report.summary.expenseCents, 0);

  const fullDecReport = await asJson(await app.fetch(req('/api/accounting/reports?from=2026-12-01&to=2026-12-31', adminCookie), env));
  assert.equal(fullDecReport.summary.revenueCents, 5000000);
  assert.equal(fullDecReport.summary.expenseCents, 1000000);
  assert.equal(fullDecReport.summary.netIncomeCents, 4000000);

  // 2. Catalog: category CRUD, item CRUD + image_url + variants, stock edit/delete
  const catCreate = await asJson(
    await app.fetch(
      req('/api/catalog/categories', adminCookie, {
        method: 'POST',
        body: JSON.stringify({ name: 'Espresso', slug: 'espresso' }),
      }),
      env,
    ),
  );
  assert.ok(catCreate.id);

  assert.equal(
    (await app.fetch(
      req(`/api/catalog/categories/${catCreate.id}`, adminCookie, {
        method: 'PUT',
        body: JSON.stringify({ name: 'Hot Espresso', display_order: 2 }),
      }),
      env,
    )).status,
    200,
  );

  const itemCreate = await asJson(
    await app.fetch(
      req('/api/catalog/items', adminCookie, {
        method: 'POST',
        body: JSON.stringify({
          category_id: catCreate.id,
          item_type: 'menu_item',
          name: 'Latte',
          base_price: 120000,
          image_url: 'data:image/png;base64,iVBORw0KGgo=',
          variants: [{ group_name: 'Size', name: 'Large', price_modifier: 30000 }],
        }),
      }),
      env,
    ),
  );
  assert.ok(itemCreate.id);

  const itemEdit = await app.fetch(
    req(`/api/catalog/items/${itemCreate.id}`, adminCookie, {
      method: 'PUT',
      body: JSON.stringify({
        name: 'Oat Latte',
        base_price: 140000,
        is_in_stock: false,
        variants: [{ group_name: 'Milk', name: 'Oat', price_modifier: 25000 }],
      }),
    }),
    env,
  );
  assert.equal(itemEdit.status, 200);

  const catalogAfterEdit = await asJson(await app.fetch(req('/api/catalog', adminCookie), env));
  const editedItem = catalogAfterEdit.items.find((i: any) => i.id === itemCreate.id);
  assert.equal(editedItem.name, 'Oat Latte');
  assert.equal(editedItem.is_in_stock, 0);
  const editedVars = catalogAfterEdit.variants.filter((v: any) => v.catalog_item_id === itemCreate.id);
  assert.equal(editedVars.length, 1);
  assert.equal(editedVars[0].name, 'Oat');

  const stockCreate = await asJson(
    await app.fetch(
      req('/api/modules/inventory/stock', adminCookie, {
        method: 'POST',
        body: JSON.stringify({ name: 'Coffee Beans', quantity: 10, unit: 'kg', unit_cost: 500000 }),
      }),
      env,
    ),
  );
  assert.ok(stockCreate.id);
  assert.equal(
    (await app.fetch(
      req(`/api/modules/inventory/stock/${stockCreate.id}`, adminCookie, {
        method: 'PUT',
        body: JSON.stringify({ quantity: 15, unit_cost: 520000 }),
      }),
      env,
    )).status,
    200,
  );
  assert.equal(
    (await app.fetch(req(`/api/catalog/stock/${stockCreate.id}`, adminCookie, { method: 'DELETE' }), env)).status,
    200,
  );
  assert.equal(
    (await app.fetch(req(`/api/catalog/items/${itemCreate.id}`, adminCookie, { method: 'DELETE' }), env)).status,
    200,
  );
  assert.equal(
    (await app.fetch(req(`/api/catalog/categories/${catCreate.id}`, adminCookie, { method: 'DELETE' }), env)).status,
    200,
  );

  // 3. CRM & Loyalty: CRUD + notes + stamps/points/wallet
  const cust = await asJson(
    await app.fetch(
      req('/api/customers', adminCookie, {
        method: 'POST',
        body: JSON.stringify({ name: 'Sara', phone: '09123456789', notes: 'Likes oat milk' }),
      }),
      env,
    ),
  );
  assert.ok(cust.id);
  assert.equal(
    (await app.fetch(
      req(`/api/customers/${cust.id}`, adminCookie, {
        method: 'PUT',
        body: JSON.stringify({ name: 'Sara K', notes: 'VIP regular' }),
      }),
      env,
    )).status,
    200,
  );
  assert.equal(
    (await app.fetch(
      req('/api/crm/loyalty/adjust', adminCookie, {
        method: 'POST',
        body: JSON.stringify({ customer_id: cust.id, kind: 'earn', stamps: 3, points: 50, wallet_delta_cents: 10000, note: 'Welcome bonus' }),
      }),
      env,
    )).status,
    201,
  );
  const bal = await asJson(await app.fetch(req(`/api/crm/loyalty/balance/${cust.id}`, adminCookie), env));
  assert.equal(bal.stamps, 3);
  assert.equal(bal.points, 50);
  assert.equal(bal.wallet_cents, 10000);
  assert.equal(
    (await app.fetch(req(`/api/customers/${cust.id}`, adminCookie, { method: 'DELETE' }), env)).status,
    200,
  );

  // 4. HR & Staff PIN + Invites
  const stf = await asJson(
    await app.fetch(
      req('/api/staff', adminCookie, {
        method: 'POST',
        body: JSON.stringify({ name: 'Reza', role: 'Barista', pin: '4321' }),
      }),
      env,
    ),
  );
  assert.ok(stf.id);
  assert.equal(
    (await app.fetch(
      req(`/api/staff/${stf.id}`, adminCookie, {
        method: 'PUT',
        body: JSON.stringify({ role: 'Head Barista', pin: 'ab' }),
      }),
      env,
    )).status,
    400,
  );
  assert.equal(
    (await app.fetch(
      req(`/api/staff/${stf.id}`, adminCookie, {
        method: 'PUT',
        body: JSON.stringify({ role: 'Head Barista', pin: '7890' }),
      }),
      env,
    )).status,
    200,
  );
  const pinLogin = await app.fetch(
    new Request('https://daily.tenant.test/api/auth/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CHTH-Surface': 'desk' },
      body: JSON.stringify({ pin: '7890' }),
    }),
    env,
  );
  assert.equal(pinLogin.status, 200);

  const inviteRes = await asJson(
    await app.fetch(
      req('/api/auth/invites', adminCookie, {
        method: 'POST',
        body: JSON.stringify({ role: 'manager', surfaces: ['public', 'daily'], permissions: ['cafe', 'orders'] }),
      }),
      env,
    ),
  );
  assert.ok(inviteRes.token);
  assert.equal(
    (await app.fetch(req(`/api/staff/${stf.id}`, adminCookie, { method: 'DELETE' }), env)).status,
    200,
  );

  // 5. Settings & Cafe Module Config save and reload
  const modJson = serializeCafeModuleConfig(null, {
    publicSections: [
      { id: 'menu', enabled: true },
      { id: 'hero', enabled: true },
      { id: 'promos', enabled: true },
      { id: 'hours', enabled: true },
      { id: 'about', enabled: false },
      { id: 'contact', enabled: true },
      { id: 'reviews', enabled: true },
    ],
    dailyTabs: [
      { id: 'orders', enabled: true },
      { id: 'pos', enabled: true },
      { id: 'kds', enabled: true },
      { id: 'inbox', enabled: true },
      { id: 'tasks', enabled: false },
      { id: 'shifts', enabled: true },
    ],
  });
  assert.equal(
    (await app.fetch(
      req('/api/settings', adminCookie, {
        method: 'PUT',
        body: JSON.stringify({
          business_name: 'کافه آزمایشی',
          currency: 'IRT',
          module_configs_json: modJson,
          enabled_modules_json: JSON.stringify(['cafe']),
        }),
      }),
      env,
    )).status,
    200,
  );
  const reloadedSettings = await asJson(await app.fetch(req('/api/settings', adminCookie), env));
  assert.equal(reloadedSettings.data.business_name, 'کافه آزمایشی');
  assert.equal(parseCafeModuleConfig(reloadedSettings.data.module_configs_json).publicSections[0]?.id, 'menu');
  assert.deepEqual(parseEnabledModules(reloadedSettings.data.enabled_modules_json), ['cafe']);

  // 6. Branding profile save & reload
  const brandingSave = await app.fetch(
    req('/api/branding', adminCookie, {
      method: 'PUT',
      body: JSON.stringify({
        about_fa: 'درباره کافه آزمایشی',
        about_en: 'About Test Cafe',
        story_fa: 'قهوه تخصصی',
        story_en: 'Specialty coffee',
        hours: [{ weekday: 6, open_time: '08:00', close_time: '22:00', is_closed: 0 }],
      }),
    }),
    env,
  );
  assert.equal(brandingSave.status, 200);
  const brandingPub = await asJson(await app.fetch(req('/api/branding?lang=fa', '', {}, 'public'), env));
  assert.equal(brandingPub.profile.about_fa, 'درباره کافه آزمایشی');
  assert.equal(brandingPub.hours.length, 7);
  const sat = brandingPub.hours.find((h: any) => h.weekday === 6);
  assert.equal(sat.open_time, '08:00');
  assert.equal(sat.close_time, '22:00');
});
