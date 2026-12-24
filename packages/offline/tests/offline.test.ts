import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORE_OFFLINE_HOOKS,
  OFFLINE_RETENTION_DAYS,
  OfflineCache,
  OfflineOutbox,
  buildCacheKey,
  buildTenantServiceWorker,
  classifySwRequest,
  collectOfflineHooks,
  computeBackoffMs,
  createMemoryOfflineBackend,
  enforceUserScope,
  wipeOfflineData,
  type OfflineScope,
} from '../src/index.ts';

const adminScope: OfflineScope = {
  origin: 'https://cafe.chth.app',
  tenantId: 'tnt_1',
  userId: 'usr_a',
  surface: 'admin',
};

const otherUserScope: OfflineScope = {
  ...adminScope,
  userId: 'usr_b',
};

test('cache isolates by origin/tenant/user/resource and blocks public/auth paths', async () => {
  const backend = createMemoryOfflineBackend();
  const cache = new OfflineCache(backend);

  await cache.set(adminScope, '/api/catalog', { items: ['latte'] });
  await cache.set(otherUserScope, '/api/catalog', { items: ['espresso'] });

  assert.notEqual(
    buildCacheKey(adminScope, '/api/catalog'),
    buildCacheKey(otherUserScope, '/api/catalog'),
  );
  assert.deepEqual((await cache.get(adminScope, '/api/catalog'))?.record.value, { items: ['latte'] });
  assert.deepEqual((await cache.get(otherUserScope, '/api/catalog'))?.record.value, { items: ['espresso'] });

  // Public surface and auth routes are refused
  await assert.rejects(
    () => cache.set({ ...adminScope, surface: 'public' as any }, '/api/catalog', {}),
    /Refusing to cache/,
  );
  await assert.rejects(
    () => cache.set(adminScope, '/api/auth/session', { ok: true }),
    /Refusing to cache/,
  );
  assert.equal(await cache.get(adminScope, '/api/auth/login'), null);
});

test('cache enforces 7-day default TTL, LRU eviction, SWR revalidation, and lastSyncedAt', async () => {
  let now = 1_000_000;
  const backend = createMemoryOfflineBackend();
  const cache = new OfflineCache(backend, { maxBytes: 60, now: () => now });

  assert.equal(OFFLINE_RETENTION_DAYS, 7);
  await cache.set(adminScope, 'r1', { v: '11111111111111111111' });
  now += 10;
  await cache.set(adminScope, 'r2', { v: '22222222222222222222' });
  // Access r1 so r2 becomes least-recently-used
  now += 10;
  await cache.get(adminScope, 'r1');
  now += 10;
  await cache.set(adminScope, 'r3', { v: '33333333333333333333' });

  // Budget (60 bytes) holds at most 2 entries (28 bytes each); r2 must be evicted as LRU
  const remaining = await backend.listCache();
  assert.equal(remaining.length, 2, `expected 2 cached entries after LRU eviction, got ${remaining.length}`);
  assert.equal(await cache.get(adminScope, 'r2'), null);
  assert.ok(await cache.get(adminScope, 'r1'));
  assert.ok(await cache.get(adminScope, 'r3'));

  // TTL expiry
  now += OFFLINE_RETENTION_DAYS * 24 * 60 * 60 * 1000 + 1;
  assert.equal(await cache.pruneExpired(), remaining.length);
  assert.equal(await cache.get(adminScope, 'r1'), null);

  // SWR returns cached value immediately and revalidates in background
  let revalidatedVal: unknown = null;
  await cache.set(adminScope, 'orders', { count: 1 });
  const swr = await cache.readWithRevalidate(
    adminScope,
    'orders',
    async () => ({ count: 2 }),
    { onRevalidated: (v) => { revalidatedVal = v; } },
  );
  assert.equal(swr.fromCache, true);
  assert.deepEqual(swr.data, { count: 1 });
  await swr.revalidating;
  assert.deepEqual(revalidatedVal, { count: 2 });
  assert.ok((await cache.getLastSyncedAt(adminScope)) !== null);
});

test('outbox preserves FIFO ordering, respects dependsOn, sends Idempotency-Key and baseVersion', async () => {
  let now = 5000;
  const backend = createMemoryOfflineBackend();
  const outbox = new OfflineOutbox(backend, { now: () => now, rng: () => 0.5 });

  const parent = await outbox.enqueue(adminScope, {
    handler: 'core.orders.create',
    resourceKind: 'additive',
    url: '/api/orders',
    method: 'POST',
    body: '{"items":[1]}',
    idempotencyKey: 'idem_parent',
  });
  now += 5;
  await outbox.enqueue(adminScope, {
    handler: 'core.orders.status',
    resourceKind: 'order_status',
    url: '/api/orders/ord_1/status',
    method: 'PUT',
    body: '{"status":"fulfilled"}',
    baseVersion: 3,
    dependsOn: parent.id,
  });

  const seen: { url: string; headers: Record<string, string> }[] = [];
  // First attempt: parent fails transiently (503) so child MUST be skipped!
  const r1 = await outbox.flush(async (item, headers) => {
    seen.push({ url: item.url, headers });
    return { ok: false, status: 503, error: 'offline' };
  }, adminScope);
  assert.equal(seen.length, 1);
  assert.equal(seen[0]!.url, '/api/orders');
  assert.equal(seen[0]!.headers['Idempotency-Key'], 'idem_parent');
  assert.equal(r1.synced.length, 0);
  assert.equal(r1.skipped.length, 2);

  // Backoff bounds check
  const b0 = computeBackoffMs(0, 1000, 60_000, () => 0);
  const b1 = computeBackoffMs(2, 1000, 60_000, () => 1);
  assert.equal(b0, 1000);
  assert.ok(b1 > 4000 && b1 <= 5000);

  // Advance past backoff and flush again -> parent then child succeed
  now += 10_000;
  const r2 = await outbox.flush(async (item, headers) => {
    seen.push({ url: item.url, headers });
    return { ok: true, status: 200 };
  }, adminScope);
  assert.equal(r2.synced.length, 2);
  assert.equal(seen[1]!.url, '/api/orders');
  assert.equal(seen[2]!.url, '/api/orders/ord_1/status');
  assert.equal(seen[2]!.headers['X-CHTH-Base-Version'], '3');
});

test('outbox never auto-overwrites money/stock/order_status on 409 and supports explicit resolution', async () => {
  const backend = createMemoryOfflineBackend();
  const outbox = new OfflineOutbox(backend);

  const item = await outbox.enqueue(adminScope, {
    handler: 'core.orders.status',
    resourceKind: 'order_status',
    url: '/api/orders/ord_99/status',
    method: 'PUT',
    body: '{"status":"cancelled"}',
    baseVersion: 1,
  });

  const report = await outbox.flush(async () => ({
    ok: false,
    status: 409,
    body: {
      serverVersion: 2,
      serverState: { id: 'ord_99', status: 'fulfilled' },
      message: 'Order already fulfilled on another device.',
    },
  }), adminScope);

  assert.deepEqual(report.conflicts, [item.id]);
  const stored = (await outbox.list(adminScope))[0]!;
  assert.equal(stored.status, 'conflict');
  assert.equal(stored.conflict?.serverVersion, 2);
  assert.deepEqual(stored.conflict?.serverState, { id: 'ord_99', status: 'fulfilled' });

  // Re-flushing skips unresolved conflicts automatically
  let called = false;
  await outbox.flush(async () => { called = true; return { ok: true, status: 200 }; }, adminScope);
  assert.equal(called, false);

  // Explicit accept_server removes the conflicting mutation
  await outbox.resolveConflict(item.id, 'accept_server');
  assert.equal((await outbox.list(adminScope)).length, 0);

  // Explicit retry_with_server_version rebases onto server version
  const stockItem = await outbox.enqueue(adminScope, {
    handler: 'core.catalog.update',
    resourceKind: 'stock',
    url: '/api/catalog/items/itm_1',
    method: 'PUT',
    body: '{"stock_qty":5}',
    baseVersion: 1,
  });
  await outbox.flush(async () => ({
    ok: false,
    status: 409,
    body: { serverVersion: 4, serverState: { stock_qty: 2 } },
  }), adminScope);
  const rebased = await outbox.resolveConflict(stockItem.id, 'retry_with_server_version');
  assert.equal(rebased?.status, 'pending');
  assert.equal(rebased?.baseVersion, 4);
});

test('wipeOfflineData and enforceUserScope clear shared-tablet data on logout or user switch', async () => {
  const backend = createMemoryOfflineBackend();
  const cache = new OfflineCache(backend);
  const outbox = new OfflineOutbox(backend);

  assert.deepEqual(await enforceUserScope(backend, 'usr_a'), { wiped: false });
  await cache.set(adminScope, '/api/settings', { name: 'Cafe A' });
  await outbox.enqueue(adminScope, {
    handler: 'core.orders.create',
    resourceKind: 'additive',
    url: '/api/orders',
    method: 'POST',
  });

  // Switching to usr_b wipes usr_a data
  assert.deepEqual(await enforceUserScope(backend, 'usr_b'), { wiped: true });
  assert.equal((await backend.listCache()).length, 0);
  assert.equal((await backend.listOutbox()).length, 0);

  // Explicit logout wipe
  await cache.set(otherUserScope, '/api/settings', { name: 'Cafe B' });
  await wipeOfflineData(backend);
  assert.equal((await backend.listCache()).length, 0);
});

test('classifySwRequest never caches auth endpoints or public surfaces; SW script is well-formed', () => {
  assert.equal(classifySwRequest('/api/auth/login', 'GET', 'admin'), 'network-only');
  assert.equal(classifySwRequest('/api/auth/session', 'GET', 'desk'), 'network-only');
  assert.equal(classifySwRequest('/api/chth/callback', 'GET', 'admin'), 'network-only');
  assert.equal(classifySwRequest('/api/orders', 'POST', 'desk'), 'network-only');
  assert.equal(classifySwRequest('/api/catalog', 'GET', 'public'), 'network-only');
  assert.equal(classifySwRequest('/menu', 'GET', 'public'), 'network-only');
  assert.equal(classifySwRequest('/api/orders', 'GET', 'desk'), 'network-first-cache');
  assert.equal(classifySwRequest('/api/settings', 'GET', 'admin'), 'network-first-cache');
  assert.equal(classifySwRequest('/assets/app.js', 'GET', 'admin'), 'cache-first-shell');

  const sw = buildTenantServiceWorker({ cacheVersion: 'v2', surface: 'desk' });
  assert.ok(sw.includes("chth-desk-v2"));
  assert.ok(sw.includes('CHTH_WIPE_OFFLINE'));
  assert.ok(sw.includes('chth-outbox-sync'));
});

test('collectOfflineHooks merges core and vertical module hooks without duplicates', () => {
  const merged = collectOfflineHooks([
    { offline: { cacheKeys: ['cafe.tables', 'cafe.kds'], outboxHandlers: ['cafe.kds.status'] } },
    { offline: { cacheKeys: ['gym.attendance'], outboxHandlers: ['gym.checkins.write'] } },
  ]);
  for (const k of CORE_OFFLINE_HOOKS.cacheKeys) assert.ok(merged.cacheKeys.includes(k));
  assert.ok(merged.cacheKeys.includes('cafe.tables'));
  assert.ok(merged.cacheKeys.includes('gym.attendance'));
  assert.ok(merged.outboxHandlers.includes('cafe.kds.status'));
  assert.ok(merged.outboxHandlers.includes('gym.checkins.write'));
});
