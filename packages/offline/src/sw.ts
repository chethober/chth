export type SwStrategy = 'network-only' | 'network-first-cache' | 'cache-first-shell';

const AUTH_API_RE = /^\/api\/(?:auth|chth)(?:\/|$)/i;
const PUBLIC_ONLY_API_RE = /^\/api\/(?:catalog|promotions|branding\/public|modules\/layout|modules\/cafe\/reviews|modules\/store\/shipping-zones)\b/i;
const STATIC_ASSET_RE = /\.(?:js|css|woff2?|png|svg|webp|ico|webmanifest)$/i;

/**
 * Pure request classifier shared by the tenant service worker and unit tests (ADR-016).
 * - Never caches auth endpoints or mutating methods.
 * - Never caches public storefront pages/APIs through the admin offline cache.
 * - Uses network-first with cache fallback ONLY for admin/desk GET `/api/*`.
 */
export function classifySwRequest(
  rawUrl: string,
  method: string,
  surface: 'public' | 'desk' | 'admin',
): SwStrategy {
  const upperMethod = method.toUpperCase();
  if (upperMethod !== 'GET' && upperMethod !== 'HEAD') return 'network-only';

  let pathname = rawUrl;
  try {
    pathname = new URL(rawUrl, 'https://chth.local').pathname;
  } catch {
    pathname = rawUrl;
  }

  if (AUTH_API_RE.test(pathname)) return 'network-only';
  if (surface === 'public') return 'network-only';

  if (pathname.startsWith('/api/')) {
    // Cache public-read catalog endpoints only when explicitly called from admin/desk surface.
    if (PUBLIC_ONLY_API_RE.test(pathname) && surface !== 'admin' && surface !== 'desk') {
      return 'network-only';
    }
    return 'network-first-cache';
  }

  if (STATIC_ASSET_RE.test(pathname)) return 'cache-first-shell';
  return 'network-first-cache';
}

export function buildTenantServiceWorker(options: {
  cacheVersion: string;
  surface: 'public' | 'desk' | 'admin';
  shellUrls?: readonly string[];
}): string {
  const cacheName = `chth-${options.surface}-${options.cacheVersion}`;
  const shell = JSON.stringify(options.shellUrls ?? ['/manifest.webmanifest']);
  const surface = JSON.stringify(options.surface);

  return `/* CHTH Tenant Service Worker (ADR-016) */
const CACHE_NAME = ${JSON.stringify(cacheName)};
const CACHE_PREFIX = 'chth-';
const SURFACE = ${surface};
const SHELL_URLS = ${shell};
const AUTH_API_RE = /^\\/api\\/(?:auth|chth)(?:\\/|$)/i;
const STATIC_ASSET_RE = /\\.(?:js|css|woff2?|png|svg|webp|ico|webmanifest)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    if (SURFACE !== 'public') {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(SHELL_URLS.map((u) => cache.add(u)));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'CHTH_WIPE_OFFLINE') {
    event.waitUntil((async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX)).map((k) => caches.delete(k)));
    })());
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'chth-outbox-sync') {
    event.waitUntil((async () => {
      const clients = await self.clients.matchAll({ includeUncontrolled: false });
      for (const client of clients) {
        client.postMessage({ type: 'CHTH_FLUSH_OUTBOX' });
      }
    })());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || SURFACE === 'public') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (AUTH_API_RE.test(url.pathname)) return;

  if (STATIC_ASSET_RE.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    })());
    return;
  }

  if (url.pathname.startsWith('/api/') || req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const res = await fetch(req);
        if (res.ok && (req.mode === 'navigate' || url.pathname.startsWith('/api/'))) {
          cache.put(req, res.clone());
        }
        return res;
      } catch (err) {
        const cached = await cache.match(req);
        if (cached) return cached;
        if (req.mode === 'navigate') {
          const fallback = (await cache.match('/admin')) || (await cache.match('/daily')) || (await cache.match('/'));
          if (fallback) return fallback;
        }
        throw err;
      }
    })());
  }
});
`;
}
