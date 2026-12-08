import { Hono } from 'hono';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import { createFirstPartySso } from '@chth/auth-sdk';
import { getPaymentAdapter } from '@chth/ui/payments';
import type { BusinessVertical, ModuleId, PaymentProviderId, PlanTier } from '@chth/types';
import appSchemaSql from '../db/schema.sql';
import { callCoreInternal } from './core-client.ts';
import { MODULE_CATALOG, VERTICAL_PRESETS, calculateMonthlyTotalCents } from './verticals.ts';

export interface AppBindings {
  DB: D1Database;
  KV: KVNamespace;
  ASSETS?: Fetcher;
  ID?: Fetcher;
  CHTH_ID_ORIGIN?: string;
  APP_ORIGIN?: string;
  SOURCE_SECRET_APP?: string;
  SESSION_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  ZARINPAL_MERCHANT_ID?: string;
}

export type AppEnv = {
  Bindings: AppBindings;
  Variables: { account?: { account_id: string; name: string; email?: string } };
};

const initialized = new WeakSet<D1Database>();
async function ensureAppSchema(db: D1Database) {
  if (initialized.has(db)) return;
  const ok = await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='subscriptions'").first().catch(() => null);
  if (!ok) {
    for (const stmt of appSchemaSql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) {
      await db.prepare(stmt).run();
    }
  }
  initialized.add(db);
}

const sessionSecret = (env: AppBindings) => env.SESSION_SECRET || 'dev-chth-app-session-secret-change-me';

export function createAppControlPlane() {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    if (c.env?.DB) await ensureAppSchema(c.env.DB);
    await next();
  });

  app.get('/api/health', (c) => c.json({ ok: true, service: 'chth-app' }));

  app.get('/api/verticals', (c) =>
    c.json({ verticals: VERTICAL_PRESETS, modules: MODULE_CATALOG }),
  );

  // First-Party SSO with id.chth.me
  app.get('/api/auth/chth/start', async (c) => {
    const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
    const sso = createFirstPartySso({
      clientId: 'app',
      secret: c.env.SOURCE_SECRET_APP || 'dev-app-secret-123456',
      idOrigin: c.env.CHTH_ID_ORIGIN,
    });
    const flow = await sso.start(`${origin}/api/auth/chth/callback`);
    await setSignedCookie(c, 'chth_app_flow', JSON.stringify(flow), sessionSecret(c.env), {
      httpOnly: true,
      secure: origin.startsWith('https:'),
      sameSite: 'Lax',
      path: '/',
      maxAge: 600,
    });
    return c.redirect(flow.authorizeUrl, 302);
  });

  app.get('/api/auth/chth/callback', async (c) => {
    const raw = await getSignedCookie(c, sessionSecret(c.env), 'chth_app_flow');
    deleteCookie(c, 'chth_app_flow', { path: '/' });
    if (typeof raw !== 'string') return c.text('Missing login state', 400);
    const flow = JSON.parse(raw) as { state: string; verifier: string };
    const code = c.req.query('code');
    const state = c.req.query('state');
    if (!code || state !== flow.state) return c.text('Invalid OAuth callback', 400);

    const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
    const idFetcher = c.env.ID ? ((input: RequestInfo | URL, init?: RequestInit) => c.env.ID!.fetch(input as any, init as any)) : undefined;
    const sso = createFirstPartySso({
      clientId: 'app',
      secret: c.env.SOURCE_SECRET_APP || 'dev-app-secret-123456',
      idOrigin: c.env.CHTH_ID_ORIGIN,
      fetch: idFetcher,
    });
    const account = await sso.exchange({
      code,
      codeVerifier: flow.verifier,
      redirectUri: `${origin}/api/auth/chth/callback`,
    });

    const sid = crypto.randomUUID();
    await c.env.KV.put(`app:session:${sid}`, JSON.stringify({ account_id: account.account_id, name: account.name, email: account.email }), {
      expirationTtl: 30 * 86400,
    });
    await setSignedCookie(c, 'chth_app_session', sid, sessionSecret(c.env), {
      httpOnly: true,
      secure: origin.startsWith('https:'),
      sameSite: 'Lax',
      path: '/',
      maxAge: 30 * 86400,
    });

    const redirectTo = c.req.query('next') || '/dashboard';
    return c.redirect(redirectTo.startsWith('/') ? redirectTo : '/dashboard', 302);
  });

  app.post('/api/auth/logout', async (c) => {
    const sid = await getSignedCookie(c, sessionSecret(c.env), 'chth_app_session');
    if (typeof sid === 'string') await c.env.KV.delete(`app:session:${sid}`);
    deleteCookie(c, 'chth_app_session', { path: '/' });
    return c.json({ ok: true });
  });

  // Require signed-in owner for onboarding, tenants, billing, and smart links
  app.use('/api/me', authGuard);
  app.use('/api/onboarding/*', authGuard);
  app.use('/api/tenants/*', authGuard);
  app.use('/api/billing/*', authGuard);
  app.use('/api/links/*', authGuard);

  async function authGuard(c: any, next: () => Promise<void>) {
    const sid = await getSignedCookie(c, sessionSecret(c.env), 'chth_app_session');
    if (typeof sid === 'string') {
      const raw = await c.env.KV.get(`app:session:${sid}`);
      if (raw) c.set('account', JSON.parse(raw));
    }
    if (!c.get('account')) return c.json({ ok: false, error: 'unauthorized' }, 401);
    await next();
  }

  app.get('/api/me', async (c) => {
    const acc = c.get('account')!;
    const [conns, tenants] = await Promise.all([
      callCoreInternal(c.env, '/internal/provision/connections', { ownerAccountId: acc.account_id }),
      callCoreInternal(c.env, '/internal/provision/tenants/list', { ownerAccountId: acc.account_id }),
    ]);
    const subs = (
      await c.env.DB.prepare('SELECT * FROM subscriptions WHERE owner_account_id = ?').bind(acc.account_id).all()
    ).results ?? [];
    return c.json({
      account: acc,
      connections: (conns.data as any).connections ?? [],
      oauthAvailable: (conns.data as any).oauthAvailable ?? false,
      tenants: (tenants.data as any).tenants ?? [],
      subscriptions: subs,
    });
  });

  // Onboarding draft + Cloudflare Connect + Deploy
  app.get('/api/onboarding/draft', async (c) => {
    const acc = c.get('account')!;
    const draft = await c.env.DB.prepare('SELECT * FROM onboarding_drafts WHERE owner_account_id = ?')
      .bind(acc.account_id)
      .first();
    return c.json({ draft: draft ?? null });
  });

  app.put('/api/onboarding/draft', async (c) => {
    const acc = c.get('account')!;
    const body = (await c.req.json()) as {
      vertical?: BusinessVertical;
      business_name?: string;
      city?: string;
      country?: string;
      modules?: ModuleId[];
      custom_domain?: string;
      step?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    await c.env.DB.prepare(
      `INSERT INTO onboarding_drafts (id, owner_account_id, vertical, business_name, city, country, modules_json, custom_domain, step, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner_account_id) DO UPDATE SET
         vertical = excluded.vertical, business_name = excluded.business_name, city = excluded.city, country = excluded.country,
         modules_json = excluded.modules_json, custom_domain = excluded.custom_domain, step = excluded.step, updated_at = excluded.updated_at`,
    )
      .bind(
        `drf_${crypto.randomUUID()}`,
        acc.account_id,
        body.vertical || 'cafe',
        body.business_name || '',
        body.city || '',
        body.country || '',
        JSON.stringify(body.modules ?? ['cafe-menu', 'inventory']),
        body.custom_domain || '',
        Number(body.step || 1),
        nowSec,
      )
      .run();
    return c.json({ ok: true });
  });

  app.post('/api/onboarding/connect-token', async (c) => {
    const acc = c.get('account')!;
    const body = (await c.req.json()) as { token?: string; cfAccountId?: string };
    const res = await callCoreInternal(c.env, '/internal/provision/connect-token', {
      ownerAccountId: acc.account_id,
      token: body.token,
      cfAccountId: body.cfAccountId,
    });
    return c.json(res.data, res.status as any);
  });

  app.get('/api/onboarding/cf-oauth', async (c) => {
    const acc = c.get('account')!;
    const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
    const res = await callCoreInternal<{ ok: boolean; authorizeUrl?: string }>(c.env, '/internal/provision/oauth/start', {
      ownerAccountId: acc.account_id,
      redirectUri: `${origin}/api/onboarding/cf-oauth/callback`,
    });
    if (!res.data.ok || !res.data.authorizeUrl) return c.json(res.data, res.status as any);
    return c.redirect(res.data.authorizeUrl, 302);
  });

  app.get('/api/onboarding/cf-oauth/callback', async (c) => {
    const acc = c.get('account')!;
    const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
    const res = await callCoreInternal(c.env, '/internal/provision/oauth/callback', {
      ownerAccountId: acc.account_id,
      state: c.req.query('state'),
      code: c.req.query('code'),
      redirectUri: `${origin}/api/onboarding/cf-oauth/callback`,
    });
    if (!(res.data as any).ok) return c.redirect('/onboarding?error=cf_oauth', 302);
    return c.redirect('/onboarding?step=3&connected=1', 302);
  });

  app.post('/api/onboarding/deploy', async (c) => {
    const acc = c.get('account')!;
    const body = (await c.req.json()) as {
      name: string;
      vertical: BusinessVertical;
      city?: string;
      country?: string;
      modules: ModuleId[];
      planTier?: PlanTier;
      customDomain?: string | null;
      cfAccountId?: string;
      demoData?: boolean;
    };

    const planTier: PlanTier = body.planTier || (body.modules?.length ? 'starter' : 'free');
    const res = await callCoreInternal<{ ok: boolean; tenantId?: string; error?: string }>(
      c.env,
      '/internal/provision/tenants/create',
      {
        ownerAccountId: acc.account_id,
        cfAccountId: body.cfAccountId,
        name: body.name,
        vertical: body.vertical,
        city: body.city,
        country: body.country,
        modules: body.modules,
        planTier,
        customDomain: body.customDomain || null,
        demoData: body.demoData !== false,
      },
    );

    if (res.data.ok && res.data.tenantId) {
      const nowSec = Math.floor(Date.now() / 1000);
      const amountCents = calculateMonthlyTotalCents(body.modules ?? [], planTier);
      await c.env.DB.prepare(
        `INSERT OR REPLACE INTO subscriptions (id, owner_account_id, tenant_id, plan_tier, modules_json, billing_cycle, amount_cents, currency, payment_provider, status, current_period_start, current_period_end, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'monthly', ?, 'USD', 'manual', 'active', ?, ?, ?, ?)`,
      )
        .bind(
          `sub_${crypto.randomUUID()}`,
          acc.account_id,
          res.data.tenantId,
          planTier,
          JSON.stringify(body.modules ?? []),
          amountCents,
          nowSec,
          nowSec + 30 * 86400,
          nowSec,
          nowSec,
        )
        .run();
    }
    return c.json(res.data, res.status as any);
  });

  // Control Plane Management: Modules, Custom Domains, Smart Links, Billing
  app.post('/api/tenants/:id/modules', async (c) => {
    const acc = c.get('account')!;
    const tenantId = c.req.param('id');
    const body = (await c.req.json()) as { planTier?: PlanTier; modules: ModuleId[] };
    const tier: PlanTier = body.planTier || 'pro';
    const res = await callCoreInternal(c.env, '/internal/provision/tenants/push-license', {
      ownerAccountId: acc.account_id,
      tenantId,
      planTier: tier,
      modules: body.modules,
    });
    if ((res.data as any).ok) {
      await c.env.DB.prepare('UPDATE subscriptions SET plan_tier = ?, modules_json = ?, amount_cents = ?, updated_at = ? WHERE tenant_id = ? AND owner_account_id = ?')
        .bind(tier, JSON.stringify(body.modules), calculateMonthlyTotalCents(body.modules, tier), Math.floor(Date.now() / 1000), tenantId, acc.account_id)
        .run();
    }
    return c.json(res.data, res.status as any);
  });

  app.post('/api/tenants/:id/domain', async (c) => {
    const acc = c.get('account')!;
    const body = (await c.req.json()) as { customDomain: string };
    const res = await callCoreInternal(c.env, '/internal/provision/tenants/attach-domain', {
      ownerAccountId: acc.account_id,
      tenantId: c.req.param('id'),
      customDomain: body.customDomain,
    });
    return c.json(res.data, res.status as any);
  });

  app.post('/api/tenants/:id/delete', async (c) => {
    const acc = c.get('account')!;
    const body = (await c.req.json().catch(() => ({}))) as { deleteCloudflare?: boolean };
    const res = await callCoreInternal(c.env, '/internal/provision/tenants/delete', {
      ownerAccountId: acc.account_id,
      tenantId: c.req.param('id'),
      deleteCloudflare: body.deleteCloudflare === true,
    });
    return c.json(res.data, res.status as any);
  });

  app.post('/api/billing/checkout', async (c) => {
    const acc = c.get('account')!;
    const body = (await c.req.json()) as {
      tenantId: string;
      modules: ModuleId[];
      planTier: PlanTier;
      provider?: PaymentProviderId;
    };
    const amountCents = calculateMonthlyTotalCents(body.modules ?? [], body.planTier || 'starter');
    const provider: PaymentProviderId = body.provider || 'stripe';
    const adapter = getPaymentAdapter(provider);
    const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
    const intent = await adapter.createCheckoutIntent(
      {
        referenceId: body.tenantId,
        amountCents: Math.max(100, amountCents),
        currency: 'USD',
        description: `CHTH Business OS (${body.planTier})`,
        customerEmail: acc.email,
        returnUrl: `${origin}/dashboard?billing=ok`,
      },
      {
        STRIPE_SECRET_KEY: c.env.STRIPE_SECRET_KEY || '',
        ZARINPAL_MERCHANT_ID: c.env.ZARINPAL_MERCHANT_ID || '',
      },
    );
    return c.json({ ok: true, amountCents, intent }, 201);
  });

  app.get('/api/links/list', async (c) => {
    const acc = c.get('account')!;
    const res = await callCoreInternal(c.env, '/internal/links/list', {
      ownerAccountId: acc.account_id,
      tenantId: c.req.query('tenantId') || undefined,
    });
    return c.json(res.data, res.status as any);
  });

  app.post('/api/links/create', async (c) => {
    const acc = c.get('account')!;
    const body = (await c.req.json()) as Record<string, unknown>;
    const res = await callCoreInternal(c.env, '/internal/links', {
      ...body,
      ownerAccountId: acc.account_id,
    });
    return c.json(res.data, res.status as any);
  });

  app.get('*', async (c) => {
    if (c.env?.ASSETS) {
      const res = await c.env.ASSETS.fetch(c.req.raw);
      if (res.status !== 404) return res;
      const u = new URL(c.req.url);
      u.pathname = '/index.html';
      return c.env.ASSETS.fetch(u.toString());
    }
    return c.text('ASSETS not configured', 404);
  });

  return app;
}

const app = createAppControlPlane();
export default app;
