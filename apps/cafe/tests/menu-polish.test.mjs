import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { Miniflare, Log, LogLevel, convertV4MiniflareOptions } from 'miniflare';
import {
  canvasHasAlpha,
  encodeFormatForAlpha
} from '../src/utils/imagePrepare.ts';
import {
  courseFromCategoryIcon,
  DEFAULT_TAGLINE,
  matchesPublicMenuFilters,
  resolveTagline
} from '../src/utils/menuFilters.ts';
import {
  NOTE_PRESETS,
  formatOptionDelta,
  tableFromSearch
} from '../src/utils/menuExperience.ts';

let checks = 0;
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
const ok = value => { assert.ok(value); checks++; };

// --- Image alpha encoding -------------------------------------------------
check(canvasHasAlpha(Uint8ClampedArray.from([255, 0, 0, 255, 0, 255, 0, 255])), false);
check(canvasHasAlpha(Uint8ClampedArray.from([255, 0, 0, 255, 0, 255, 0, 128])), true);
check(canvasHasAlpha(Uint8ClampedArray.from([0, 0, 0, 0])), true);
check(encodeFormatForAlpha(true), { mime: 'image/png' });
check(encodeFormatForAlpha(false), { mime: 'image/webp', quality: 0.82 });
ok(!(await readFile('src/components/ImageUpload.tsx', 'utf8')).includes("toDataURL('image/webp', 0.82)"));
ok((await readFile('src/components/ImageUpload.tsx', 'utf8')).includes('encodeFormatForAlpha'));

// --- Tagline --------------------------------------------------------------
check(resolveTagline(''), DEFAULT_TAGLINE);
check(resolveTagline('   '), DEFAULT_TAGLINE);
check(resolveTagline(null), DEFAULT_TAGLINE);
check(resolveTagline(undefined), DEFAULT_TAGLINE);
check(resolveTagline('  Pour-overs & pastry  '), 'Pour-overs & pastry');

// --- Course + filters -----------------------------------------------------
check(courseFromCategoryIcon('Coffee'), 'drink');
check(courseFromCategoryIcon('Leaf'), 'drink');
check(courseFromCategoryIcon('GlassWater'), 'drink');
check(courseFromCategoryIcon('Cake'), 'food');
check(courseFromCategoryIcon('Utensils'), 'food');
check(courseFromCategoryIcon(null), 'drink');

const latte = { name: 'Latte', description: 'Milk coffee', badge: '', dietaryLabels: 'vegetarian', allergens: 'milk', isInStock: true, categoryIcon: 'Coffee' };
const toast = { name: 'Avocado toast', description: 'Brunch', badge: 'New', dietaryLabels: 'vegan', allergens: '', isInStock: true, categoryIcon: 'Utensils' };
const sold = { ...latte, name: 'Sold latte', isInStock: false };

ok(matchesPublicMenuFilters(latte, { course: 'drink' }));
ok(!matchesPublicMenuFilters(latte, { course: 'food' }));
ok(matchesPublicMenuFilters(toast, { course: 'food' }));
ok(matchesPublicMenuFilters(latte, { dietary: 'vegetarian' }));
ok(!matchesPublicMenuFilters(latte, { dietary: 'vegan' }));
ok(!matchesPublicMenuFilters(latte, { allergen: 'milk' }));
ok(!matchesPublicMenuFilters(toast, { allergen: 'milk' })); // empty allergen labels are unconfirmed, so hidden
ok(matchesPublicMenuFilters({ ...toast, allergens: 'egg' }, { allergen: 'milk' }));
ok(!matchesPublicMenuFilters({ ...toast, allergens: 'unknown' }, { allergen: 'milk' }));
ok(!matchesPublicMenuFilters(sold, { onlyInStock: true }));
ok(matchesPublicMenuFilters(latte, { query: 'latte' }));
ok(!matchesPublicMenuFilters(latte, { query: 'matcha' }));

// --- Menu experience helpers ----------------------------------------------
check(tableFromSearch('?table=04'), '04');
check(tableFromSearch('?lang=fa&table=12A'), '12A');
check(tableFromSearch('?lang=fa'), '');
check(formatOptionDelta(0, n => `$${n}`), '');
check(formatOptionDelta(1.5, n => `$${n}`), '+$1.5');
check(formatOptionDelta(-0.5, n => `$${n}`), '−$0.5');
ok(NOTE_PRESETS.includes('Extra hot'));
ok(NOTE_PRESETS.includes('To go'));

// --- Settings API persists tagline ----------------------------------------
const SECRET = 'test-session-secret-with-at-least-32-characters';
const bundle = await build({ entryPoints: ['src/server.ts'], bundle: true, format: 'esm', platform: 'browser', loader: { '.sql': 'text' }, write: false });
const mf = new Miniflare(convertV4MiniflareOptions({
  log: new Log(LogLevel.NONE), modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-01',
  d1Databases: { DB: 'polish-cafe' }, kvNamespaces: ['KV'],
  bindings: { ADMIN_PASSWORD: 'test-admin-password', PANEL_PASSWORD: 'test-panel-password', SESSION_SECRET: SECRET, CAFE_DEV_PROXY: 'true' }
}));

const request = (path, body, method = body === undefined ? 'GET' : 'PUT', cookie = '') => mf.dispatchFetch(`http://localhost${path}`, {
  method,
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});
const json = async response => ({ status: response.status, body: await response.json() });
const login = async () => (await request('/api/auth/login', { password: 'test-admin-password' }, 'POST')).headers.get('set-cookie').split(';')[0];

const cookie = await login();
const before = await json(await request('/api/settings'));
check(before.status, 200);
ok('tagline' in before.body.data || before.body.data.tagline === undefined || before.body.data.tagline === '');

const saved = await json(await request('/api/settings', {
  ...before.body.data,
  tagline: '  Small batch. Big cups.  '
}, 'PUT', cookie));
check(saved.status, 200);
check(saved.body.data.tagline, 'Small batch. Big cups.');

const publicView = await json(await request('/api/settings'));
check(publicView.body.data.tagline, 'Small batch. Big cups.');

const cleared = await json(await request('/api/settings', { ...saved.body.data, tagline: '   ' }, 'PUT', cookie));
check(cleared.body.data.tagline, '');

const withShout = await json(await request('/api/settings', {
  ...cleared.body.data,
  shoutOut: '  Cortado flight tonight  '
}, 'PUT', cookie));
check(withShout.status, 200);
check(withShout.body.data.shoutOut, 'Cortado flight tonight');

const publicAfter = await json(await request('/api/settings'));
check(publicAfter.body.data.shoutOut, 'Cortado flight tonight');

const menu = await json(await request('/api/menu'));
check(menu.status, 200);
ok(Array.isArray(menu.body.data));
for (const category of menu.body.data) {
  for (const item of category.items || []) {
    ok('fewLeft' in item);
  }
}

console.log(`menu-polish: ${checks} checks passed`);
await mf.dispose();
