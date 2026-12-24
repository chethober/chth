import type { CacheRecord, OfflineBackend, OutboxItem } from './types.ts';

export const OFFLINE_DB_NAME = 'chth_tenant_offline';
export const OFFLINE_DB_VERSION = 2;

const LEGACY_SNAPSHOT_STORE = 'snapshot';
const LEGACY_OUTBOX_STORE = 'outbox';
const CACHE_STORE = 'cache';
const OUTBOX_STORE = 'outbox_v2';
const META_STORE = 'meta';

/** Pure in-memory backend for deterministic unit tests and SSR fallback. */
export function createMemoryOfflineBackend(): OfflineBackend {
  const cache = new Map<string, CacheRecord>();
  const outbox = new Map<string, OutboxItem>();
  const meta = new Map<string, unknown>();

  const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

  return {
    async getCache(key) {
      return clone(cache.get(key));
    },
    async putCache(record) {
      cache.set(record.key, clone(record));
    },
    async deleteCache(key) {
      cache.delete(key);
    },
    async listCache() {
      return [...cache.values()].map(clone);
    },
    async getOutbox(id) {
      return clone(outbox.get(id));
    },
    async putOutbox(item) {
      outbox.set(item.id, clone(item));
    },
    async deleteOutbox(id) {
      outbox.delete(id);
    },
    async listOutbox() {
      return [...outbox.values()].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)).map(clone);
    },
    async getMeta<T = unknown>(key: string) {
      return clone(meta.get(key)) as T | undefined;
    },
    async putMeta(key, value) {
      meta.set(key, clone(value));
    },
    async clearAll() {
      cache.clear();
      outbox.clear();
      meta.clear();
    },
  };
}

interface LegacyQueuedRequest {
  seq?: number;
  url: string;
  method: string;
  body?: string;
  surface: 'public' | 'desk' | 'admin';
  queuedAt: string;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `off_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Opens `chth_tenant_offline` v2, preserving and migrating any queued v1 `outbox` items
 * so no offline POS orders created before #9 are lost during upgrade.
 */
export function createIndexedDbBackend(
  dbName: string = OFFLINE_DB_NAME,
  defaultScope: { origin?: string; tenantId?: string; userId?: string } = {},
): OfflineBackend {
  let dbPromise: Promise<IDBDatabase> | null = null;
  let migrated = false;

  const openDb = (): Promise<IDBDatabase> => {
    if (!dbPromise) {
      dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(dbName, OFFLINE_DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(CACHE_STORE)) {
            db.createObjectStore(CACHE_STORE, { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
            db.createObjectStore(OUTBOX_STORE, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(META_STORE)) {
            db.createObjectStore(META_STORE, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }).catch((err) => {
        dbPromise = null;
        throw err;
      });
    }
    return dbPromise;
  };

  const run = async <T>(
    storeName: string,
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest,
  ): Promise<T> => {
    const db = await openDb();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const req = fn(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = tx.onabort = () => reject(tx.error || req.error);
    });
  };

  const migrateLegacyOutbox = async (): Promise<void> => {
    if (migrated) return;
    migrated = true;
    const db = await openDb();
    if (!db.objectStoreNames.contains(LEGACY_OUTBOX_STORE)) return;

    const legacyItems = await run<LegacyQueuedRequest[]>(LEGACY_OUTBOX_STORE, 'readonly', (s) => s.getAll()).catch(
      () => [],
    );
    if (!legacyItems.length) return;

    const now = Date.now();
    for (const old of legacyItems) {
      if (old.surface === 'public') continue;
      const createdAt = Date.parse(old.queuedAt) || now;
      const id = `legacy_${old.seq ?? makeUuid()}`;
      const existing = await run<OutboxItem | undefined>(OUTBOX_STORE, 'readonly', (s) => s.get(id)).catch(
        () => undefined,
      );
      if (existing) continue;
      const method = (old.method || 'POST').toUpperCase();
      const item: OutboxItem = {
        id,
        origin: defaultScope.origin || (typeof location !== 'undefined' ? location.origin : ''),
        tenantId: defaultScope.tenantId || 'default',
        userId: defaultScope.userId || 'legacy',
        surface: old.surface === 'admin' ? 'admin' : 'desk',
        handler: old.url.includes('/orders') ? 'core.orders.create' : 'core.legacy',
        resourceKind: old.url.includes('/status') ? 'order_status' : 'additive',
        url: old.url,
        method: method === 'PUT' || method === 'PATCH' || method === 'DELETE' ? method : 'POST',
        body: old.body,
        idempotencyKey: `legacy_${old.seq ?? makeUuid()}`,
        createdAt,
        updatedAt: now,
        attempts: 0,
        nextRetryAt: 0,
        maxAgeMs: 7 * 24 * 60 * 60 * 1000,
        status: 'pending',
      };
      await run(OUTBOX_STORE, 'readwrite', (s) => s.put(item));
    }
    await run(LEGACY_OUTBOX_STORE, 'readwrite', (s) => s.clear()).catch(() => {});
  };

  return {
    async getCache(key) {
      return run<CacheRecord | undefined>(CACHE_STORE, 'readonly', (s) => s.get(key));
    },
    async putCache(record) {
      await run(CACHE_STORE, 'readwrite', (s) => s.put(record));
    },
    async deleteCache(key) {
      await run(CACHE_STORE, 'readwrite', (s) => s.delete(key));
    },
    async listCache() {
      return (await run<CacheRecord[]>(CACHE_STORE, 'readonly', (s) => s.getAll())) ?? [];
    },
    async getOutbox(id) {
      await migrateLegacyOutbox();
      return run<OutboxItem | undefined>(OUTBOX_STORE, 'readonly', (s) => s.get(id));
    },
    async putOutbox(item) {
      await migrateLegacyOutbox();
      await run(OUTBOX_STORE, 'readwrite', (s) => s.put(item));
    },
    async deleteOutbox(id) {
      await migrateLegacyOutbox();
      await run(OUTBOX_STORE, 'readwrite', (s) => s.delete(id));
    },
    async listOutbox() {
      await migrateLegacyOutbox();
      const rows = (await run<OutboxItem[]>(OUTBOX_STORE, 'readonly', (s) => s.getAll())) ?? [];
      return rows.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    },
    async getMeta<T = unknown>(key: string) {
      const row = await run<{ key: string; value: T } | undefined>(META_STORE, 'readonly', (s) => s.get(key));
      return row?.value;
    },
    async putMeta(key, value) {
      await run(META_STORE, 'readwrite', (s) => s.put({ key, value }));
    },
    async clearAll() {
      const db = await openDb();
      const stores = [CACHE_STORE, OUTBOX_STORE, META_STORE, LEGACY_SNAPSHOT_STORE, LEGACY_OUTBOX_STORE].filter(
        (name) => db.objectStoreNames.contains(name),
      );
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(stores, 'readwrite');
        for (const name of stores) {
          tx.objectStore(name).clear();
        }
        tx.oncomplete = () => resolve();
        tx.onerror = tx.onabort = () => reject(tx.error);
      });
    },
  };
}
