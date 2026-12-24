import {
  OFFLINE_DB_NAME,
  OfflineCache,
  OfflineOutbox,
  SW_SKIP_WAITING_MESSAGE,
  createIndexedDbBackend,
  createMemoryOfflineBackend,
  enforceUserScope,
  requestPersistentStorage,
  wipeOfflineData,
  type OfflineBackend,
  type OfflineScope,
  type OutboxExecutor,
  type OutboxItem,
} from '@chth/offline';

export type QueuedRequest = {
  seq?: number;
  id?: string;
  url: string;
  method: string;
  body?: string;
  surface: 'public' | 'desk' | 'admin';
  queuedAt: string;
};

export function currentSurface(): 'public' | 'desk' | 'admin' {
  if (typeof window === 'undefined') return 'public';
  const h = window.location.hostname.toLowerCase();
  if (h.startsWith('admin.')) return 'admin';
  if (h.startsWith('daily.') || h.startsWith('desk.')) return 'desk';
  const p = window.location.pathname;
  if (p.startsWith('/admin')) return 'admin';
  if (p.startsWith('/daily') || p.startsWith('/desk') || p.startsWith('/panel')) return 'desk';
  return 'public';
}

export const offlineBackend: OfflineBackend =
  typeof indexedDB !== 'undefined'
    ? createIndexedDbBackend(OFFLINE_DB_NAME, {
        origin: typeof location !== 'undefined' ? location.origin : '',
        tenantId: 'default',
      })
    : createMemoryOfflineBackend();

export const offlineCache = new OfflineCache(offlineBackend);

let sessionWasActive = false;

export const offlineOutbox = new OfflineOutbox(offlineBackend, {
  onSessionExpired: async () => {
    if (sessionWasActive) {
      sessionWasActive = false;
      await wipeOfflineSession();
    }
  },
});

let activeUserId = 'anonymous';
let activeTenantId = 'default';

export function getOfflineScope(): OfflineScope {
  const s = currentSurface();
  return {
    origin: typeof location !== 'undefined' ? location.origin : 'https://tenant.local',
    tenantId: activeTenantId,
    userId: activeUserId,
    surface: s === 'admin' ? 'admin' : 'desk',
  };
}

export async function bindOfflineUser(
  userId: string | null | undefined,
  tenantId = 'default',
  options: { rememberDevice?: boolean } = {},
): Promise<{ wiped: boolean; scope: OfflineScope }> {
  const normalized = (userId ?? '').trim();
  const res = await enforceUserScope(offlineBackend, normalized || null);
  activeTenantId = tenantId || 'default';
  activeUserId = normalized || 'anonymous';
  sessionWasActive = Boolean(normalized);
  if (normalized && options.rememberDevice !== false) {
    void requestPersistentStorage();
  }
  return { wiped: res.wiped, scope: getOfflineScope() };
}

export async function wipeOfflineSession(): Promise<void> {
  sessionWasActive = false;
  activeUserId = 'anonymous';
  await wipeOfflineData(offlineBackend);
}

export const outboxExecutor: OutboxExecutor = async (item: OutboxItem, headers: Record<string, string>) => {
  const merged = new Headers(headers);
  if (item.body && !merged.has('Content-Type')) {
    merged.set('Content-Type', 'application/json');
  }
  try {
    const res = await fetch(item.url, {
      method: item.method,
      headers: merged,
      body: item.body,
      credentials: 'same-origin',
    });
    const text = await res.text().catch(() => '');
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }
    const errMsg =
      parsed && typeof parsed === 'object' && 'message' in parsed && typeof (parsed as any).message === 'string'
        ? (parsed as any).message
        : !res.ok
          ? `HTTP ${res.status}`
          : undefined;
    return {
      ok: res.ok,
      status: res.status,
      body: parsed,
      etag: res.headers.get('ETag'),
      error: errMsg,
    };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      error: err instanceof Error ? err.message : 'Network offline',
    };
  }
};

let waitingWorker: ServiceWorker | null = null;

export function applySwUpdate(): void {
  if (waitingWorker) {
    waitingWorker.postMessage({ type: SW_SKIP_WAITING_MESSAGE });
    waitingWorker = null;
  }
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

export function registerTenantServiceWorker(
  onUpdateAvailable: () => void,
  onFlushRequest?: () => void,
): () => void {
  const surface = currentSurface();
  if (surface === 'public' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  let disposed = false;
  const onMessage = (event: MessageEvent) => {
    if (event.data?.type === 'CHTH_FLUSH_OUTBOX') {
      onFlushRequest?.();
    }
  };
  navigator.serviceWorker.addEventListener('message', onMessage);

  void navigator.serviceWorker
    .register('/sw.js')
    .then((reg) => {
      if (disposed) return;
      if (reg.waiting && navigator.serviceWorker.controller) {
        waitingWorker = reg.waiting;
        onUpdateAvailable();
      }
      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller && !disposed) {
            waitingWorker = next;
            onUpdateAvailable();
          }
        });
      });
    })
    .catch(() => {});

  return () => {
    disposed = true;
    navigator.serviceWorker.removeEventListener('message', onMessage);
  };
}

/** Backwards-compatible shim wrapping @chth/offline cache & outbox. */
export const offlineStore = {
  async readSnapshot<T>(): Promise<T | undefined> {
    const hit = await offlineCache.get<T>(getOfflineScope(), 'core.snapshot');
    return hit?.record.value;
  },
  async writeSnapshot(state: unknown): Promise<void> {
    const scope = getOfflineScope();
    if (currentSurface() === 'public') return;
    await offlineCache.set(scope, 'core.snapshot', state);
  },
  async queued(): Promise<QueuedRequest[]> {
    const list = await offlineOutbox.list(getOfflineScope());
    return list.map((item, idx) => ({
      seq: idx + 1,
      id: item.id,
      url: item.url,
      method: item.method,
      body: item.body,
      surface: item.surface,
      queuedAt: new Date(item.createdAt).toISOString(),
    }));
  },
  async queue(entry: QueuedRequest): Promise<number> {
    const method = (entry.method || 'POST').toUpperCase();
    const safeMethod =
      method === 'PUT' || method === 'PATCH' || method === 'DELETE' ? method : 'POST';
    await offlineOutbox.enqueue(getOfflineScope(), {
      handler: entry.url.includes('/orders') ? 'core.orders.create' : 'core.legacy',
      resourceKind: entry.url.includes('/status') ? 'order_status' : 'additive',
      url: entry.url,
      method: safeMethod,
      body: entry.body,
    });
    return (await offlineOutbox.list(getOfflineScope())).length;
  },
  async remove(idOrSeq: number | string): Promise<void> {
    if (typeof idOrSeq === 'string') {
      await offlineOutbox.discard(idOrSeq);
      return;
    }
    const list = await offlineOutbox.list(getOfflineScope());
    const found = list[idOrSeq - 1];
    if (found) await offlineOutbox.discard(found.id);
  },
};

export async function apiJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-CHTH-Surface', currentSurface());
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...init, headers, credentials: 'same-origin' });
  if (res.status === 401 && sessionWasActive && !url.startsWith('/api/auth/')) {
    await wipeOfflineSession();
  }
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data;
}
