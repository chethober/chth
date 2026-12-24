import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORE_PUBLIC_BLOCKS,
  assertModuleRegistry,
  canonicalModuleId,
  canonicalModuleIds,
  collectBlockRegistry,
  defineModule,
  hasModulePermission,
  mountModuleRoutes,
  planModuleMigrations,
  validateBlockSettings,
  type ChthModule,
} from '../src/index.ts';

function sample(overrides: Partial<ChthModule> = {}): ChthModule {
  return defineModule({
    id: 'cafe',
    title: { fa: 'کافه', en: 'Cafe' },
    description: { fa: 'منو و آشپزخانه.', en: 'Menu and kitchen.' },
    routeAliases: ['cafe-menu'],
    migrations: [{ id: '0002_tables', sql: 'SELECT 1;' }, { id: '0001_init', sql: '' }],
    permissions: [
      {
        id: 'cafe.tables.read',
        surfaces: ['desk', 'admin'],
        description: { fa: 'دیدن میزها', en: 'View tables' },
      },
    ],
    panels: {
      admin: { id: 'cafe.admin.tables', title: { fa: 'میزها', en: 'Tables' }, component: './web/admin.tsx' },
    },
    settings: [],
    i18n: { fa: { title: 'کافه' }, en: { title: 'Cafe' } },
    offline: { cacheKeys: ['cafe.tables'], outboxHandlers: ['cafe.kds.status'] },
    branding: { extends: [] },
    ...overrides,
  });
}

test('canonical ids map legacy vertical names onto service', () => {
  assert.equal(canonicalModuleId('book'), 'service');
  assert.equal(canonicalModuleId('booking'), 'service');
  assert.equal(canonicalModuleId('cafe-menu'), 'cafe');
  assert.equal(canonicalModuleId('storefront'), 'store');
  assert.equal(canonicalModuleId('inventory'), null);
  assert.deepEqual(canonicalModuleIds(['book', 'service', 'cafe', 'unknown']), ['service', 'cafe']);
});

test('planModuleMigrations sorts, skips applied ids, and rejects a bad id', () => {
  const pending = planModuleMigrations(
    [
      { id: '0002_tables', sql: 'SELECT 2;' },
      { id: '0001_init', sql: 'SELECT 1;' },
    ],
    ['0001_init'],
  );
  assert.deepEqual(pending.map((migration) => migration.id), ['0002_tables']);
  assert.throws(() => planModuleMigrations([{ id: '1_init', sql: '' }], []), /NNNN_snake_name/);
});

test('hasModulePermission accepts star, the module id, and the legacy book grant', () => {
  assert.equal(hasModulePermission(['*'], 'service.schedule.write'), true);
  assert.equal(hasModulePermission(['daily:*'], 'cafe.tables.read'), true);
  assert.equal(hasModulePermission(['cafe'], 'cafe.tables.read'), true);
  assert.equal(hasModulePermission(['book'], 'service.schedule.write'), true);
  assert.equal(hasModulePermission(['gym'], 'cafe.tables.read'), false);
  assert.equal(hasModulePermission([], 'cafe.tables.read'), false);
  assert.equal(hasModulePermission(undefined, 'cafe.tables.read'), false);
});

test('defineModule rejects i18n keys that are not shared', () => {
  assert.throws(
    () =>
      sample({
        i18n: { fa: { title: 'کافه', extra: 'بیشتر' }, en: { title: 'Cafe' } },
      }),
    /keys differ/,
  );
});

test('mountModuleRoutes mounts the id and each alias on one router', () => {
  const mounted: { path: string; router: unknown }[] = [];
  const router = {
    get() {
      return this;
    },
    post() {
      return this;
    },
    put() {
      return this;
    },
    patch() {
      return this;
    },
    delete() {
      return this;
    },
  };
  let registered = 0;
  const paths = mountModuleRoutes(
    {
      route(path, next) {
        mounted.push({ path, router: next });
      },
    },
    [{ module: { ...sample(), registerRoutes: () => { registered += 1; } }, router }],
  );
  assert.equal(registered, 1);
  assert.deepEqual(paths, ['/api/modules/cafe', '/api/modules/cafe-menu']);
  assert.equal(mounted[0].router, router);
  assert.equal(mounted[1].router, router);
});

test('assertModuleRegistry rejects two owners of one prefix', () => {
  assert.throws(
    () => assertModuleRegistry([
      { id: 'cafe', routeAliases: ['shared'] },
      { id: 'gym', routeAliases: ['shared'] },
    ]),
    /shared/,
  );
});

test('defineModule validates optional blocks and rejects bad owner or duplicate id', () => {
  const mod = sample({
    blocks: [
      {
        id: 'cafe.menu',
        owner: 'cafe',
        surface: 'public',
        title: { fa: 'منو', en: 'Menu' },
        description: { fa: 'توضیح', en: 'Description' },
        defaultOrder: 40,
        defaultEnabled: true,
        settingsSchema: [
          { type: 'number', name: 'maxItems', label: { fa: 'تعداد', en: 'Max' }, min: 1, max: 20 },
        ],
      },
    ],
  });
  const registry = collectBlockRegistry([mod]);
  assert.ok(registry.publicBlocks.some((b) => b.id === 'cafe.menu'));
  assert.ok(registry.publicBlocks.some((b) => b.id === 'hero'));
  assert.ok(registry.publicBlocks.length === CORE_PUBLIC_BLOCKS.length + 1);

  assert.throws(
    () =>
      sample({
        blocks: [
          {
            id: 'gym.overview',
            owner: 'gym',
            surface: 'public',
            title: { fa: 'باشگاه', en: 'Gym' },
            description: { fa: 'توضیح', en: 'Description' },
            defaultOrder: 50,
            defaultEnabled: true,
            settingsSchema: [],
          },
        ],
      }),
    /does not match/,
  );
});

test('validateBlockSettings checks types, bounds, options, and unknown keys', () => {
  const schema = [
    { type: 'string' as const, name: 'heading', label: { fa: 'عنوان', en: 'Heading' } },
    { type: 'number' as const, name: 'maxItems', label: { fa: 'تعداد', en: 'Max' }, min: 1, max: 12 },
    { type: 'boolean' as const, name: 'showCategories', label: { fa: 'دسته‌ها', en: 'Categories' } },
    {
      type: 'select' as const,
      name: 'defaultMode',
      label: { fa: 'حالت', en: 'Mode' },
      options: [
        { value: 'appointments', label: { fa: 'نوبت', en: 'Appointments' } },
        { value: 'classes', label: { fa: 'کلاس', en: 'Classes' } },
      ],
    },
  ];
  const ok = validateBlockSettings(schema, {
    heading: '  منوی ویژه  ',
    maxItems: 6,
    showCategories: true,
    defaultMode: 'classes',
  });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, {
    heading: 'منوی ویژه',
    maxItems: 6,
    showCategories: true,
    defaultMode: 'classes',
  });

  const badRange = validateBlockSettings(schema, { maxItems: 50 });
  assert.equal(badRange.ok, false);
  assert.match(badRange.errors[0]!, /<= 12/);

  const badSelect = validateBlockSettings(schema, { defaultMode: 'unknown' });
  assert.equal(badSelect.ok, false);

  const badKey = validateBlockSettings(schema, { extra: 1 });
  assert.equal(badKey.ok, false);
});
