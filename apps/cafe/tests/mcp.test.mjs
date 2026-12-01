import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { Miniflare, Log, LogLevel, convertV4MiniflareOptions } from 'miniflare';
import { pkceChallenge, signIdToken } from '../src/chth-kit/auth-protocol.js';

// Release 1.4: customers connect their own AI agents to the café over MCP (POST /mcp) with a token made under their account.
// CHTH ID is mocked: it signs id_tokens with a throwaway Ed25519 key that the Worker is told to trust.
const ID = 'https://id.test';
const SECRET = 'test-session-secret-with-at-least-32-characters';
const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const privateJwk = { ...(await crypto.subtle.exportKey('jwk', pair.privateKey)), kid: 'test-key' };
const publicJwk = { kty: 'OKP', crv: 'Ed25519', x: privateJwk.x, kid: 'test-key' };

const idCalls = [];
let nextClaims = {};
let authorize = null;
let optinMode = 'ok';
let pollAnswer = { status: 'pending' };
let ticketsLeft = 0;
const outboundService = async request => {
  const url = new URL(request.url);
  if (url.origin !== ID) return new Response('blocked', { status: 502 });
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  const call = { path: url.pathname, body, auth: request.headers.get('Authorization') };
  idCalls.push(call);
  switch (url.pathname) {
    case '/oauth/token': {
      assert.equal(body.grant_type, 'authorization_code');
      assert.equal(await pkceChallenge(body.code_verifier), authorize.challenge);
      const now = Math.floor(Date.now() / 1000);
      const claims = { iss: ID, aud: 'http://localhost', iat: now, exp: now + 300, nonce: authorize.nonce, locale: 'en', picture: '', telegram_linked: false, ...nextClaims };
      ticketsLeft = 1;
      return Response.json({ id_token: await signIdToken(privateJwk, claims), token_type: 'id_token', expires_in: 300, optin_ticket: 'otk_testticket0123456789abcdef' });
    }
    case '/api/cafe-optin':
      if (!ticketsLeft) return Response.json({ error: 'invalid_ticket' }, { status: 400 });
      if (optinMode === 'needs_telegram') return Response.json({ status: 'needs_telegram', deep_link: 'https://t.me/chththcbot?start=optin_abc', poll_url: `${ID}/api/cafe-optin/poll?id=req_1&p=secret` });
      ticketsLeft = 0;
      return Response.json({ status: 'ok', notify_token: `cnt_${'m'.repeat(24)}` });
    case '/api/cafe-optin/poll':
      return Response.json(pollAnswer);
    case '/api/cafe-optout':
      return Response.json({ ok: true });
    case '/api/cafe-order-link':
      return Response.json({ deep_link: `https://t.me/chththcbot?start=ord_${'g'.repeat(24)}`, token: `ord_${'g'.repeat(24)}` });
    case '/api/cafe-notify':
      return Response.json({ ok: true, queued: true });
    default:
      return new Response('not found', { status: 404 });
  }
};

const bundle = await build({ entryPoints: ['src/server.ts'], bundle: true, format: 'esm', platform: 'browser', loader: { '.sql': 'text' }, write: false });
const mf = new Miniflare(convertV4MiniflareOptions({
  log: new Log(LogLevel.NONE), modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-01',
  d1Databases: { DB: 'chth-mcp-cafe' }, kvNamespaces: ['KV'], outboundService,
  bindings: {
    ADMIN_PASSWORD: 'test-admin-password', PANEL_PASSWORD: 'test-panel-password', SESSION_SECRET: SECRET, CAFE_DEV_PROXY: 'true',
    CHTH_ID_ORIGIN: ID, CHTH_ID_PUBLIC_KEYS: JSON.stringify([publicJwk])
  }
}));
let checks = 0;
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
const ok = value => { assert.ok(value); checks++; };
let adminCookie = '', panelCookie = '';
const request = (path, body, method, host = 'localhost', cookie = '') => mf.dispatchFetch(`http://${host}${path}`, {
  method: method || (body === undefined ? 'GET' : 'POST'), redirect: 'manual',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});
const admin = (path, body, method) => request(path, body, method, 'localhost', adminCookie);
const panel = (path, body, method) => request(path, body, method, 'panel.localhost', panelCookie);
const visitor = (path, body, method) => request(path, body, method);
const json = async response => (await response).json();
const cookiesOf = response => response.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');

/** Walks the browser's route: our /start, CHTH ID, our /callback. Resolves to the callback response and the customer cookie. */
async function signIn(claims, { returnTo = '/', tamperState = false } = {}) {
  const start = await request(`/api/auth/chth/start?return=${encodeURIComponent(returnTo)}&lang=fa`);
  check(start.status, 302);
  const location = new URL(start.headers.get('location'));
  check(location.origin, ID);
  authorize = { state: location.searchParams.get('state'), nonce: location.searchParams.get('nonce'), challenge: location.searchParams.get('code_challenge'), params: location.searchParams };
  nextClaims = claims;
  const flow = cookiesOf(start);
  const callback = await request(`/api/auth/chth/callback?code=abc&state=${tamperState ? 'other' : authorize.state}`, undefined, 'GET', 'localhost', flow);
  return { callback, cookie: cookiesOf(callback).split('; ').filter(c => c.startsWith('cafe_customer_session=')).join('; ') };
}
const waitFor = async (predicate, what) => {
  for (let i = 0; i < 40; i++) { if (predicate()) return; await new Promise(resolve => setTimeout(resolve, 25)); }
  assert.fail(`Timed out waiting for ${what}`);
};

const mcp = (body, token, { host = 'localhost', method = 'POST', headers = {} } = {}) => mf.dispatchFetch(`http://${host}/mcp`, {
  method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
  ...(method === 'POST' ? { body: JSON.stringify(body) } : {})
});
let rpcId = 0;
const rpc = async (token, method, params) => (await mcp({ jsonrpc: '2.0', id: ++rpcId, method, params }, token)).json();
const callTool = async (token, name, args = {}) => {
  const reply = await rpc(token, 'tools/call', { name, arguments: args });
  if (reply.error) return { rpcError: reply.error };
  return { isError: reply.result.isError, data: (() => { try { return JSON.parse(reply.result.content[0].text); } catch { return reply.result.content[0].text; } })() };
};
const me = cookie => request('/api/public/me/mcp', undefined, 'GET', 'localhost', cookie);
const makeToken = async (cookie, body) => (await json(request('/api/public/me/mcp', body, 'POST', 'localhost', cookie))).data;

try {
  const db = await mf.getD1Database('DB');
  const schema = (await readFile('schema.sql', 'utf8')).replace(/^--.*$/gm, '');
  for (const sql of schema.match(/CREATE TRIGGER[\s\S]*?\nEND;|CREATE TABLE[\s\S]*?;|INSERT[\s\S]*?;/g)) await db.prepare(sql).run();
  const allDay = JSON.stringify(Object.fromEntries(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => [day, { open: '00:00', close: '23:59', closed: false }])));
  await db.prepare("UPDATE settings SET open_hours = ?, time_zone = 'UTC', telegram_bot_token = '', telegram_chat_id = '', notify_sales = 0, notify_low_stock = 0 WHERE id = 'cafe_config'").bind(allDay).run();
  adminCookie = cookiesOf(await request('/api/auth/login', { password: 'test-admin-password' }));
  panelCookie = cookiesOf(await request('/api/auth/login', { password: 'test-panel-password' }, 'POST', 'panel.localhost'));
  const menu = (await json(visitor('/api/menu'))).data;
  const allItems = menu.flatMap(category => category.items);
  const plain = allItems.find(item => item.isInStock && item.variants.length === 0);
  const optioned = allItems.find(item => item.isInStock && item.variants.length > 0);
  ok(plain && optioned);
  const groupsOf = item => [...new Set(item.variants.map(v => v.groupName))];
  const firstChoices = item => groupsOf(item).map(group => item.variants.find(v => v.groupName === group));

  // --- Without a token, or with a wrong one, nothing is served; the staff hosts never serve the endpoint.
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' })).status, 401);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, `cmcp_${'A'.repeat(43)}`)).status, 401);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, 'not-a-token')).headers.get('WWW-Authenticate'), 'Bearer realm="chth-cafe-mcp"');
  check((await mcp({}, '', { host: 'panel.localhost' })).status, 404);
  check((await mcp({}, '', { host: 'admin.localhost' })).status, 404);
  check((await json(visitor('/api/public/me/mcp'))).data, { enabled: true, signedIn: false });
  check((await visitor('/api/public/me/mcp', { access: 'write' })).status, 401);
  check((await visitor('/api/public/me/mcp/mcp-x/revoke', {})).status, 401);

  // --- A signed-in customer makes tokens under their account: shown once, kept only as a hash, listed without the secret.
  let result = await signIn({ sub: 'usr_alice', name: 'Alice' });
  const alice = result.cookie;
  result = await signIn({ sub: 'usr_bob', name: 'Bob' });
  const bob = result.cookie;
  check((await request('/api/public/me/mcp', { access: 'admin' }, 'POST', 'localhost', alice)).status, 400);
  check((await request('/api/public/me/mcp', { expiresInDays: 0 }, 'POST', 'localhost', alice)).status, 400);
  check((await request('/api/public/me/mcp', { expiresInDays: 400 }, 'POST', 'localhost', alice)).status, 400);
  const cross = await mf.dispatchFetch('http://localhost/api/public/me/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', Cookie: alice }, body: '{}' });
  check(cross.status, 403);
  const reader = await makeToken(alice, { label: 'Cursor (read)', access: 'read', expiresInDays: 30 });
  ok(/^cmcp_[A-Za-z0-9_-]{43}$/.test(reader.token));
  check([reader.access, reader.label, reader.endpoint, reader.expired], ['read', 'Cursor (read)', 'http://localhost/mcp', false]);
  const writer = await makeToken(alice, { label: 'Cursor', access: 'write' });
  check(writer.access, 'write');
  const listed = (await json(me(alice))).data;
  check([listed.enabled, listed.signedIn, listed.endpoint, listed.grants.length], [true, true, 'http://localhost/mcp', 2]);
  check(JSON.stringify(listed).includes(writer.token), false);
  check(JSON.stringify(listed).includes(writer.token.slice(5)), false);
  const stored = await db.prepare('SELECT token_hash, token_prefix, can_write, origin FROM customer_mcp_grants WHERE id = ?').bind(writer.id).first();
  check([stored.token_hash.length, stored.token_hash.includes(writer.token.slice(5)), stored.can_write, stored.origin], [64, false, 1, 'http://localhost']);
  check((await json(me(bob))).data.grants, []);
  const bobToken = await makeToken(bob, { label: 'Bob', access: 'write' });

  // --- A token is not a sign-in for anything else.
  const asHeader = await mf.dispatchFetch('http://localhost/api/public/me', { headers: { Authorization: `Bearer ${writer.token}` } });
  check((await asHeader.json()).data.signedIn, false);
  check((await mf.dispatchFetch('http://localhost/api/orders', { headers: { Authorization: `Bearer ${writer.token}` } })).status, 401);

  // --- Protocol basics.
  const init = await rpc(reader.token, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  check([init.result.protocolVersion, init.result.serverInfo.name, init.result.capabilities], ['2025-06-18', 'chth-cafe', { tools: { listChanged: false } }]);
  check((await rpc(reader.token, 'initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-06-18');
  const notified = await mcp({ jsonrpc: '2.0', method: 'notifications/initialized' }, reader.token);
  check([notified.status, await notified.text()], [202, '']);
  check((await rpc(reader.token, 'ping')).result, {});
  check((await rpc(reader.token, 'resources/list')).error.code, -32601);
  check((await mcp('not an object', reader.token)).status, 200);
  const parse = await mf.dispatchFetch('http://localhost/mcp', { method: 'POST', headers: { Authorization: `Bearer ${reader.token}` }, body: '{oops' });
  check([parse.status, (await parse.json()).error.code], [400, -32700]);
  const get = await mcp(undefined, reader.token, { method: 'GET' });
  check([get.status, get.headers.get('Allow')], [405, 'POST']);
  const batch = await (await mcp([{ jsonrpc: '2.0', id: 'a', method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 'b', method: 'ping' }], reader.token)).json();
  check(batch.map(reply => reply.id), ['a', 'b']);
  const foreign = await mf.dispatchFetch('http://localhost/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', Authorization: `Bearer ${reader.token}` }, body: '{}' });
  check(foreign.status, 403);

  // --- The tool list follows the token's access.
  const readTools = (await rpc(reader.token, 'tools/list')).result.tools;
  const writeTools = (await rpc(writer.token, 'tools/list')).result.tools;
  check(readTools.map(t => t.name), ['get_cafe_info', 'get_menu', 'get_profile', 'list_orders', 'get_order']);
  check(writeTools.map(t => t.name), ['get_cafe_info', 'get_menu', 'get_profile', 'list_orders', 'get_order', 'place_order']);
  check(readTools.every(t => t.annotations.readOnlyHint && t.inputSchema.type === 'object'), true);
  check(writeTools.at(-1).annotations.readOnlyHint, false);
  check((await callTool(reader.token, 'place_order', { items: [{ menuItemId: plain.id, quantity: 1 }], orderType: 'takeout' })).rpcError.code, -32602);
  check((await callTool(reader.token, 'delete_everything')).rpcError.message, 'Unknown tool.');

  // --- Reads.
  const info = (await callTool(reader.token, 'get_cafe_info')).data;
  check([info.openNow, info.currency, info.paymentMethods], [true, (await json(visitor('/api/settings'))).data.currency, ['cash', 'card']]);
  ok(info.name);
  const seen = (await callTool(reader.token, 'get_menu')).data.categories;
  ok(seen.length);
  const seenItem = seen.flatMap(c => c.items).find(i => i.id === optioned.id);
  check(seenItem.options.map(o => o.group), groupsOf(optioned));
  check(JSON.stringify(seen).includes('profitMargin'), false);
  check((await callTool(reader.token, 'get_menu', { query: plain.name.toLowerCase() })).data.categories.flatMap(c => c.items).some(i => i.id === plain.id), true);
  check((await callTool(reader.token, 'get_menu', { query: 'zzz-nothing-matches' })).data.categories, []);
  const profile = (await callTool(reader.token, 'get_profile')).data;
  check([profile.name, profile.telegramLinked], ['Alice', false]);
  check((await callTool(reader.token, 'list_orders')).data.orders, []);

  // --- Writes follow the café's own ordering rules.
  const order = async (token, args) => callTool(token, 'place_order', args);
  const seeded = (await db.prepare('SELECT COUNT(*) AS n FROM orders').first()).n;
  const bad = await order(writer.token, { items: [{ menuItemId: optioned.id, quantity: 1 }], orderType: 'takeout' });
  check([bad.isError, bad.data], [true, 'Please select an option from each group.']);
  check((await order(writer.token, { items: [{ menuItemId: 'nope', quantity: 1 }], orderType: 'takeout' })).data, 'An item is not on the menu. Call get_menu for current item ids.');
  check((await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 99 }], orderType: 'takeout' })).isError, true);
  check((await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 1 }], orderType: 'delivery' })).isError, true);
  check((await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 1 }], orderType: 'dine_in' })).data, 'Dine-in orders need a table number.');
  check((await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 1 }], orderType: 'takeout', paymentMethod: 'bank_transfer' })).isError, true);
  check((await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 1 }], orderType: 'takeout', pickupAt: '2020-01-01T00:00:00.000Z' })).data, 'Only pickup orders have a pickup time.');
  check((await db.prepare('SELECT COUNT(*) AS n FROM orders').first()).n, seeded);

  const key = `order-${crypto.randomUUID()}`;
  const placed = await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 2 }, { menuItemId: optioned.id, quantity: 1, options: firstChoices(optioned).map(v => v.id) }], orderType: 'takeout', idempotencyKey: key });
  check([placed.isError, placed.data.placed, placed.data.status, placed.data.type, placed.data.paymentMethod], [false, true, 'pending', 'takeout', 'cash']);
  const expectedSubtotal = Number((plain.basePrice * 2 + optioned.basePrice + firstChoices(optioned).reduce((sum, v) => sum + v.priceModifier, 0)).toFixed(2));
  check(placed.data.subtotal, expectedSubtotal);
  const row = await db.prepare('SELECT o.*, c.name AS member FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.id = ?').bind(placed.data.id).first();
  check([row.member, row.customer_name, row.status, row.id.startsWith('public-')], ['Alice', 'Alice', 'pending', true]);
  check((await db.prepare('SELECT COUNT(*) AS n FROM order_items WHERE order_id = ?').bind(row.id).first()).n, 2);
  // A retry with the same key is the same order; the same key from another customer is a different one.
  const again = await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 2 }, { menuItemId: optioned.id, quantity: 1, options: firstChoices(optioned).map(v => v.id) }], orderType: 'takeout', idempotencyKey: key });
  check([again.data.id, again.data.number], [placed.data.id, placed.data.number]);
  check((await db.prepare('SELECT COUNT(*) AS n FROM orders').first()).n, seeded + 1);
  const bobs = await order(bobToken.token, { items: [{ menuItemId: plain.id, quantity: 1 }], orderType: 'dine_in', tableNumber: '4', idempotencyKey: key });
  check([bobs.isError, bobs.data.id === placed.data.id], [false, false]);
  check((await db.prepare('SELECT customer_name FROM orders WHERE id = ?').bind(bobs.data.id).first()).customer_name, 'Table 4');
  check((await db.prepare('SELECT COUNT(*) AS n FROM orders').first()).n, seeded + 2);
  // Reusing a key for a different order is refused by the order's own replay check.
  check((await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 1 }], orderType: 'takeout', idempotencyKey: key })).isError, true);

  // --- Orders are read back only for their own customer, and staff changes show up.
  const mine = (await callTool(writer.token, 'list_orders')).data.orders;
  check([mine.length, mine[0].id, mine[0].items.length], [1, placed.data.id, 2]);
  check((await callTool(writer.token, 'list_orders', { status: 'completed' })).data.orders, []);
  check((await panel(`/api/orders/${placed.data.id}/status`, { status: 'preparing' }, 'PUT')).status, 200);
  const status = (await callTool(reader.token, 'get_order', { order: placed.data.number })).data;
  check([status.id, status.status, status.items.length, status.total], [placed.data.id, 'preparing', 2, placed.data.total]);
  check((await callTool(reader.token, 'get_order', { order: placed.data.number.toLowerCase() })).data.id, placed.data.id);
  check((await callTool(reader.token, 'get_order', { order: bobs.data.id })).data, 'Order not found.');
  check((await callTool(reader.token, 'get_order', { order: bobs.data.number })).isError, true);
  check((await callTool(reader.token, 'get_order', {})).isError, true);
  check((await callTool(bobToken.token, 'list_orders')).data.orders.map(o => o.id), [bobs.data.id]);

  // --- Customers cannot change or cancel orders; the tools do not pretend to.
  check(writeTools.some(t => /cancel|update|modify|edit/.test(t.name)), false);

  // --- The café's rules still bind: closed hours, sold-out items and private categories.
  await db.prepare("UPDATE settings SET open_hours = '{}' WHERE id = 'cafe_config'").run();
  const closed = await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 1 }], orderType: 'takeout' });
  check([closed.isError, /closed/i.test(closed.data)], [true, true]);
  check((await callTool(reader.token, 'get_cafe_info')).data.openNow, false);
  await db.prepare("UPDATE settings SET open_hours = ? WHERE id = 'cafe_config'").bind(allDay).run();
  await db.prepare('UPDATE menu_items SET is_in_stock = 0 WHERE id = ?').bind(plain.id).run();
  check((await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 1 }], orderType: 'takeout' })).isError, true);
  check((await callTool(reader.token, 'get_menu')).data.categories.flatMap(c => c.items).some(i => i.id === plain.id), false);
  check((await callTool(reader.token, 'get_menu', { includeUnavailable: true })).data.categories.flatMap(c => c.items).find(i => i.id === plain.id).inStock, false);
  await db.prepare('UPDATE menu_items SET is_in_stock = 1 WHERE id = ?').bind(plain.id).run();
  const priv = (await json(admin('/api/menu/categories', { name: 'Staff only', icon: 'x', isPrivate: true }))).data;
  const privItem = (await json(admin('/api/menu/items', { categoryId: priv.id, name: 'Staff special', basePrice: 10, isInStock: true }))).data;
  check((await callTool(reader.token, 'get_menu')).data.categories.some(c => c.id === priv.id), false);
  check((await order(writer.token, { items: [{ menuItemId: privItem.id, quantity: 1 }], orderType: 'takeout' })).isError, true);

  // --- Order stock: an order that needs more than the café holds is refused, and nothing is saved.
  const ordersBefore = (await db.prepare('SELECT COUNT(*) AS n FROM orders').first()).n;
  const stockItem = (await json(admin('/api/stock', { name: 'Scarce beans', category: 'Tea & Coffee', unit: 'kg', unitCost: 1, minThreshold: 0, quantity: 0 }))).data;
  const scarce = (await json(admin('/api/menu/items', { categoryId: menu[0].id, name: 'Scarce latte', basePrice: 5, isInStock: true }))).data;
  check((await admin(`/api/menu/${scarce.id}/recipe`, { ingredients: [{ stockItemId: stockItem.id, quantityRequired: 1 }] })).status, 200);
  const noStock = await order(writer.token, { items: [{ menuItemId: scarce.id, quantity: 1 }], orderType: 'takeout' });
  check([noStock.isError, /not enough/i.test(noStock.data)], [true, true]);
  check((await db.prepare('SELECT COUNT(*) AS n FROM orders').first()).n, ordersBefore);

  // --- Rate limits: orders per customer per hour, requests per token per minute.
  await db.prepare("DELETE FROM mcp_rate_limits WHERE key LIKE 'orders:%'").run();
  let accepted = 0, refused = null;
  for (let i = 0; i < 12; i++) {
    const next = await order(writer.token, { items: [{ menuItemId: plain.id, quantity: 1 }], orderType: 'takeout' });
    if (next.isError) { refused = next.data; break; }
    accepted++;
  }
  check(accepted, 10);
  ok(/Too many orders/.test(refused));
  await db.prepare("DELETE FROM mcp_rate_limits WHERE key LIKE 'grant:%'").run();
  const statuses = [];
  for (let i = 0; i < 62; i++) statuses.push((await mcp({ jsonrpc: '2.0', id: i, method: 'ping' }, reader.token)).status);
  check([statuses.filter(s => s === 200).length, statuses.at(-1)], [60, 429]);
  const limited = await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, reader.token);
  ok(Number(limited.headers.get('Retry-After')) >= 1);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, writer.token)).status, 200);

  // --- Repeated bad tokens from one address are slowed down.
  await db.prepare('DELETE FROM mcp_rate_limits').run();
  const bads = [];
  for (let i = 0; i < 22; i++) bads.push((await mcp({ jsonrpc: '2.0', id: i, method: 'ping' }, `cmcp_${'B'.repeat(43)}`)).status);
  check([bads[0], bads.at(-1)], [401, 429]);
  await db.prepare('DELETE FROM mcp_rate_limits').run();

  // --- Revoking, expiry, another origin and a deleted member all end access at once.
  check((await request(`/api/public/me/mcp/${writer.id}/revoke`, {}, 'POST', 'localhost', bob)).status, 404);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, writer.token)).status, 200);
  check((await request(`/api/public/me/mcp/${writer.id}/revoke`, {}, 'POST', 'localhost', alice)).status, 200);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, writer.token)).status, 401);
  check((await request(`/api/public/me/mcp/${writer.id}/revoke`, {}, 'POST', 'localhost', alice)).status, 404);
  check((await json(me(alice))).data.grants.map(g => g.id), [reader.id]);
  await db.prepare('UPDATE customer_mcp_grants SET expires_at = ? WHERE id = ?').bind(new Date(Date.now() - 1000).toISOString(), reader.id).run();
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, reader.token)).status, 401);
  check((await json(me(alice))).data.grants[0].expired, true);
  await db.prepare('UPDATE customer_mcp_grants SET origin = ? WHERE id = ?').bind('https://other.example', bobToken.id).run();
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, bobToken.token)).status, 401);
  check((await json(me(bob))).data.grants, []);
  await db.prepare('UPDATE customer_mcp_grants SET origin = ? WHERE id = ?').bind('http://localhost', bobToken.id).run();
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, bobToken.token)).status, 200);
  const bobMember = await db.prepare("SELECT customer_id FROM customer_chth WHERE chth_user_id = 'usr_bob'").first();
  check((await admin(`/api/customers/${bobMember.customer_id}`, undefined, 'DELETE')).status, 200);
  check((await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, bobToken.token)).status, 401);

  // --- At most ten active tokens a customer.
  for (let i = 0; i < 10; i++) check((await request('/api/public/me/mcp', { label: `t${i}` }, 'POST', 'localhost', alice)).status, 200);
  check((await request('/api/public/me/mcp', { label: 'one too many' }, 'POST', 'localhost', alice)).status, 409);

  // --- The café can turn it off.
  const off = new Miniflare(convertV4MiniflareOptions({
    log: new Log(LogLevel.NONE), modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-01',
    d1Databases: { DB: 'chth-mcp-off' }, kvNamespaces: ['KV'], outboundService,
    bindings: { ADMIN_PASSWORD: 'test-admin-password', PANEL_PASSWORD: 'test-panel-password', SESSION_SECRET: SECRET, CAFE_MCP: 'off' }
  }));
  try {
    const offDb = await off.getD1Database('DB');
    for (const sql of schema.match(/CREATE TRIGGER[\s\S]*?\nEND;|CREATE TABLE[\s\S]*?;|INSERT[\s\S]*?;/g)) await offDb.prepare(sql).run();
    check((await off.dispatchFetch('http://localhost/mcp', { method: 'POST', body: '{}' })).status, 404);
    check((await (await off.dispatchFetch('http://localhost/api/public/me/mcp')).json()).data, { enabled: false, signedIn: false });
  } finally {
    await off.dispose();
  }

  console.log(`Passed ${checks} MCP assertions.`);
} finally {
  await mf.dispose();
}
