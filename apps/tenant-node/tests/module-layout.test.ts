import test from 'node:test';
import assert from 'node:assert/strict';
import { createTenantApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';
import {
  DEFAULT_TENANT_MODULE_LAYOUT,
  PUBLIC_BLOCK_REGISTRY,
  createDefaultTenantModuleLayout,
  parseDraftModuleLayout,
  parseEnabledModules,
  parseTenantModuleLayout,
  serializeTenantModuleLayout,
  validateModuleLayoutUpdate,
} from '../src/shared/moduleLayout.ts';
import { parseCafeModuleConfig, serializeCafeModuleConfig } from '../src/web/cafeConfig.ts';

function makeEnv() {
  const db = createMemoryD1(new URL('../src/db/tenant-schema.sql', import.meta.url).pathname);
  const kv = createMemoryKv();
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_layout',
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

test('default layout includes all core public blocks, all 4 verticals, and all 9 daily tabs', () => {
  const layout = createDefaultTenantModuleLayout();
  assert.equal(layout.publicBlocks.length, PUBLIC_BLOCK_REGISTRY.length);
  for (const id of ['hero', 'announcement', 'promos', 'cafe.menu', 'gym.overview', 'store.catalog', 'service.booking', 'hours', 'about', 'gallery', 'contact', 'forms', 'events', 'reviews']) {
    assert.ok(layout.publicBlocks.some((b) => b.id === id), `missing public block ${id}`);
  }
  assert.deepEqual(
    layout.dailyTabs.map((t) => t.id),
    ['pos', 'orders', 'kds', 'gym', 'book', 'store', 'inbox', 'tasks', 'shifts'],
  );
  assert.deepEqual(parseEnabledModules(null), ['cafe', 'gym', 'service', 'store']);
});

test('legacy PR #35 cafe module config migrates menu -> cafe.menu cleanly', () => {
  const legacyJson = JSON.stringify({
    cafe: {
      publicSections: [
        { id: 'menu', enabled: true },
        { id: 'hero', enabled: true },
        { id: 'reviews', enabled: false },
      ],
      dailyTabs: [
        { id: 'kds', enabled: true },
        { id: 'pos', enabled: false },
      ],
    },
  });
  const migrated = parseTenantModuleLayout(legacyJson);
  assert.equal(migrated.publicBlocks[0]!.id, 'cafe.menu');
  assert.equal(migrated.publicBlocks[1]!.id, 'hero');
  assert.equal(migrated.publicBlocks.find((b) => b.id === 'reviews')?.enabled, false);
  assert.equal(migrated.dailyTabs[0]!.id, 'kds');
  assert.equal(migrated.dailyTabs[1]!.enabled, false);
  // Appended vertical blocks are preserved
  assert.ok(migrated.publicBlocks.some((b) => b.id === 'store.catalog'));
  assert.ok(migrated.dailyTabs.some((t) => t.id === 'gym'));
});

test('cafeConfig compatibility wrapper stays synced with shared moduleLayout', () => {
  const serialized = serializeCafeModuleConfig('{}', {
    publicSections: [
      { id: 'menu', enabled: true },
      { id: 'hero', enabled: true },
      { id: 'promos', enabled: false },
      { id: 'hours', enabled: true },
      { id: 'about', enabled: true },
      { id: 'contact', enabled: true },
      { id: 'reviews', enabled: true },
    ],
    dailyTabs: [
      { id: 'kds', enabled: true },
      { id: 'pos', enabled: true },
      { id: 'orders', enabled: true },
      { id: 'inbox', enabled: false },
      { id: 'tasks', enabled: true },
      { id: 'shifts', enabled: true },
    ],
  });
  const cafe = parseCafeModuleConfig(serialized);
  assert.equal(cafe.publicSections[0]!.id, 'menu');
  assert.equal(cafe.publicSections.find((s) => s.id === 'promos')?.enabled, false);
  assert.equal(cafe.dailyTabs[0]!.id, 'kds');
  assert.equal(cafe.dailyTabs.find((t) => t.id === 'inbox')?.enabled, false);
});

test('validateModuleLayoutUpdate rejects empty modules, unknown ids, and bad block settings', () => {
  const layout = createDefaultTenantModuleLayout();
  assert.equal(
    validateModuleLayoutUpdate({ enabledModules: [], layout }).ok,
    false,
  );
  assert.equal(
    validateModuleLayoutUpdate({
      enabledModules: ['cafe'],
      layout: {
        ...layout,
        publicBlocks: [{ id: 'nope.block', enabled: true }],
      },
    }).ok,
    false,
  );
  const badSetting = validateModuleLayoutUpdate({
    enabledModules: ['cafe'],
    layout: {
      ...layout,
      publicBlocks: layout.publicBlocks.map((b) =>
        b.id === 'cafe.menu' ? { ...b, settings: { maxItems: 999 } } : b,
      ),
    },
  });
  assert.equal(badSetting.ok, false);
  if (!badSetting.ok) {
    assert.match(badSetting.errors.join(' '), /<= 60/);
  }
});

test('draft/publish layout lifecycle, permissions, and PUT /api/settings validation', async () => {
  const env = makeEnv();
  const app = createTenantApp();
  const adminCookie = await loginAs(app, env, 'admin');
  const deskCookie = await loginAs(app, env, 'desk');

  // Public GET returns defaults without exposing draft
  const pubGet = await app.fetch(new Request('https://tenant.test/api/modules/layout'), env);
  assert.equal(pubGet.status, 200);
  const pubJson = (await pubGet.json()) as any;
  assert.equal(pubJson.data.hasDraft, false);
  assert.equal(pubJson.data.draft, null);
  assert.ok(pubJson.data.registry.publicBlocks.length >= 14);

  // Unauthenticated and desk cannot write layout
  const unauthPut = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/layout', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabledModules: ['cafe'], layout: DEFAULT_TENANT_MODULE_LAYOUT }),
    }),
    env,
  );
  assert.equal(unauthPut.status, 401);

  const deskPut = await app.fetch(
    new Request('https://desk.tenant.test/api/modules/layout', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie },
      body: JSON.stringify({ enabledModules: ['cafe'], layout: DEFAULT_TENANT_MODULE_LAYOUT }),
    }),
    env,
  );
  assert.equal(deskPut.status, 403);

  // Build custom multi-module draft (store before cafe on /, gym & book before pos in Daily)
  const custom = createDefaultTenantModuleLayout();
  custom.publicBlocks = [
    { id: 'hero', enabled: true },
    { id: 'store.catalog', enabled: true, settings: { heading: 'فروشگاه ویژه', maxItems: 6 } },
    { id: 'cafe.menu', enabled: true, settings: { heading: 'منوی کافه', maxItems: 8, showCategories: true } },
    ...custom.publicBlocks.filter((b) => !['hero', 'store.catalog', 'cafe.menu'].includes(b.id)),
  ];
  custom.dailyTabs = [
    { id: 'gym', enabled: true },
    { id: 'book', enabled: true },
    ...custom.dailyTabs.filter((t) => !['gym', 'book'].includes(t.id)),
  ];

  // Save draft — live published layout stays untouched
  const saveDraft = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/layout', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ enabledModules: ['cafe', 'store', 'gym', 'service'], layout: custom, mode: 'draft' }),
    }),
    env,
  );
  assert.equal(saveDraft.status, 200);
  const draftJson = (await saveDraft.json()) as any;
  assert.equal(draftJson.data.hasDraft, true);
  assert.equal(draftJson.data.draft.layout.publicBlocks[1].id, 'store.catalog');
  assert.notEqual(draftJson.data.layout.publicBlocks[1].id, 'store.catalog');

  // Public still sees no draft object
  const pubAfterDraft = (await (await app.fetch(new Request('https://tenant.test/api/modules/layout'), env)).json()) as any;
  assert.equal(pubAfterDraft.data.hasDraft, true);
  assert.equal(pubAfterDraft.data.draft, null);
  assert.notEqual(pubAfterDraft.data.layout.publicBlocks[1].id, 'store.catalog');

  // Publish draft
  const pubRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/layout/publish', {
      method: 'POST',
      headers: { Cookie: adminCookie },
    }),
    env,
  );
  assert.equal(pubRes.status, 200);
  const afterPub = (await (await app.fetch(new Request('https://tenant.test/api/modules/layout'), env)).json()) as any;
  assert.equal(afterPub.data.hasDraft, false);
  assert.equal(afterPub.data.layout.publicBlocks[1].id, 'store.catalog');
  assert.equal(afterPub.data.layout.publicBlocks[1].settings.heading, 'فروشگاه ویژه');
  assert.equal(afterPub.data.layout.dailyTabs[0].id, 'gym');
  assert.equal(afterPub.data.layout.dailyTabs[1].id, 'book');

  // Draft discard
  const draft2 = serializeTenantModuleLayout(null, custom, { mode: 'draft', draftEnabledModules: ['cafe'] });
  assert.ok(parseDraftModuleLayout(draft2));
  await app.fetch(
    new Request('https://admin.tenant.test/api/modules/layout', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ enabledModules: ['cafe'], layout: custom, mode: 'draft' }),
    }),
    env,
  );
  const discardRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/layout/discard-draft', {
      method: 'POST',
      headers: { Cookie: adminCookie },
    }),
    env,
  );
  assert.equal(discardRes.status, 200);
  const afterDiscard = (await discardRes.json()) as any;
  assert.equal(afterDiscard.data.hasDraft, false);

  // PUT /api/settings validates enabled_modules_json and module_configs_json
  const badMod = await app.fetch(
    new Request('https://admin.tenant.test/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ enabled_modules_json: '[]' }),
    }),
    env,
  );
  assert.equal(badMod.status, 400);

  const badCfg = await app.fetch(
    new Request('https://admin.tenant.test/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ module_configs_json: 'not-json' }),
    }),
    env,
  );
  assert.equal(badCfg.status, 400);
});
