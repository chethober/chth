import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { Miniflare, Log, LogLevel, convertV4MiniflareOptions } from 'miniflare';

// Release 1.5.0: admin MCP — staff AI agents connect at POST /mcp on the admin host with tokens from Admin → Settings → AI agents.
const SECRET = 'test-session-secret-with-at-least-32-characters';

const bundle = await build({ entryPoints: ['src/server.ts'], bundle: true, format: 'esm', platform: 'browser', loader: { '.sql': 'text' }, write: false });
const mf = new Miniflare(convertV4MiniflareOptions({
  log: new Log(LogLevel.NONE), modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-01',
  d1Databases: { DB: 'chth-mcp-cafe' }, kvNamespaces: ['KV'],
  bindings: {
    ADMIN_PASSWORD: 'test-admin-password', PANEL_PASSWORD: 'test-panel-password', SESSION_SECRET: SECRET, CAFE_DEV_PROXY: 'true'
  }
}));
let checks = 0;
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
const ok = value => { assert.ok(value); checks++; };
let adminCookie = '', panelCookie = '';
const request = (path, body, method, host = 'admin.localhost', cookie = '') => mf.dispatchFetch(`http://${host}${path}`, {
  method: method || (body === undefined ? 'GET' : 'POST'), redirect: 'manual',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});
const admin = (path, body, method) => request(path, body, method, 'admin.localhost', adminCookie);
const panel = (path, body, method) => request(path, body, method, 'panel.localhost', panelCookie);
const visitor = (path, body, method) => request(path, body, method, 'localhost');
const json = async response => (await response).json();
const cookiesOf = response => response.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');

const mcp = (body, token, { host = 'admin.localhost', method = 'POST', headers = {}, path = '/mcp' } = {}) => mf.dispatchFetch(`http://${host}${path}`, {
  method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
  ...(method === 'POST' ? { body: JSON.stringify(body) } : {})
});
let rpcId = 0;
const rpc = async (token, method, params, host = 'admin.localhost') => (await mcp({ jsonrpc: '2.0', id: ++rpcId, method, params }, token, { host })).json();
const callTool = async (token, name, args = {}) => {
  const reply = await rpc(token, 'tools/call', { name, arguments: args });
  if (reply.error) return { rpcError: reply.error };
  return { isError: reply.result.isError, data: (() => { try { return JSON.parse(reply.result.content[0].text); } catch { return reply.result.content[0].text; } })() };
};
const makeToken = async (body = {}) => (await json(admin('/api/admin/mcp', body))).data;

try {
  const db = await mf.getD1Database('DB');
  const schema = (await readFile('schema.sql', 'utf8')).replace(/^--.*$/gm, '');
  for (const sql of schema.match(/CREATE TRIGGER[\s\S]*?\nEND;|CREATE TABLE[\s\S]*?;|INSERT[\s\S]*?;/g)) await db.prepare(sql).run();
  const allDay = JSON.stringify(Object.fromEntries(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => [day, { open: '00:00', close: '23:59', closed: false }])));
  await db.prepare("UPDATE settings SET open_hours = ?, time_zone = 'UTC', telegram_bot_token = '', telegram_chat_id = '', notify_sales = 0, notify_low_stock = 0 WHERE id = 'cafe_config'").bind(allDay).run();
  adminCookie = cookiesOf(await request('/api/auth/login', { password: 'test-admin-password' }, 'POST', 'admin.localhost'));
  panelCookie = cookiesOf(await request('/api/auth/login', { password: 'test-panel-password' }, 'POST', 'panel.localhost'));
  const menu = (await json(visitor('/api/menu'))).data;
  const allItems = menu.flatMap(category => category.items);
  const plain = allItems.find(item => item.isInStock && (!item.variants || item.variants.length === 0)) || allItems.find(item => item.isInStock);
  ok(plain);

  // Public and panel hosts do not serve MCP; customer grant API is gone.
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, undefined, { host: 'localhost' })).status, 404);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, undefined, { host: 'panel.localhost' })).status, 404);
  check((await visitor('/api/public/me/mcp')).status, 404);
  check((await visitor('/api/public/me/mcp', {})).status, 404);
  check((await panel('/api/admin/mcp')).status, 403);

  // Unauthenticated grant API
  check((await request('/api/admin/mcp', undefined, 'GET', 'admin.localhost')).status, 401);
  check((await request('/api/admin/mcp', {}, 'POST', 'admin.localhost')).status, 401);

  const listedEmpty = (await json(admin('/api/admin/mcp'))).data;
  check([listedEmpty.enabled, listedEmpty.endpoint, listedEmpty.grants], [true, 'http://admin.localhost/mcp', []]);

  check((await admin('/api/admin/mcp', { access: 'admin' })).status, 400);
  check((await admin('/api/admin/mcp', { expiresInDays: 0 })).status, 400);
  check((await admin('/api/admin/mcp', { expiresInDays: 400 })).status, 400);

  const reader = await makeToken({ label: 'Cursor (read)', access: 'read' });
  ok(/^amcp_[A-Za-z0-9_-]{43}$/.test(reader.token));
  check([reader.access, reader.label, reader.endpoint, reader.expired], ['read', 'Cursor (read)', 'http://admin.localhost/mcp', false]);
  const writer = await makeToken({ label: 'Cursor (write)', access: 'write', expiresInDays: 30 });
  check(writer.access, 'write');

  const listed = (await json(admin('/api/admin/mcp'))).data;
  check([listed.enabled, listed.endpoint, listed.grants.length], [true, 'http://admin.localhost/mcp', 2]);

  const stored = await db.prepare('SELECT token_hash, token_prefix, can_write, origin FROM admin_mcp_grants WHERE id = ?').bind(writer.id).first();
  ok(stored.token_hash && stored.token_prefix && stored.can_write === 1 && stored.origin === 'http://admin.localhost');

  // Auth failures
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' })).status, 401);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, `amcp_${'A'.repeat(43)}`)).status, 401);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, 'not-a-token')).headers.get('WWW-Authenticate'), 'Bearer realm="chth-cafe-admin-mcp"');

  // Protocol
  check((await mcp({ jsonrpc: '2.0', method: 'notifications/initialized' }, reader.token)).status, 202);
  check((await mcp('not an object', reader.token)).status, 200);
  const parse = await mf.dispatchFetch('http://admin.localhost/mcp', { method: 'POST', headers: { Authorization: `Bearer ${reader.token}` }, body: '{oops' });
  check(parse.status, 400);
  check((await mcp(undefined, reader.token, { method: 'GET' })).status, 405);
  const batch = await (await mcp([{ jsonrpc: '2.0', id: 'a', method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 'b', method: 'ping' }], reader.token)).json();
  check(batch.map(r => r.result), [{}, {}]);
  const foreign = await mf.dispatchFetch('http://admin.localhost/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', Authorization: `Bearer ${reader.token}` }, body: '{}' });
  check(foreign.status, 403);

  const init = await rpc(reader.token, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  check(init.result.serverInfo.name, 'chth-cafe-admin');
  const tools = await rpc(reader.token, 'tools/list');
  const toolNames = tools.result.tools.map(t => t.name).sort();
  ok(toolNames.includes('get_cafe_info'));
  ok(toolNames.includes('list_orders'));
  ok(!toolNames.includes('update_order_status')); // read token
  ok(!toolNames.includes('place_order'));
  ok(!toolNames.includes('get_profile'));

  const writerTools = await rpc(writer.token, 'tools/list');
  ok(writerTools.result.tools.some(t => t.name === 'update_order_status'));
  ok(writerTools.result.tools.some(t => t.name === 'set_item_stock'));

  const info = await callTool(reader.token, 'get_cafe_info');
  ok(info.data.name && info.data.currency !== undefined);

  const adminMenu = await callTool(reader.token, 'get_menu');
  ok(Array.isArray(adminMenu.data.categories));

  // Place a public order then manage it via admin MCP
  const placedRes = await visitor('/api/orders', {
    id: `public-${crypto.randomUUID()}`,
    items: [{ menuItemId: plain.id, itemName: plain.name, quantity: 1, unitPrice: Number(plain.basePrice), variants: [] }],
    orderType: 'takeout', paymentMethod: 'cash', customerName: 'MCP Guest'
  });
  const placed = await placedRes.json();
  if (!placed.data?.id) throw new Error(`order failed ${placedRes.status}: ${JSON.stringify(placed)}`);
  ok(placed.data?.id);
  const orders = await callTool(reader.token, 'list_orders', { limit: 5 });
  ok(orders.data.orders.some(o => o.id === placed.data.id));
  const detail = await callTool(reader.token, 'get_order', { order: placed.data.orderNumber || placed.data.id });
  check(detail.data.id, placed.data.id);

  const denied = await callTool(reader.token, 'update_order_status', { orderId: placed.data.id, status: 'preparing' });
  ok(denied.rpcError || denied.isError);

  const advanced = await callTool(writer.token, 'update_order_status', { orderId: placed.data.id, status: 'preparing' });
  check(advanced.isError, false);

  const stockFlip = await callTool(writer.token, 'set_item_stock', { menuItemId: plain.id, inStock: false });
  check(stockFlip.isError, false);
  await callTool(writer.token, 'set_item_stock', { menuItemId: plain.id, inStock: true });

  const stock = await callTool(reader.token, 'list_stock');
  ok(Array.isArray(stock.data.items));
  const customers = await callTool(reader.token, 'list_customers');
  ok(Array.isArray(customers.data.customers));
  const analytics = await callTool(reader.token, 'get_analytics');
  ok(analytics.data !== undefined);

  // Rate limits
  await db.prepare("DELETE FROM mcp_rate_limits WHERE key LIKE 'grant:%'").run();
  const statuses = [];
  for (let i = 0; i < 62; i++) statuses.push((await mcp({ jsonrpc: '2.0', id: i, method: 'ping' }, reader.token)).status);
  ok(statuses.filter(s => s === 429).length >= 1);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, writer.token)).status, 200);

  await db.prepare('DELETE FROM mcp_rate_limits').run();
  const bads = [];
  for (let i = 0; i < 22; i++) bads.push((await mcp({ jsonrpc: '2.0', id: i, method: 'ping' }, `amcp_${'B'.repeat(43)}`)).status);
  ok(bads.filter(s => s === 429).length >= 1);
  await db.prepare('DELETE FROM mcp_rate_limits').run();

  // Revoke / expiry / origin bind
  check((await admin(`/api/admin/mcp/${writer.id}/revoke`, {})).status, 200);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, writer.token)).status, 401);
  check((await admin(`/api/admin/mcp/${writer.id}/revoke`, {})).status, 404);

  await db.prepare('UPDATE admin_mcp_grants SET expires_at = ? WHERE id = ?').bind(new Date(Date.now() - 1000).toISOString(), reader.id).run();
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, reader.token)).status, 401);

  const fresh = await makeToken({ label: 'bound' });
  await db.prepare('UPDATE admin_mcp_grants SET origin = ? WHERE id = ?').bind('https://other.example', fresh.id).run();
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, fresh.token)).status, 401);
  await db.prepare('UPDATE admin_mcp_grants SET origin = ? WHERE id = ?').bind('http://admin.localhost', fresh.id).run();
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, fresh.token)).status, 200);

  for (let i = 0; i < 8; i++) check((await admin('/api/admin/mcp', { label: `t${i}` })).status, 200);
  // already have fresh + previous revoked/expired; fill to max
  const active = (await json(admin('/api/admin/mcp'))).data.grants.filter(g => !g.expired).length;
  for (let i = active; i < 10; i++) check((await admin('/api/admin/mcp', { label: `fill${i}` })).status, 200);
  check((await admin('/api/admin/mcp', { label: 'one too many' })).status, 409);

  // Path-workspace form
  const pathMf = new Miniflare(convertV4MiniflareOptions({
    log: new Log(LogLevel.NONE), modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-01',
    d1Databases: { DB: 'chth-mcp-path' }, kvNamespaces: ['KV'],
    bindings: {
      ADMIN_PASSWORD: 'test-admin-password', PANEL_PASSWORD: 'test-panel-password', SESSION_SECRET: SECRET,
      CAFE_DEV_PROXY: 'true', CAFE_WORKSPACE_PATHS: 'true'
    }
  }));
  try {
    const pathDb = await pathMf.getD1Database('DB');
    for (const sql of schema.match(/CREATE TRIGGER[\s\S]*?\nEND;|CREATE TABLE[\s\S]*?;|INSERT[\s\S]*?;/g)) await pathDb.prepare(sql).run();
    await pathDb.prepare("UPDATE settings SET open_hours = ?, time_zone = 'UTC' WHERE id = 'cafe_config'").bind(allDay).run();
    const pathAdminCookie = cookiesOf(await pathMf.dispatchFetch('http://localhost/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'test-admin-password' })
    }));
    const grantRes = await pathMf.dispatchFetch('http://localhost/api/admin/mcp', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: pathAdminCookie }, body: JSON.stringify({ label: 'path' })
    });
    const grant = (await grantRes.json()).data;
    check(grant.endpoint, 'http://localhost/admin/mcp');
    check((await pathMf.dispatchFetch('http://localhost/mcp', { method: 'POST', headers: { Authorization: `Bearer ${grant.token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) })).status, 404);
    check((await pathMf.dispatchFetch('http://localhost/admin/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${grant.token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) })).status, 200);
  } finally {
    await pathMf.dispose();
  }

  // CAFE_MCP=off
  const off = new Miniflare(convertV4MiniflareOptions({
    log: new Log(LogLevel.NONE), modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-01',
    d1Databases: { DB: 'chth-mcp-off' }, kvNamespaces: ['KV'],
    bindings: { ADMIN_PASSWORD: 'test-admin-password', PANEL_PASSWORD: 'test-panel-password', SESSION_SECRET: SECRET, CAFE_MCP: 'off' }
  }));
  try {
    check((await off.dispatchFetch('http://admin.localhost/mcp', { method: 'POST', body: '{}' })).status, 404);
    const offCookie = cookiesOf(await off.dispatchFetch('http://admin.localhost/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'test-admin-password' })
    }));
    const offList = await (await off.dispatchFetch('http://admin.localhost/api/admin/mcp', { headers: { Cookie: offCookie } })).json();
    check(offList.data.enabled, false);
  } finally {
    await off.dispose();
  }

  console.log(`Passed ${checks} MCP assertions.`);
} finally {
  await mf.dispose();
}
