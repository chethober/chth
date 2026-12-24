import type { CacheRecord, OfflineBackend, OfflineCryptoAdapter, OfflineScope } from './types.ts';

/** How long an admin/desk snapshot may stay on the device (ADR-005 / ADR-016). */
export const OFFLINE_RETENTION_DAYS = 7;
export const DEFAULT_RETENTION_MS = OFFLINE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
/** Default LRU cache byte budget (20 MiB). */
export const DEFAULT_CACHE_MAX_BYTES = 20 * 1024 * 1024;

const AUTH_PATH_RE = /\/api\/(?:auth|chth)\b/i;

export function buildCacheKey(scope: Pick<OfflineScope, 'origin' | 'tenantId' | 'userId'>, resource: string): string {
  return `${scope.origin}::${scope.tenantId}::${scope.userId}::${resource}`;
}

export function isCacheableResource(surface: string, resource: string): boolean {
  if (surface !== 'admin' && surface !== 'desk') return false;
  if (AUTH_PATH_RE.test(resource)) return false;
  return true;
}

function estimateByteSize(value: unknown): number {
  try {
    const json = JSON.stringify(value) ?? '';
    return new TextEncoder().encode(json).byteLength;
  } catch {
    return 0;
  }
}

export interface OfflineCacheOptions {
  retentionMs?: number;
  maxBytes?: number;
  crypto?: OfflineCryptoAdapter;
  now?: () => number;
}

export class OfflineCache {
  private readonly backend: OfflineBackend;
  private readonly retentionMs: number;
  private readonly maxBytes: number;
  private readonly crypto?: OfflineCryptoAdapter;
  private readonly now: () => number;

  constructor(backend: OfflineBackend, options: OfflineCacheOptions = {}) {
    this.backend = backend;
    this.retentionMs = options.retentionMs ?? DEFAULT_RETENTION_MS;
    this.maxBytes = options.maxBytes ?? DEFAULT_CACHE_MAX_BYTES;
    this.crypto = options.crypto;
    this.now = options.now ?? (() => Date.now());
  }

  async get<T>(scope: OfflineScope, resource: string): Promise<{ record: CacheRecord<T>; stale: boolean } | null> {
    if (!isCacheableResource(scope.surface, resource)) return null;
    const key = buildCacheKey(scope, resource);
    const rec = await this.backend.getCache(key);
    if (!rec) return null;

    const ts = this.now();
    if (rec.expiresAt <= ts) {
      await this.backend.deleteCache(key);
      return null;
    }

    let value = rec.value as T;
    if (rec.encrypted && this.crypto && typeof rec.value === 'string') {
      value = JSON.parse(await this.crypto.decrypt(rec.value)) as T;
    }

    const updated: CacheRecord = { ...rec, lastAccessedAt: ts };
    await this.backend.putCache(updated);
    return {
      record: { ...updated, value },
      stale: ts - rec.updatedAt > Math.min(this.retentionMs, 5 * 60 * 1000),
    };
  }

  async set<T>(
    scope: OfflineScope,
    resource: string,
    value: T,
    options: { ttlMs?: number; etag?: string | null; version?: number | string | null } = {},
  ): Promise<CacheRecord<T>> {
    if (!isCacheableResource(scope.surface, resource)) {
      throw new Error(`Refusing to cache disallowed surface/resource: ${scope.surface} ${resource}`);
    }
    const ts = this.now();
    const ttlMs = options.ttlMs ?? this.retentionMs;
    const key = buildCacheKey(scope, resource);

    let storedValue: unknown = value;
    let encrypted = false;
    if (this.crypto) {
      storedValue = await this.crypto.encrypt(JSON.stringify(value));
      encrypted = true;
    }
    const byteSize = estimateByteSize(storedValue);

    const record: CacheRecord = {
      key,
      origin: scope.origin,
      tenantId: scope.tenantId,
      userId: scope.userId,
      resource,
      value: storedValue,
      etag: options.etag ?? null,
      version: options.version ?? null,
      updatedAt: ts,
      lastAccessedAt: ts,
      expiresAt: ts + ttlMs,
      byteSize,
      encrypted,
    };
    await this.backend.putCache(record);
    await this.backend.putMeta(lastSyncedMetaKey(scope), ts);
    await this.evictIfNeeded();
    return { ...record, value };
  }

  async getLastSyncedAt(scope: Pick<OfflineScope, 'origin' | 'tenantId' | 'userId'>): Promise<number | null> {
    const val = await this.backend.getMeta<number>(lastSyncedMetaKey(scope));
    return typeof val === 'number' ? val : null;
  }

  async pruneExpired(): Promise<number> {
    const ts = this.now();
    const all = await this.backend.listCache();
    let removed = 0;
    for (const rec of all) {
      if (rec.expiresAt <= ts) {
        await this.backend.deleteCache(rec.key);
        removed += 1;
      }
    }
    return removed;
  }

  async evictIfNeeded(): Promise<number> {
    const all = await this.backend.listCache();
    let totalBytes = all.reduce((sum, r) => sum + (r.byteSize || 0), 0);
    if (totalBytes <= this.maxBytes) return 0;

    // Evict least-recently-accessed entries first.
    const sorted = [...all].sort((a, b) => a.lastAccessedAt - b.lastAccessedAt || a.updatedAt - b.updatedAt);
    let evicted = 0;
    for (const rec of sorted) {
      if (totalBytes <= this.maxBytes) break;
      await this.backend.deleteCache(rec.key);
      totalBytes -= rec.byteSize || 0;
      evicted += 1;
    }
    return evicted;
  }

  /**
   * Stale-while-revalidate read: returns cached value immediately when present and
   * triggers `fetcher` to refresh the cache in the background (or awaits it when uncached).
   */
  async readWithRevalidate<T>(
    scope: OfflineScope,
    resource: string,
    fetcher: () => Promise<T>,
    options: { ttlMs?: number; onRevalidated?: (value: T) => void } = {},
  ): Promise<{ data: T; fromCache: boolean; stale: boolean; revalidating: Promise<T> | null }> {
    const hit = await this.get<T>(scope, resource);
    const refresh = async (): Promise<T> => {
      const fresh = await fetcher();
      await this.set(scope, resource, fresh, { ttlMs: options.ttlMs });
      options.onRevalidated?.(fresh);
      return fresh;
    };

    if (hit) {
      const revalidating = refresh().catch(() => hit.record.value);
      return { data: hit.record.value, fromCache: true, stale: hit.stale, revalidating };
    }

    const fresh = await refresh();
    return { data: fresh, fromCache: false, stale: false, revalidating: null };
  }
}

function lastSyncedMetaKey(scope: Pick<OfflineScope, 'origin' | 'tenantId' | 'userId'>): string {
  return `lastSyncedAt::${scope.origin}::${scope.tenantId}::${scope.userId}`;
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  try {
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
