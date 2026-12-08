import { Hono } from 'hono';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import { createFirstPartySso } from '@chth/auth-sdk';
import { getPaymentAdapter } from '@chth/ui/payments';
import type { AdServeRequest, PaymentProviderId } from '@chth/types';
import adSchemaSql from '../db/schema.sql';
import { parseServeQuery, serveTargetedAd } from './auction.ts';
import { hashVisitorSignals, isBotUserAgent, sha256Hex, verifyAdToken } from './fraud.ts';

export interface AdBindings {
  DB: D1Database;
  KV: KVNamespace;
  ASSETS?: Fetcher;
  ID?: Fetcher;
  CHTH_ID_ORIGIN?: string;
  AD_ORIGIN?: string;
  SOURCE_SECRET_AD?: string;
  SESSION_SECRET?: string;
  AD_SIGNING_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  ZARINPAL_MERCHANT_ID?: string;
}

export type AdEnv = {
  Bindings: AdBindings;
  Variables: { advertiser?: { id: string; chth_account_id: string; company_name: string } };
};

const initialized = new WeakSet<D1Database>();
async function ensureAdSchema(db: D1Database) {
  if (initialized.has(db)) return;
  const ok = await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='advertisers'").first().catch(() => null);
  if (!ok) {
    for (const stmt of adSchemaSql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) {
      await db.prepare(stmt).run();
    }
  }
  initialized.add(db);
}

const sessionSecret = (env: AdBindings) => env.SESSION_SECRET || 'dev-chth-ad-session-secret-change-me';
const adTokenSecret = (env: AdBindings) => env.AD_SIGNING_SECRET || sessionSecret(env);

export function createAdApp() {
  const app = new Hono<AdEnv>();

  app.use('*', async (c, next) => {
    if (c.env?.DB) await ensureAdSchema(c.env.DB);
    await next();
  });

  // CORS for /serve and /track/*
  app.use('/serve', async (c, next) => {
    c.header('Access-Control-Allow-Origin', '*');
    c.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (c.req.method === 'OPTIONS') return c.body(null, 204);
    await next();
  });
  app.use('/track/*', async (c, next) => {
    c.header('Access-Control-Allow-Origin', '*');
    c.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (c.req.method === 'OPTIONS') return c.body(null, 204);
    await next();
  });

  app.get('/api/health', (c) => c.json({ ok: true, service: 'chth-ad' }));

  // Edge Ad Serving
  app.get('/serve', async (c) => {
    const req = parseServeQuery(new URL(c.req.url));
    const { ipHash, uaHash } = await hashVisitorSignals(
      c.req.header('CF-Connecting-IP') || '127.0.0.1',
      c.req.header('User-Agent') || 'unknown',
    );
    const adOrigin = c.env.AD_ORIGIN || new URL(c.req.url).origin;
    const res = await serveTargetedAd(c.env.DB, {
      req,
      adOrigin,
      signingSecret: adTokenSecret(c.env),
      ipHash,
      uaHash,
    });
    return c.json(res);
  });

  app.post('/serve', async (c) => {
    const req = (await c.req.json()) as AdServeRequest;
    const { ipHash, uaHash } = await hashVisitorSignals(
      c.req.header('CF-Connecting-IP') || '127.0.0.1',
      c.req.header('User-Agent') || 'unknown',
    );
    const adOrigin = c.env.AD_ORIGIN || new URL(c.req.url).origin;
    const res = await serveTargetedAd(c.env.DB, {
      req,
      adOrigin,
      signingSecret: adTokenSecret(c.env),
      ipHash,
      uaHash,
    });
    return c.json(res);
  });

  // Viewable Impression Tracker
  app.post('/track/impression', async (c) => {
    const token = c.req.query('t') || '';
    const verified = await verifyAdToken(adTokenSecret(c.env), token);
    if (!verified.ok) return c.json({ ok: false, error: verified.error }, 400);

    const nowSec = Math.floor(Date.now() / 1000);
    await c.env.DB.prepare('UPDATE ad_impressions SET viewed_at = COALESCE(viewed_at, ?) WHERE id = ?')
      .bind(nowSec, verified.payload.imp)
      .run();
    return c.json({ ok: true, impression_id: verified.payload.imp });
  });

  // Fraud-Protected Click Tracker & Single-Use Wallet Billing
  app.get('/track/click/:token', async (c) => {
    const token = c.req.param('token');
    const verified = await verifyAdToken(adTokenSecret(c.env), token);
    if (!verified.ok) {
      return c.json({ ok: false, error: verified.error }, 403);
    }

    const { imp, cmp, crt, tnt } = verified.payload;
    const ua = c.req.header('User-Agent') || '';
    const ip = c.req.header('CF-Connecting-IP') || '127.0.0.1';
    const { ipHash, uaHash } = await hashVisitorSignals(ip, ua);
    const nowSec = Math.floor(Date.now() / 1000);
    const dayKey = new Date().toISOString().slice(0, 10);

    const creative = await c.env.DB.prepare(
      `SELECT cr.destination_url, c.advertiser_id, c.billing_model, c.bid_cents, c.daily_budget_cents, c.total_budget_cents, c.spent_today_cents, c.spent_total_cents, c.spent_day_key
       FROM creatives cr JOIN campaigns c ON c.id = cr.campaign_id WHERE cr.id = ? AND c.id = ?`,
    )
      .bind(crt, cmp)
      .first<Record<string, any>>();
    if (!creative) return c.json({ ok: false, error: 'creative_not_found' }, 404);

    // Check single-use replay via KV + D1 unique impression_id constraint
    const kvKey = `click:used:${imp}`;
    const alreadyClickedKv = await c.env.KV.get(kvKey);
    const existingClick = alreadyClickedKv
      ? { id: 'kv' }
      : await c.env.DB.prepare('SELECT id FROM ad_clicks WHERE impression_id = ?').bind(imp).first();

    const fraudFlags: string[] = [];
    if (existingClick) fraudFlags.push('duplicate_click');
    if (isBotUserAgent(ua)) fraudFlags.push('bot_ua');

    const ipRateKey = `click:rate:${await sha256Hex(`${ip}:${cmp}`)}`;
    const recentIpClicks = Number((await c.env.KV.get(ipRateKey)) || 0);
    if (recentIpClicks >= 5) fraudFlags.push('ip_velocity');

    const valid = fraudFlags.length === 0;
    let billedCents = 0;

    if (valid && creative.billing_model === 'cpc') {
      const wallet = await c.env.DB.prepare('SELECT balance_cents FROM ad_wallets WHERE advertiser_id = ?')
        .bind(creative.advertiser_id)
        .first<{ balance_cents: number }>();

      const bid = Number(creative.bid_cents || 0);
      const spentToday = creative.spent_day_key === dayKey ? Number(creative.spent_today_cents || 0) : 0;
      const withinDaily = spentToday + bid <= Number(creative.daily_budget_cents || 0);
      const withinTotal = Number(creative.spent_total_cents || 0) + bid <= Number(creative.total_budget_cents || 0);

      if (wallet && wallet.balance_cents >= bid && withinDaily && withinTotal) {
        billedCents = bid;
        const newBal = wallet.balance_cents - bid;
        await c.env.DB.batch([
          c.env.DB.prepare(
            'UPDATE ad_wallets SET balance_cents = balance_cents - ?, lifetime_spend_cents = lifetime_spend_cents + ?, updated_at = ? WHERE advertiser_id = ? AND balance_cents >= ?',
          ).bind(bid, bid, nowSec, creative.advertiser_id, bid),
          c.env.DB.prepare(
            `UPDATE campaigns SET
               spent_today_cents = CASE WHEN spent_day_key = ? THEN spent_today_cents + ? ELSE ? END,
               spent_day_key = ?,
               spent_total_cents = spent_total_cents + ?,
               updated_at = ?
             WHERE id = ?`,
          ).bind(dayKey, bid, bid, dayKey, bid, nowSec, cmp),
          c.env.DB.prepare(
            "INSERT INTO wallet_transactions (id, advertiser_id, kind, amount_cents, balance_after_cents, campaign_id, note, created_at) VALUES (?, ?, 'click_charge', ?, ?, ?, ?, ?)",
          ).bind(`wtx_${crypto.randomUUID()}`, creative.advertiser_id, -bid, newBal, cmp, `Click ${imp}`, nowSec),
        ]);
      }
    }

    if (!existingClick) {
      await c.env.KV.put(kvKey, '1', { expirationTtl: 86400 });
      await c.env.KV.put(ipRateKey, String(recentIpClicks + 1), { expirationTtl: 3600 });
      await c.env.DB.prepare(
        `INSERT OR IGNORE INTO ad_clicks (id, impression_id, campaign_id, creative_id, tenant_id, ip_hash, ua_hash, fraud_flags_json, valid, billed_cents, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          `clk_${crypto.randomUUID()}`,
          imp,
          cmp,
          crt,
          tnt,
          ipHash,
          uaHash,
          JSON.stringify(fraudFlags),
          valid ? 1 : 0,
          billedCents,
          nowSec,
        )
        .run();
    }

    if (c.req.query('mode') === 'json') {
      return c.json({
        ok: valid,
        impression_id: imp,
        billed_cents: billedCents,
        duplicate: fraudFlags.includes('duplicate_click'),
        fraud_flagged: !valid,
        redirect_url: creative.destination_url,
      });
    }
    return c.redirect(creative.destination_url, 302);
  });

  // Advertiser First-Party SSO
  app.get('/api/auth/chth/start', async (c) => {
    const origin = c.env.AD_ORIGIN || new URL(c.req.url).origin;
    const sso = createFirstPartySso({
      clientId: 'ad',
      secret: c.env.SOURCE_SECRET_AD || 'dev-ad-secret-123456',
      idOrigin: c.env.CHTH_ID_ORIGIN,
    });
    const flow = await sso.start(`${origin}/api/auth/chth/callback`);
    await setSignedCookie(c, 'chth_ad_flow', JSON.stringify(flow), sessionSecret(c.env), {
      httpOnly: true,
      secure: origin.startsWith('https:'),
      sameSite: 'Lax',
      path: '/',
      maxAge: 600,
    });
    return c.redirect(flow.authorizeUrl, 302);
  });

  app.get('/api/auth/chth/callback', async (c) => {
    const raw = await getSignedCookie(c, sessionSecret(c.env), 'chth_ad_flow');
    deleteCookie(c, 'chth_ad_flow', { path: '/' });
    if (typeof raw !== 'string') return c.text('Missing OAuth flow cookie', 400);
    const flow = JSON.parse(raw) as { state: string; verifier: string };
    const code = c.req.query('code');
    const state = c.req.query('state');
    if (!code || state !== flow.state) return c.text('Invalid OAuth callback', 400);

    const origin = c.env.AD_ORIGIN || new URL(c.req.url).origin;
    const idFetcher = c.env.ID ? ((input: RequestInfo | URL, init?: RequestInit) => c.env.ID!.fetch(input as any, init as any)) : undefined;
    const sso = createFirstPartySso({
      clientId: 'ad',
      secret: c.env.SOURCE_SECRET_AD || 'dev-ad-secret-123456',
      idOrigin: c.env.CHTH_ID_ORIGIN,
      fetch: idFetcher,
    });
    const account = await sso.exchange({
      code,
      codeVerifier: flow.verifier,
      redirectUri: `${origin}/api/auth/chth/callback`,
    });

    const nowSec = Math.floor(Date.now() / 1000);
    let adv = await c.env.DB.prepare('SELECT id, chth_account_id, company_name FROM advertisers WHERE chth_account_id = ?')
      .bind(account.account_id)
      .first<{ id: string; chth_account_id: string; company_name: string }>();

    if (!adv) {
      const advId = `adv_${crypto.randomUUID()}`;
      await c.env.DB.batch([
        c.env.DB.prepare(
          'INSERT INTO advertisers (id, chth_account_id, company_name, contact_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).bind(advId, account.account_id, account.name || 'Advertiser', account.email || '', nowSec, nowSec),
        c.env.DB.prepare('INSERT INTO ad_wallets (advertiser_id, currency, balance_cents, reserved_cents, lifetime_spend_cents, updated_at) VALUES (?, \'USD\', 0, 0, 0, ?)')
          .bind(advId, nowSec),
      ]);
      adv = { id: advId, chth_account_id: account.account_id, company_name: account.name || 'Advertiser' };
    }

    await setSignedCookie(c, 'chth_ad_session', adv.id, sessionSecret(c.env), {
      httpOnly: true,
      secure: origin.startsWith('https:'),
      sameSite: 'Lax',
      path: '/',
      maxAge: 30 * 86400,
    });
    return c.redirect('/dashboard', 302);
  });

  app.post('/api/auth/logout', (c) => {
    deleteCookie(c, 'chth_ad_session', { path: '/' });
    return c.json({ ok: true });
  });

  // Advertiser Dashboard APIs
  app.use('/api/advertiser/*', async (c, next) => {
    const advId = await getSignedCookie(c, sessionSecret(c.env), 'chth_ad_session');
    if (typeof advId === 'string') {
      const adv = await c.env.DB.prepare('SELECT id, chth_account_id, company_name FROM advertisers WHERE id = ?')
        .bind(advId)
        .first<{ id: string; chth_account_id: string; company_name: string }>();
      if (adv) c.set('advertiser', adv);
    }
    if (!c.get('advertiser')) return c.json({ ok: false, error: 'unauthorized' }, 401);
    await next();
  });

  app.get('/api/advertiser/me', async (c) => {
    const adv = c.get('advertiser')!;
    const wallet = await c.env.DB.prepare('SELECT * FROM ad_wallets WHERE advertiser_id = ?').bind(adv.id).first();
    const campaigns = (
      await c.env.DB.prepare('SELECT * FROM campaigns WHERE advertiser_id = ? ORDER BY created_at DESC').bind(adv.id).all()
    ).results ?? [];
    const stats = await c.env.DB.prepare(
      `SELECT COUNT(DISTINCT i.id) AS impressions, COUNT(DISTINCT k.id) AS clicks, COALESCE(SUM(k.billed_cents), 0) AS spend_cents
       FROM campaigns c
       LEFT JOIN ad_impressions i ON i.campaign_id = c.id
       LEFT JOIN ad_clicks k ON k.campaign_id = c.id AND k.valid = 1
       WHERE c.advertiser_id = ?`,
    )
      .bind(adv.id)
      .first();
    return c.json({ advertiser: adv, wallet, campaigns, stats });
  });

  app.post('/api/advertiser/wallet/topup', async (c) => {
    const adv = c.get('advertiser')!;
    const body = (await c.req.json()) as { amount_cents?: number; provider?: PaymentProviderId; confirm_immediate?: boolean };
    const amount = Math.max(500, Math.round(Number(body.amount_cents || 0)));
    const provider: PaymentProviderId = body.provider || 'stripe';
    const adapter = getPaymentAdapter(provider);
    const origin = c.env.AD_ORIGIN || new URL(c.req.url).origin;
    const intent = await adapter.createCheckoutIntent(
      {
        referenceId: adv.id,
        amountCents: amount,
        currency: 'USD',
        description: `CHTH.ad Wallet Top-up ($${(amount / 100).toFixed(2)})`,
        returnUrl: `${origin}/dashboard?topup=ok`,
      },
      {
        STRIPE_SECRET_KEY: c.env.STRIPE_SECRET_KEY || '',
        ZARINPAL_MERCHANT_ID: c.env.ZARINPAL_MERCHANT_ID || '',
      },
    );

    if (body.confirm_immediate) {
      const nowSec = Math.floor(Date.now() / 1000);
      const wallet = await c.env.DB.prepare('SELECT balance_cents FROM ad_wallets WHERE advertiser_id = ?')
        .bind(adv.id)
        .first<{ balance_cents: number }>();
      const nextBal = Number(wallet?.balance_cents || 0) + amount;
      await c.env.DB.batch([
        c.env.DB.prepare('UPDATE ad_wallets SET balance_cents = ?, updated_at = ? WHERE advertiser_id = ?').bind(nextBal, nowSec, adv.id),
        c.env.DB.prepare(
          "INSERT INTO wallet_transactions (id, advertiser_id, kind, amount_cents, balance_after_cents, payment_provider, external_ref, note, created_at) VALUES (?, ?, 'topup', ?, ?, ?, ?, 'Wallet top-up', ?)",
        ).bind(`wtx_${crypto.randomUUID()}`, adv.id, amount, nextBal, provider, intent.intentId, nowSec),
      ]);
    }
    return c.json({ ok: true, intent }, 201);
  });

  app.post('/api/advertiser/campaigns', async (c) => {
    const adv = c.get('advertiser')!;
    const body = (await c.req.json()) as Record<string, any>;
    const name = String(body.name || '').trim();
    const headline = String(body.headline || '').trim();
    const destUrl = String(body.destination_url || '').trim();
    if (!name || !headline || !destUrl) {
      return c.json({ ok: false, error: 'name, headline, and destination_url required.' }, 400);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const cmpId = `cmp_${crypto.randomUUID()}`;
    const crtId = `crt_${crypto.randomUUID()}`;
    const tgtId = `tgt_${crypto.randomUUID()}`;

    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO campaigns (id, advertiser_id, name, status, billing_model, bid_cents, daily_budget_cents, total_budget_cents, spent_day_key, created_at, updated_at)
         VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        cmpId,
        adv.id,
        name,
        body.billing_model === 'cpm' ? 'cpm' : 'cpc',
        Math.max(5, Math.round(Number(body.bid_cents || 50))),
        Math.max(100, Math.round(Number(body.daily_budget_cents || 2500))),
        Math.max(500, Math.round(Number(body.total_budget_cents || 20000))),
        new Date().toISOString().slice(0, 10),
        nowSec,
        nowSec,
      ),
      c.env.DB.prepare(
        `INSERT INTO creatives (id, campaign_id, format, headline, body, cta_label, image_url, badge, destination_url, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      ).bind(
        crtId,
        cmpId,
        body.format === 'card' ? 'card' : 'compact_banner',
        headline,
        String(body.body || ''),
        String(body.cta_label || 'Learn more'),
        body.image_url ? String(body.image_url) : null,
        String(body.badge || 'Sponsored'),
        destUrl,
        nowSec,
        nowSec,
      ),
      c.env.DB.prepare(
        `INSERT INTO targeting_rules (id, campaign_id, verticals_json, cities_json, countries_json, modules_json, placements_json, locales_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        tgtId,
        cmpId,
        JSON.stringify(body.verticals ?? []),
        JSON.stringify(body.cities ?? []),
        JSON.stringify(body.countries ?? []),
        JSON.stringify(body.modules ?? []),
        JSON.stringify(body.placements ?? ['admin_banner']),
        JSON.stringify(body.locales ?? []),
      ),
    ]);

    return c.json({ ok: true, campaignId: cmpId, creativeId: crtId }, 201);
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

const app = createAdApp();
export default app;
