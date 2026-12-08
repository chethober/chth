import { Hono } from 'hono';
import { licenseMiddleware } from '@chth/auth-sdk';
import type { TenantEnv } from './env.ts';
import { authContextMiddleware, registerAuthRoutes, requireAuth } from './core/auth.ts';
import { ensureTenantSchema } from './core/db.ts';
import { registerSettingsRoutes } from './core/settings.ts';
import { registerCatalogRoutes } from './core/catalog.ts';
import { registerOrderRoutes } from './core/orders.ts';
import { registerAccountingRoutes } from './core/accounting.ts';
import { registerHrRoutes } from './core/hr.ts';
import { registerCrmRoutes } from './core/crm.ts';
import { createCafeMenuRouter } from './modules/cafe-menu.ts';
import { createGymRouter } from './modules/gym.ts';
import { createBookingRouter } from './modules/booking.ts';
import { createStorefrontRouter } from './modules/storefront.ts';
import { createInventoryRouter } from './modules/inventory.ts';
import { createLoyaltyRouter } from './modules/loyalty.ts';

export function createTenantApp() {
  const app = new Hono<TenantEnv>();

  // Legacy /panel -> /desk 301 redirect for migrating chth.cafe deployments
  app.all('/panel', (c) => c.redirect('/desk', 301));
  app.all('/panel/*', (c) => {
    const url = new URL(c.req.url);
    url.pathname = url.pathname.replace(/^\/panel/, '/desk');
    return c.redirect(url.toString(), 301);
  });

  // License & schema initialization for API endpoints
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    if (c.env?.DB) await ensureTenantSchema(c.env.DB);
    await next();
  });

  app.use('/api/*', licenseMiddleware());
  app.use('/api/*', authContextMiddleware);

  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      tenantId: c.env.TENANT_ID ?? null,
      vertical: c.env.TENANT_VERTICAL ?? 'general',
    }),
  );

  app.get('/api/license', (c) => {
    const evaluation = c.get('license') ?? { state: 'missing', payload: null };
    return c.json(evaluation);
  });

  // Server-side proxy for <B2BAdSlot /> in /admin -> fetches targeted B2B ads from chth.ad/serve
  app.get('/api/b2b-ad', requireAuth(['admin']), async (c) => {
    const serveUrl = c.env.AD_SERVE_URL || 'https://chth.ad/serve';
    const placement = c.req.query('placement') || 'admin_banner';
    const evaluation = c.get('license');
    const settings = await c.env.DB.prepare('SELECT vertical, city, country FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ vertical: string; city: string; country: string }>();

    const target = new URL(serveUrl);
    target.searchParams.set('tenant_id', c.env.TENANT_ID || 'local-tenant');
    target.searchParams.set('vertical', c.env.TENANT_VERTICAL || settings?.vertical || 'general');
    target.searchParams.set('city', c.env.TENANT_CITY || settings?.city || '');
    target.searchParams.set('country', c.env.TENANT_COUNTRY || settings?.country || '');
    target.searchParams.set('placement', placement);
    target.searchParams.set('modules', (evaluation?.payload?.modules ?? []).join(','));

    try {
      const res = await fetch(target.toString(), { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return c.json({ filled: false, ad: null, ttl_seconds: 60 });
      return c.json(await res.json());
    } catch {
      return c.json({ filled: false, ad: null, ttl_seconds: 60 });
    }
  });

  // Core routes (always active even if paid modules expire)
  registerAuthRoutes(app);
  registerSettingsRoutes(app);
  registerCatalogRoutes(app);
  registerOrderRoutes(app);
  registerAccountingRoutes(app);
  registerHrRoutes(app);
  registerCrmRoutes(app);

  // 6 Plug-and-Play Modules gated by LICENSE_JWT middleware
  app.route('/api/modules/cafe-menu', createCafeMenuRouter());
  app.route('/api/modules/gym', createGymRouter());
  app.route('/api/modules/booking', createBookingRouter());
  app.route('/api/modules/storefront', createStorefrontRouter());
  app.route('/api/modules/inventory', createInventoryRouter());
  app.route('/api/modules/loyalty', createLoyaltyRouter());

  // SPA fallback serving Vite assets (/, /desk, /admin)
  app.get('*', async (c) => {
    if (c.env?.ASSETS) {
      const res = await c.env.ASSETS.fetch(c.req.raw);
      if (res.status !== 404) return res;
      const indexUrl = new URL(c.req.url);
      indexUrl.pathname = '/index.html';
      return c.env.ASSETS.fetch(indexUrl.toString());
    }
    return c.text('ASSETS binding not configured', 404);
  });

  return app;
}

const app = createTenantApp();

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, _env: TenantEnv['Bindings'], _ctx: ExecutionContext) {
    // Hourly maintenance hook (telemetry / daily report dispatch)
  },
};
