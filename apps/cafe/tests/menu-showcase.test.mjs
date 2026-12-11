import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { Miniflare, Log, LogLevel, convertV4MiniflareOptions } from 'miniflare';

// Menu showcase on the Worker and D1: which items the public menu features, their order, limits and who may change them.
const calls = [];
const outboundService = async request => {
  const url = new URL(request.url);
  if (url.hostname !== 'api.telegram.org') return new Response('blocked', { status: 502 });
  const method = url.pathname.split('/').pop();
  calls.push({ method, body: await request.json() });
  return Response.json({ ok: true, result: method === 'getMe' ? { username: 'test_cafe_bot' } : true });
};
const SECRET = 'test-session-secret-with-at-least-32-characters';
const TOKEN = '123456:test-token';
const bundle = await build({ entryPoints: ['src/server.ts'], bundle: true, format: 'esm', platform: 'browser', loader: { '.sql': 'text' }, write: false });
const mf = new Miniflare(convertV4MiniflareOptions({
  log: new Log(LogLevel.NONE), modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-01',
  d1Databases: { DB: 'showcase-cafe' }, kvNamespaces: ['KV'], outboundService,
  bindings: { ADMIN_PASSWORD: 'test-admin-password', PANEL_PASSWORD: 'test-panel-password', SESSION_SECRET: SECRET, CAFE_DEV_PROXY: 'true' }
}));
let checks = 0;
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
const ok = value => { assert.ok(value); checks++; };
const near = (actual, expected) => { assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`); checks++; };
let cookie = '', panelCookie = '';
const request = (path, body, method, host = 'localhost', withCookie = cookie) => mf.dispatchFetch(`http://${host}${path}`, {
  method: method || (body === undefined ? 'GET' : 'POST'),
  headers: { 'Content-Type': 'application/json', Cookie: withCookie },
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});
const admin = (path, body, method) => request(path, body, method);
const panel = (path, body, method) => request(path, body, method, 'panel.localhost', panelCookie);
const visitor = (path, body, method) => request(path, body, method, 'localhost', '');
const json = async response => (await response).json();

try {
  const db = await mf.getD1Database('DB');
  const schema = (await readFile('schema.sql', 'utf8')).replace(/^--.*$/gm, '');
  for (const sql of schema.match(/CREATE TRIGGER[\s\S]*?\nEND;|CREATE TABLE[\s\S]*?;|INSERT[\s\S]*?;/g)) await db.prepare(sql).run();
  // Open all day, so public orders and pickup slots work whenever the test runs.
  const allDay = JSON.stringify(Object.fromEntries(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => [day, { open: '00:00', close: '23:59', closed: false }])));
  await db.prepare("UPDATE settings SET open_hours = ?, time_zone = 'UTC', telegram_bot_token = '', telegram_chat_id = '', notify_sales = 0, notify_low_stock = 0 WHERE id = 'cafe_config'").bind(allDay).run();
  cookie = (await visitor('/api/auth/login', { password: 'test-admin-password' })).headers.get('set-cookie').split(';')[0];
  panelCookie = (await request('/api/auth/login', { password: 'test-panel-password' }, 'POST', 'panel.localhost', '')).headers.get('set-cookie').split(';')[0];
  const stock = async id => Number(Number((await db.prepare('SELECT quantity FROM stock_items WHERE id = ?').bind(id).first()).quantity).toFixed(6));

  let menu = (await json(visitor('/api/menu'))).data;
  const all = menu.flatMap(c => c.items);
  ok(all.length >= 4);
  check(all.every(i => i.showcaseOrder === 0), true);
  const [a, b, c] = all.map(i => i.id);

  check((await panel('/api/menu/showcase', { ids: [a] }, 'PUT')).status, 403);
  check((await visitor('/api/menu/showcase', { ids: [a] }, 'PUT')).status, 401);
  check((await admin('/api/menu/showcase', { ids: 'nope' }, 'PUT')).status, 400);
  check((await admin('/api/menu/showcase', { ids: [a, a] }, 'PUT')).status, 400);
  check((await admin('/api/menu/showcase', { ids: all.concat(all).slice(0, 13).map((_, i) => `x${i}`) }, 'PUT')).status, 400);
  check((await admin('/api/menu/showcase', { ids: [a, 'missing-item'] }, 'PUT')).status, 409);

  check((await admin('/api/menu/showcase', { ids: [c, a, b] }, 'PUT')).status, 200);
  const featured = async who => (await json(who('/api/menu'))).data.flatMap(cat => cat.items).filter(i => i.showcaseOrder > 0).sort((x, y) => x.showcaseOrder - y.showcaseOrder).map(i => i.id);
  check(await featured(visitor), [c, a, b]);
  check(await featured(panel), [c, a, b]);

  // The list replaces the previous one, and an empty list clears the showcase.
  check((await admin('/api/menu/showcase', { ids: [b] }, 'PUT')).status, 200);
  check(await featured(visitor), [b]);
  // Editing an item leaves it featured.
  check((await admin(`/api/menu/items/${b}`, { name: 'Renamed pick' }, 'PUT')).status, 200);
  check(await featured(visitor), [b]);
  check((await admin('/api/menu/showcase', { ids: [] }, 'PUT')).status, 200);
  check(await featured(visitor), []);

  // A private category's items never reach the public menu, featured or not.
  check((await admin('/api/menu/categories', { id: 'cat-staff', name: 'Staff only', isPrivate: true })).status, 200);
  check((await admin('/api/menu/items', { item: { id: 'item-staff', categoryId: 'cat-staff', name: 'Staff lunch', basePrice: 1, isInStock: true }, variants: [] })).status, 200);
  check((await admin('/api/menu/showcase', { ids: ['item-staff', a] }, 'PUT')).status, 200);
  check(await featured(visitor), [a]);
  check(await featured(admin), ['item-staff', a]);

  console.log(`Passed ${checks} menu showcase assertions.`);
} finally {
  await mf.dispose();
}
