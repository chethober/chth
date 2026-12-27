import { Hono } from 'hono';
import { expireStaleServiceHolds, sendDueServiceReminders } from '@chth/module-service';
import { buildTenantServiceWorker } from '@chth/offline';
import type { TenantEnv } from './env.ts';
import { authContextMiddleware, detectSurface, registerAuthRoutes, requireAuth } from './core/auth.ts';
import { idempotencyMiddleware } from './core/offline.ts';
import { ensureTenantSchema } from './core/db.ts';
import { registerSettingsRoutes } from './core/settings.ts';
import { registerCatalogRoutes } from './core/catalog.ts';
import { registerOrderRoutes } from './core/orders.ts';
import { registerAccountingRoutes } from './core/accounting.ts';
import { registerHrRoutes } from './core/hr.ts';
import { registerCrmRoutes } from './core/crm.ts';
import {
  injectBrandingSeoHtml,
  purgeExpiredBrandingInbox,
  registerBrandingRoutes,
} from './core/branding.ts';
import { mountVerticalModules } from './modules/registry.ts';

export function createTenantApp(options: { fetchImpl?: typeof fetch } = {}) {
  const app = new Hono<TenantEnv>();

  // Legacy /panel -> /daily 301 redirect for migrating chth.cafe deployments
  app.all('/panel', (c) => c.redirect('/daily', 301));
  app.all('/panel/*', (c) => {
    const url = new URL(c.req.url);
    url.pathname = url.pathname.replace(/^\/panel/, '/daily');
    return c.redirect(url.toString(), 301);
  });

  // Dynamic per-surface PWA Manifest (works across domain.tld, daily.domain.tld, admin.domain.tld & *.chth.app paths)
  app.get('/manifest.webmanifest', async (c) => {
    const surface = detectSurface(c);
    const settings = await c.env.DB?.prepare('SELECT business_name, brand_primary FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ business_name: string; brand_primary: string }>()
      .catch(() => null);
    const biz = settings?.business_name || 'CHTH Business';
    const theme = settings?.brand_primary || '#059669';
    const reqUrl = new URL(c.req.url);
    const isSubdomain = reqUrl.hostname.startsWith('admin.') || reqUrl.hostname.startsWith('daily.') || reqUrl.hostname.startsWith('desk.');
    const startUrl = isSubdomain ? '/' : surface === 'admin' ? '/admin' : surface === 'desk' ? '/daily' : '/';
    const suffix = surface === 'admin' ? ' · Admin' : surface === 'desk' ? ' · Daily' : '';

    return c.json(
      {
        name: `${biz}${suffix}`,
        short_name: surface === 'public' ? biz : `${biz}${suffix}`,
        start_url: startUrl,
        scope: startUrl,
        display: 'standalone',
        background_color: '#0b0c10',
        theme_color: theme,
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      200,
      { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-store' },
    );
  });

  // Per-origin Service Worker built by @chth/offline (ADR-016)
  app.get('/sw.js', (c) => {
    const surface = detectSurface(c);
    const sw = buildTenantServiceWorker({
      cacheVersion: 'v2',
      surface,
      shellUrls: ['/manifest.webmanifest'],
    });
    return c.text(sw, 200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
  });

  app.get('/sitemap.xml', async (c) => {
    const origin = new URL(c.req.url).origin.replace(/[<>&"']/g, '');
    const products = c.env?.DB
      ? ((
          await c.env.DB.prepare("SELECT id FROM catalog_items WHERE item_type = 'physical' AND is_active = 1 LIMIT 200")
            .all<{ id: string }>()
            .catch(() => ({ results: [] }))
        ).results ?? [])
      : [];
    const paths = [
      '/',
      '/about',
      '/contact',
      '/feedback',
      '/partnership',
      '/journal',
      '/login',
      '/book',
      '/menu',
      '/store',
      '/gym',
      ...products.map((p) => `/store/p/${encodeURIComponent(p.id)}`),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
      .map((p) => `  <url><loc>${origin}${p}</loc></url>`)
      .join('\n')}\n</urlset>\n`;
    return c.text(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8' });
  });

  app.get('/robots.txt', (c) => {
    const origin = new URL(c.req.url).origin;
    return c.text(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /daily\nSitemap: ${origin}/sitemap.xml\n`);
  });

  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    if (c.env?.DB) await ensureTenantSchema(c.env.DB, c.env);
    await next();
  });

  app.use('/api/*', authContextMiddleware);
  app.use('/api/*', idempotencyMiddleware);

  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      tenantId: c.env.TENANT_ID ?? null,
      vertical: c.env.TENANT_VERTICAL ?? 'general',
    }),
  );

  // Server-side proxy for <B2BAdSlot /> in /admin -> fetches targeted B2B ads from chth.ad/serve
  app.get('/api/b2b-ad', requireAuth(['admin']), async (c) => {
    const serveUrl = c.env.AD_SERVE_URL || 'https://ad.chth.xyz/serve';
    const placement = c.req.query('placement') || 'admin_banner';
    const settings = await c.env.DB.prepare('SELECT vertical, city, country, enabled_modules_json FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ vertical: string; city: string; country: string; enabled_modules_json?: string }>()
      .catch(() => null);
    const enabled = settings?.enabled_modules_json || c.env.ENABLED_MODULES || 'cafe,gym,service,store';

    const target = new URL(serveUrl);
    target.searchParams.set('tenant_id', c.env.TENANT_ID || 'local-tenant');
    target.searchParams.set('vertical', c.env.TENANT_VERTICAL || settings?.vertical || 'general');
    target.searchParams.set('city', c.env.TENANT_CITY || settings?.city || '');
    target.searchParams.set('country', c.env.TENANT_COUNTRY || settings?.country || '');
    target.searchParams.set('placement', placement);
    target.searchParams.set('modules', enabled.replace(/[\[\]"\s]/g, ''));

    try {
      const res = await fetch(target.toString(), { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return c.json({ filled: false, ad: null, ttl_seconds: 60 });
      return c.json(await res.json());
    } catch {
      return c.json({ filled: false, ad: null, ttl_seconds: 60 });
    }
  });

  // Core routes (8 consolidated modules — always active)
  registerAuthRoutes(app);
  registerSettingsRoutes(app);
  registerCatalogRoutes(app); // includes Inventory, BOM Recipes, Movements & Suppliers
  registerOrderRoutes(app);
  registerAccountingRoutes(app);
  registerHrRoutes(app);
  registerCrmRoutes(app); // includes Loyalty, Cashback & Wallet
  registerBrandingRoutes(app, options);

  // Verticals: cafe, gym, service, store. Prefixes and aliases come from modules/*/src.
  mountVerticalModules(app);

  // SPA fallback serving Vite assets (domain.tld, daily.domain.tld, admin.domain.tld, or /, /daily, /admin)
  app.get('*', async (c) => {
    if (c.env?.ASSETS) {
      const res = await c.env.ASSETS.fetch(c.req.raw);
      const pathname = new URL(c.req.url).pathname;
      const htmlRes =
        res.status !== 404
          ? res
          : await (() => {
              const indexUrl = new URL(c.req.url);
              indexUrl.pathname = '/index.html';
              return c.env.ASSETS.fetch(indexUrl.toString());
            })();
      const ctype = htmlRes.headers.get('Content-Type') || '';
      const brandingPaths = ['/about', '/contact', '/feedback', '/partnership', '/journal'];
      if (ctype.includes('text/html') && c.env?.DB && brandingPaths.includes(pathname)) {
        await ensureTenantSchema(c.env.DB, c.env);
        const body = await injectBrandingSeoHtml(await htmlRes.text(), c, pathname);
        return new Response(body, { status: htmlRes.status, headers: htmlRes.headers });
      }
      if (ctype.includes('text/html') && pathname === '/book' && c.env?.DB) {
        await ensureTenantSchema(c.env.DB, c.env);
        const settings = await c.env.DB.prepare('SELECT business_name, tagline FROM business_settings WHERE id = ?').bind('business_config').first<Record<string, any>>().catch(() => null);
        const svcs = (await c.env.DB.prepare("SELECT name, description, base_price FROM catalog_items WHERE is_active = 1 AND item_type IN ('service','bookable') LIMIT 20").all<Record<string, any>>().catch(() => ({ results: [] }))).results ?? [];
        const jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'Service',
          provider: { '@type': 'LocalBusiness', name: settings?.business_name || 'CHTH Business' },
          serviceType: svcs.map((s) => s.name),
          description: settings?.tagline || '',
        };
        const html = (await htmlRes.text()).replace('</head>', `  <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>\n</head>`);
        return new Response(html, { status: htmlRes.status, headers: htmlRes.headers });
      }
      if (ctype.includes('text/html') && (pathname === '/store' || pathname.startsWith('/store/p/')) && c.env?.DB) {
        await ensureTenantSchema(c.env.DB, c.env);
        const settings = await c.env.DB.prepare('SELECT business_name, tagline, currency FROM business_settings WHERE id = ?')
          .bind('business_config')
          .first<Record<string, any>>()
          .catch(() => null);
        const items = (
          await c.env.DB.prepare("SELECT id, name, description, base_price, is_in_stock FROM catalog_items WHERE is_active = 1 AND item_type = 'physical' LIMIT 24")
            .all<Record<string, any>>()
            .catch(() => ({ results: [] }))
        ).results ?? [];
        const jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'Store',
          name: settings?.business_name || 'CHTH Store',
          description: settings?.tagline || '',
          hasOfferCatalog: {
            '@type': 'OfferCatalog',
            itemListElement: items.map((p) => ({
              '@type': 'Product',
              name: p.name,
              description: p.description || '',
              offers: {
                '@type': 'Offer',
                price: Number(p.base_price || 0),
                priceCurrency: settings?.currency === 'تومان' || settings?.currency === 'IRT' ? 'IRR' : settings?.currency || 'IRR',
                availability: p.is_in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
              },
            })),
          },
        };
        const ogTitle = String(settings?.business_name || 'CHTH Store').replace(/[<>&"]/g, '');
        const headInject =
          `  <meta property="og:title" content="${ogTitle}" />\n` +
          `  <meta property="og:type" content="website" />\n` +
          `  <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>\n</head>`;
        const html = (await htmlRes.text()).replace('</head>', headInject);
        return new Response(html, { status: htmlRes.status, headers: htmlRes.headers });
      }
      return htmlRes;
    }
    return c.text('ASSETS binding not configured', 404);
  });

  return app;
}

const app = createTenantApp();

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: TenantEnv['Bindings'], ctx: ExecutionContext) {
    if (env?.DB) {
      ctx.waitUntil(
        ensureTenantSchema(env.DB, env).then(async () => {
          await purgeExpiredBrandingInbox(env.DB);
          await expireStaleServiceHolds(env.DB);
          await sendDueServiceReminders(env.DB);
        }),
      );
    }
  },
};
