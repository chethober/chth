// IndexedDB snapshot & outbox queue ported from chth.cafe for offline-resilient /desk POS operations.

export interface QueuedRequest {
  seq?: number;
  url: string;
  method: string;
  body?: string;
  surface: 'public' | 'desk' | 'admin';
  queuedAt: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ||= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('chth_tenant_offline', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('snapshot');
      req.result.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch((err) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

async function runIdb<T>(storeName: 'snapshot' | 'outbox', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const req = fn(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(req.result as T);
    tx.onerror = tx.onabort = () => reject(tx.error || req.error);
  });
}

export const offlineStore = {
  readSnapshot: <T>() => runIdb<T | undefined>('snapshot', 'readonly', (s) => s.get('state')),
  writeSnapshot: (state: unknown) => runIdb('snapshot', 'readwrite', (s) => s.put(state, 'state')),
  queued: () => runIdb<QueuedRequest[]>('outbox', 'readonly', (s) => s.getAll()),
  queue: (entry: QueuedRequest) => runIdb<number>('outbox', 'readwrite', (s) => s.add(entry)),
  remove: (seq: number) => runIdb('outbox', 'readwrite', (s) => s.delete(seq)),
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

export async function apiJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-CHTH-Surface', currentSurface());
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...init, headers, credentials: 'same-origin' });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data;
}
