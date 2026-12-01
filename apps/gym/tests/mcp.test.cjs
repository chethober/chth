// The MCP endpoint: grant tokens (hashed at rest, user-scoped, expiring, revocable), the JSON-RPC
// protocol over POST /mcp, read-only vs read and write grants, argument validation, the rate limit
// and the audit log, and that a tool call runs the app's own route as the grant's owner.
// The database is an in-memory stand-in for the few statements these paths use.
const fs = require('node:fs');
const ts = require('typescript');
const assert = require('node:assert/strict');
require.extensions['.ts'] = (mod, filename) => {
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText, filename);
};
const app = require('../src/index.ts').default;
const { TOOLS } = require('../src/mcp/tools.ts');
const { validate } = require('../src/mcp/schema.ts');
const { GrantStore, hashToken, pruneAudit, RATE_LIMIT_CALLS, RATE_LIMIT_WRITES } = require('../src/mcp/grants.ts');

const users = [
  { id: 'u_sara', email: 'sara@example.com', name: 'Sara', chth_user_id: 'usr_sara', google_id: 'g-123' },
  { id: 'u_omid', email: 'omid@example.com', name: 'Omid', chth_user_id: 'usr_omid' },
];
const grants = [];
const audit = [];
const kv = new Map([
  ['session:ses_sara', JSON.stringify({ userId: 'u_sara', email: '', name: 'Sara', expiresAt: Date.now() + 1e6 })],
  ['session:ses_omid', JSON.stringify({ userId: 'u_omid', email: '', name: 'Omid', expiresAt: Date.now() + 1e6 })],
]);
const KV_SESSIONS = { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async (k) => { kv.delete(k); } };
const seen = []; // [sql, args] of statements that reached the app's own handlers

const DB = {
  prepare(sql) {
    let args = [];
    const stmt = {
      bind(...a) { args = a; return stmt; },
      sql: () => sql,
      args: () => args,
      async first() { return run(sql, args).first; },
      async all() { return { results: run(sql, args).all ?? [] }; },
      async run() { return { success: true, meta: { changes: run(sql, args).changes ?? 0 } }; },
    };
    return stmt;
  },
  async batch(statements) { return statements.map((s) => ({ success: true, ...run(s.sql(), s.args()) })); },
};

function run(sql, a) {
  const s = sql.replace(/\s+/g, ' ').trim();
  if (/^INSERT INTO mcp_grants/.test(s)) {
    const [id, user_id, name, token_hash, token_prefix, access, created_at, expires_at] = a;
    grants.push({ id, user_id, name, token_hash, token_prefix, access, created_at, expires_at, last_used_at: null, revoked_at: null });
    return {};
  }
  if (/FROM mcp_grants WHERE token_hash = \?/.test(s)) return { first: grants.find((g) => g.token_hash === a[0]) ?? null };
  if (/FROM mcp_grants WHERE user_id = \? ORDER BY/.test(s)) return { all: grants.filter((g) => g.user_id === a[0]).slice().reverse() };
  if (/SELECT COUNT\(\*\) AS n FROM mcp_grants/.test(s)) return { first: { n: grants.filter((g) => g.user_id === a[0] && !g.revoked_at && (!g.expires_at || g.expires_at > a[1])).length } };
  if (/^UPDATE mcp_grants SET revoked_at/.test(s)) {
    const g = grants.find((x) => x.id === a[1] && x.user_id === a[2] && !x.revoked_at);
    if (g) g.revoked_at = a[0];
    return { changes: g ? 1 : 0 };
  }
  if (/^UPDATE mcp_grants SET last_used_at/.test(s)) { const g = grants.find((x) => x.id === a[1]); if (g) g.last_used_at = a[0]; return {}; }
  if (/^INSERT INTO mcp_audit/.test(s)) {
    const [grant_id, user_id, tool, is_write, ok, error, ms, created_at] = a;
    audit.push({ grant_id, user_id, tool, is_write, ok, error, ms, created_at });
    return {};
  }
  if (/FROM mcp_audit WHERE grant_id = \?/.test(s)) {
    const rows = audit.filter((r) => r.grant_id === a[0] && r.created_at > a[1]);
    return { first: { calls: rows.length, writes: rows.reduce((n, r) => n + r.is_write, 0), oldest: rows.map((r) => r.created_at).sort()[0] ?? null } };
  }
  if (/^DELETE FROM mcp_audit WHERE created_at/.test(s)) {
    for (let i = audit.length - 1; i >= 0; i--) if (audit[i].created_at < a[0]) audit.splice(i, 1);
    return {};
  }
  if (/FROM users WHERE id = \?/.test(s)) return { first: users.find((u) => u.id === a[0]) ?? null };
  seen.push([s, a]);
  return {};
}

const env = { DB, KV_SESSIONS };
const asSara = { Cookie: 'jesm_session=ses_sara' };
const api = (path, init = {}) => app.fetch(new Request('https://chth.space' + path, init), env);
const json = (res) => res.json();

async function makeGrant(cookie, body) {
  const res = await api('/api/agents/grants', { method: 'POST', headers: { ...cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { res, body: await res.json() };
}

let nextId = 1;
const rpc = (token, method, params, extra = {}) => api('/mcp', {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
  ...extra,
}).then(async (res) => ({ res, body: res.status === 202 ? null : await res.json() }));
const text = (reply) => reply.body.result.content[0].text;

(async () => {
  // ---- Creating grants needs a signed-in browser session -----------------------------------
  assert.equal((await api('/api/agents/grants')).status, 401);
  assert.equal((await makeGrant({}, { access: 'write' })).res.status, 401);
  assert.equal((await makeGrant(asSara, { access: 'admin' })).res.status, 400);
  assert.equal((await makeGrant(asSara, { access: 'read', expires_in_days: 5 })).res.status, 400);

  const write = await makeGrant(asSara, { name: '  Cursor  ', access: 'write', expires_in_days: 90 });
  assert.equal(write.res.status, 201);
  assert.match(write.body.token, /^chgym_[A-Za-z0-9_-]{43}$/);
  assert.equal(write.body.endpoint, 'https://chth.space/mcp');
  assert.equal(write.body.grant.name, 'Cursor');
  assert.equal(write.body.grant.status, 'active');
  assert.equal(write.body.grant.user_id, undefined);
  assert.equal(grants[0].token_hash, await hashToken(write.body.token));
  assert.ok(!JSON.stringify(grants).includes(write.body.token), 'the token itself is never stored');
  const read = await makeGrant(asSara, { name: 'Viewer', access: 'read', expires_in_days: null });
  assert.equal(read.body.grant.expires_at, null);

  const listed = await json(await api('/api/agents/grants', { headers: asSara }));
  assert.equal(listed.grants.length, 2);
  assert.ok(!JSON.stringify(listed).includes(write.body.token), 'listing never returns tokens');
  assert.equal((await json(await api('/api/agents/grants', { headers: { Cookie: 'jesm_session=ses_omid' } }))).grants.length, 0, 'grants are per person');

  // ---- A grant token is not a browser session ----------------------------------------------
  const asGrant = await api('/api/agents/grants', { headers: { Authorization: 'Bearer ' + write.body.token } });
  assert.equal(asGrant.status, 401, 'a grant cannot manage grants');
  assert.equal((await api('/api/profile', { headers: { Authorization: 'Bearer ' + write.body.token } })).status, 401, 'the web API ignores grant tokens');

  // ---- Authentication on /mcp --------------------------------------------------------------
  const anon = await api('/mcp', { method: 'POST', body: '{}' });
  assert.equal(anon.status, 401);
  assert.match(anon.headers.get('WWW-Authenticate'), /^Bearer/);
  assert.equal((await rpc('chgym_nope', 'ping')).res.status, 401);
  assert.equal((await rpc('not-a-grant-token', 'ping')).res.status, 401);
  assert.equal((await api('/mcp', { method: 'POST', headers: asSara, body: '{}' })).status, 401, 'a browser session cookie does not open /mcp');
  const getRes = await api('/mcp', { headers: { Authorization: 'Bearer ' + write.body.token } });
  assert.equal(getRes.status, 405);
  assert.match(getRes.headers.get('Allow'), /POST/);

  // ---- Protocol ----------------------------------------------------------------------------
  const T = write.body.token;
  const init = await rpc(T, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.equal(init.body.result.protocolVersion, '2025-03-26');
  assert.equal(init.body.result.serverInfo.name, 'chth-gym');
  assert.ok(init.body.result.capabilities.tools);
  assert.equal((await rpc(T, 'initialize', { protocolVersion: '1999-01-01' })).body.result.protocolVersion, '2025-06-18');
  assert.deepEqual((await rpc(T, 'ping')).body.result, {});
  assert.equal((await rpc(T, 'nope/nothing')).body.error.code, -32601);
  const note = await api('/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  assert.equal(note.status, 202);
  const bad = await api('/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + T }, body: '{nope' });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.code, -32700);
  const batch = await api('/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + T }, body: JSON.stringify([{ jsonrpc: '2.0', id: 'a', method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 'b', method: 'ping' }]) });
  assert.deepEqual((await batch.json()).map((r) => r.id), ['a', 'b']);

  // ---- Tools -------------------------------------------------------------------------------
  const names = TOOLS.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const t of TOOLS) {
    assert.ok(t.description.length > 40, `${t.name} needs a real description`);
    assert.equal(t.inputSchema.type, 'object');
  }
  const listWrite = (await rpc(T, 'tools/list')).body.result.tools;
  assert.equal(listWrite.length, TOOLS.length);
  assert.ok(listWrite.find((t) => t.name === 'log_workout').annotations.readOnlyHint === false);
  assert.ok(listWrite.find((t) => t.name === 'get_profile').annotations.readOnlyHint === true);
  assert.ok(listWrite.find((t) => t.name === 'delete_routine').annotations.destructiveHint === true);
  const listRead = (await rpc(read.body.token, 'tools/list')).body.result.tools;
  assert.ok(listRead.length > 0 && listRead.length < listWrite.length);
  assert.ok(listRead.every((t) => t.annotations.readOnlyHint));

  // A read-only grant is refused at call time too
  const refused = await rpc(read.body.token, 'tools/call', { name: 'finish_workout', arguments: { session_id: 'x' } });
  assert.equal(refused.body.result.isError, true);
  assert.match(text(refused), /read-only/);

  // Arguments are validated against the schema the client was shown
  const invalid = await rpc(T, 'tools/call', { name: 'log_set', arguments: { session_id: 's', exercise_id: 'e', set_number: 1, reps: 'ten', weight_kg: 50 } });
  assert.equal(invalid.body.result.isError, true);
  assert.match(text(invalid), /reps must be a number/);
  assert.equal((await rpc(T, 'tools/call', { name: 'no_such_tool', arguments: {} })).body.error.code, -32602);
  const enumBad = await rpc(T, 'tools/call', { name: 'update_profile', arguments: { fitness_goal: 'flying' } });
  assert.match(text(enumBad), /fitness_goal must be one of/);

  // A tool runs the app's own route as the grant's owner (and never as someone else)
  const active = await rpc(T, 'tools/call', { name: 'get_active_workout', arguments: {} });
  assert.ok(!active.body.result.isError, text(active));
  assert.deepEqual(JSON.parse(text(active)), { session: null });
  const dash = JSON.parse(text(await rpc(T, 'tools/call', { name: 'get_profile', arguments: {} }).then((r) => r)));
  assert.equal(dash.user.id, 'u_sara');
  assert.equal(dash.user.google_id, undefined);
  const other = await makeGrant({ Cookie: 'jesm_session=ses_omid' }, { access: 'read', expires_in_days: 30 });
  assert.equal(JSON.parse(text(await rpc(other.body.token, 'tools/call', { name: 'get_profile', arguments: {} }))).user.id, 'u_omid');

  // Calls are logged by name and outcome, never arguments
  const rows = audit.filter((r) => r.grant_id === grants[0].id);
  assert.ok(rows.some((r) => r.tool === 'get_active_workout' && r.ok === 1 && r.is_write === 0));
  assert.ok(rows.every((r) => !('args' in r)));
  assert.ok(grants[0].last_used_at, 'last use is recorded');

  // ---- Rate limit --------------------------------------------------------------------------
  const rl = await makeGrant(asSara, { name: 'Busy', access: 'write', expires_in_days: 30 });
  const rg = grants.find((g) => g.token_hash === (grants.at(-1).token_hash));
  const now = new Date().toISOString();
  for (let i = 0; i < RATE_LIMIT_WRITES; i++) audit.push({ grant_id: rg.id, user_id: 'u_sara', tool: 'log_set', is_write: 1, ok: 1, error: null, ms: 1, created_at: now });
  const limitedWrite = await rpc(rl.body.token, 'tools/call', { name: 'finish_workout', arguments: { session_id: 's' } });
  assert.equal(limitedWrite.body.result.isError, true);
  assert.match(text(limitedWrite), /Rate limit reached/);
  assert.ok(!(await rpc(rl.body.token, 'tools/call', { name: 'get_active_workout', arguments: {} })).body.result.isError, 'reads still work under the write limit');
  for (let i = audit.filter((r) => r.grant_id === rg.id).length; i < RATE_LIMIT_CALLS; i++) audit.push({ grant_id: rg.id, user_id: 'u_sara', tool: 'get_profile', is_write: 0, ok: 1, error: null, ms: 1, created_at: now });
  const limitedRead = await rpc(rl.body.token, 'tools/call', { name: 'get_active_workout', arguments: {} });
  assert.match(text(limitedRead), /Rate limit reached/);
  assert.equal(audit.filter((r) => r.grant_id === rg.id).length, RATE_LIMIT_CALLS, 'refused calls are not logged');
  assert.ok(!(await rpc(T, 'tools/call', { name: 'get_active_workout', arguments: {} })).body.result.isError, 'limits are per grant');

  // ---- Revoking and expiry -----------------------------------------------------------------
  const store = new GrantStore(DB);
  const expired = await store.create('u_sara', { name: 'Old', access: 'read', expiresInDays: 30 }, new Date(Date.now() - 31 * 86_400_000));
  assert.equal(await store.authenticate(expired.token), null, 'an expired grant is refused');
  assert.equal((await rpc(expired.token, 'ping')).res.status, 401);

  const del = await api('/api/agents/grants/' + write.body.grant.id, { method: 'DELETE', headers: { Cookie: 'jesm_session=ses_omid' } });
  assert.equal(del.status, 404, 'nobody revokes another person\'s grant');
  assert.equal((await rpc(T, 'ping')).res.status, 200);
  assert.equal((await api('/api/agents/grants/' + write.body.grant.id, { method: 'DELETE', headers: asSara })).status, 200);
  assert.equal((await rpc(T, 'ping')).res.status, 401, 'a revoked grant stops working at once');
  assert.equal((await api('/api/agents/grants/' + write.body.grant.id, { method: 'DELETE', headers: asSara })).status, 404);

  // At most ten active grants per person
  for (let i = 0; i < 20; i++) {
    const r = await makeGrant(asSara, { access: 'read', expires_in_days: 30 });
    if (r.res.status === 409) { assert.equal(r.body.error, 'too_many_grants'); break; }
    assert.ok(i < 19, 'the cap never kicked in');
  }

  // ---- Old audit rows are pruned -----------------------------------------------------------
  audit.push({ grant_id: 'old', user_id: 'u', tool: 'x', is_write: 0, ok: 1, error: null, ms: 1, created_at: new Date(Date.now() - 40 * 86_400_000).toISOString() });
  await pruneAudit(DB);
  assert.ok(!audit.some((r) => r.grant_id === 'old'));

  // ---- Schema validator --------------------------------------------------------------------
  const schema = { type: 'object', required: ['a'], properties: { a: { type: 'integer', minimum: 1, maximum: 3 }, b: { type: 'array', maxItems: 2, items: { type: 'string', maxLength: 3 } } } };
  assert.equal(validate(schema, { a: 2, b: ['abc'] }), null);
  assert.match(validate(schema, {}), /a is required/);
  assert.match(validate(schema, { a: 1.5 }), /whole number/);
  assert.match(validate(schema, { a: 4 }), /at most 3/);
  assert.match(validate(schema, { a: 1, b: ['abcd'] }), /b\[0\]/);
  assert.match(validate(schema, { a: 1, b: ['a', 'b', 'c'] }), /at most 2/);

  console.log(`mcp: ${TOOLS.length} tools, grants, protocol, rate limit and audit ok`);
})().catch((err) => { console.error(err); process.exit(1); });
