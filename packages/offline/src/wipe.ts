import type { OfflineBackend } from './types.ts';

const ACTIVE_USER_META_KEY = 'chth_active_user_id';
export const SW_WIPE_MESSAGE = 'CHTH_WIPE_OFFLINE';
export const SW_SKIP_WAITING_MESSAGE = 'SKIP_WAITING';

/**
 * Wipes all IndexedDB stores, Cache Storage entries prefixed with `chth-`,
 * and notifies the active service worker (ADR-016).
 */
export async function wipeOfflineData(
  backend: OfflineBackend,
  options: { cachePrefix?: string } = {},
): Promise<void> {
  const prefix = options.cachePrefix ?? 'chth-';
  await backend.clearAll();

  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith(prefix)).map((k) => caches.delete(k)));
    } catch {
      /* ignore cache storage errors in restricted contexts */
    }
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker.controller) {
    try {
      navigator.serviceWorker.controller.postMessage({ type: SW_WIPE_MESSAGE });
    } catch {
      /* ignore */
    }
  }
}

/**
 * Guarantees shared tablets never leak one authenticated user's offline data into another's.
 * Wipes all cached data whenever `currentUserId` is null/empty or differs from the stored user.
 */
export async function enforceUserScope(
  backend: OfflineBackend,
  currentUserId: string | null | undefined,
): Promise<{ wiped: boolean }> {
  const normalized = (currentUserId ?? '').trim();
  const previous = (await backend.getMeta<string>(ACTIVE_USER_META_KEY)) ?? '';

  if (!normalized) {
    if (previous) {
      await wipeOfflineData(backend);
      return { wiped: true };
    }
    return { wiped: false };
  }

  if (previous && previous !== normalized) {
    await wipeOfflineData(backend);
    await backend.putMeta(ACTIVE_USER_META_KEY, normalized);
    return { wiped: true };
  }

  if (previous !== normalized) {
    await backend.putMeta(ACTIVE_USER_META_KEY, normalized);
  }
  return { wiped: false };
}
