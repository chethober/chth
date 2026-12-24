import { useEffect, useState } from 'react';
import type { OfflineCache } from './cache.ts';
import type { OfflineOutbox } from './outbox.ts';
import type { OfflineScope, OutboxItem, SyncStatusSnapshot } from './types.ts';

export function useOfflineStatus(
  outbox: OfflineOutbox,
  cache: OfflineCache,
  scope: Pick<OfflineScope, 'origin' | 'tenantId' | 'userId'>,
): SyncStatusSnapshot {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [conflictCount, setConflictCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [syncing, setSyncing] = useState(outbox.isFlushing);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const [items, syncedAt] = await Promise.all([
        outbox.list(scope).catch(() => [] as OutboxItem[]),
        cache.getLastSyncedAt(scope).catch(() => null),
      ]);
      if (!active) return;
      setPendingCount(items.filter((i) => i.status === 'pending' || i.status === 'syncing').length);
      setConflictCount(items.filter((i) => i.status === 'conflict').length);
      setFailedCount(items.filter((i) => i.status === 'failed').length);
      setSyncing(outbox.isFlushing);
      setLastSyncedAt(syncedAt);
    };
    void refresh();
    const unsub = outbox.subscribe(() => void refresh());
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      active = false;
      unsub();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [outbox, cache, scope.origin, scope.tenantId, scope.userId]);

  return { online, syncing, pendingCount, conflictCount, failedCount, lastSyncedAt };
}

export function useOutboxState(
  outbox: OfflineOutbox,
  scope: Pick<OfflineScope, 'origin' | 'tenantId' | 'userId'>,
): OutboxItem[] {
  const [items, setItems] = useState<OutboxItem[]>([]);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void outbox
        .list(scope)
        .then((next) => {
          if (active) setItems(next);
        })
        .catch(() => {});
    };
    refresh();
    const unsub = outbox.subscribe(refresh);
    return () => {
      active = false;
      unsub();
    };
  }, [outbox, scope.origin, scope.tenantId, scope.userId]);

  return items;
}

export function useCachedResource<T>(
  cache: OfflineCache,
  scope: OfflineScope,
  resource: string,
  fetcher: () => Promise<T>,
  enabled = true,
): { data: T | null; fromCache: boolean; stale: boolean; loading: boolean; error: string | null } {
  const [data, setData] = useState<T | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [stale, setStale] = useState(false);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setLoading(true);
    setError(null);

    void cache
      .readWithRevalidate<T>(scope, resource, fetcher, {
        onRevalidated(fresh) {
          if (!active) return;
          setData(fresh);
          setFromCache(false);
          setStale(false);
        },
      })
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setFromCache(res.fromCache);
        setStale(res.stale);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cache, scope.origin, scope.tenantId, scope.userId, scope.surface, resource, enabled]);

  return { data, fromCache, stale, loading, error };
}
