import { Hono } from 'hono';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import { createFirstPartySso, createTenantSso } from '@chth/auth-sdk';
import { getPaymentAdapter } from '@chth/ui/payments';
import { identityOriginFromApp, platformOrigins, type AdServeRequest, type PaymentProviderId } from '@chth/types';
import adSchemaSql from '../db/schema.sql';
import { matchesTargeting, parseServeQuery, serveTargetedAd } from './auction.ts';
import { hashVisitorSignals, isBotUserAgent, sha256Hex, signAdToken, verifyAdToken } from './fraud.ts';

export interface AdBindings {
  DB?: D1Database;
  KV: KVNamespace;
  ASSETS?: Fetcher;
  ID?: Fetcher;
  CHTH_ID_ORIGIN?: string;
  AD_ORIGIN?: string;
  AUTH_MODE?: 'first_party' | 'public_pkce';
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

interface KvAdvertiser {
  id: string;
  chth_account_id: string;
  company_name: string;
  contact_email: string;
  status: string;
  created_at: number;
  updated_at: number;
}

interface KvWallet {
  advertiser_id: string;
  currency: string;
  balance_cents: number;
  reserved_cents: number;
  lifetime_spend_cents: number;
  updated_at: number;
}

interface KvCampaignRecord {
  id: string;
  advertiser_id: string;
  advertiser_name: string;
  name: string;
  status: 'active' | 'paused';
  billing_model: 'cpc' | 'cpm';
  bid_cents: number;
  daily_budget_cents: number;
  total_budget_cents: number;
  spent_today_cents: number;
  spent_total_cents: number;
  spent_day_key: string;
  creative_id: string;
  format: 'compact_banner' | 'card';
  headline: string;
  body: string;
  cta_label: string;
  image_url?: string;
  badge: string;
  destination_url: string;
  verticals_json: string;
  cities_json: string;
  countries_json: string;
  modules_json: string;
  placements_json: string;
  locales_json: string;
  created_at: number;
  updated_at: number;
}

interface KvStatsRecord {
  impressions: number;
  clicks: number;
  spend_cents: number;
}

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

async function kvGetJson<T>(kv: KVNamespace, key: string, fallback: T): Promise<T> {
  const raw = await kv.get(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function kvGetWallet(kv: KVNamespace, advertiserId: string): Promise<KvWallet> {
  return kvGetJson<KvWallet>(kv, `ad:wallet:${advertiserId}`, {
    advertiser_id: advertiserId,
    currency: 'USD',
    balance_cents: 0,
    reserved_cents: 0,
    lifetime_spend_cents: 0,
    updated_at: Math.floor(Date.now() / 1000),
  });
}

async function kvGetCampaigns(kv: KVNamespace): Promise<KvCampaignRecord[]> {
  return kvGetJson<KvCampaignRecord[]>(kv, 'ad:campaigns:all', []);
}

async function kvServeTargetedAd(
  kv: KVNamespace,
  opts: { req: AdServeRequest; adOrigin: string; signingSecret: string },
) {
  const campaigns = await kvGetCampaigns(kv);
  if (campaigns.length === 0) return { filled: false, ad: null, ttl_seconds: 60 };

  const dayKey = new Date().toISOString().slice(0, 10);
  const nowSec = Math.floor(Date.now() / 1000);
  const walletCache = new Map<string, number>();

  const candidates: KvCampaignRecord[] = [];
  for (const row of campaigns) {
    if (row.status !== 'active') continue;
    const spentToday = row.spent_day_key === dayKey ? row.spent_today_cents : 0;
    if (spentToday + row.bid_cents > row.daily_budget_cents) continue;
    if (row.spent_total_cents + row.bid_cents > row.total_budget_cents) continue;
    if (!walletCache.has(row.advertiser_id)) {
      const w = await kvGetWallet(kv, row.advertiser_id);
      walletCache.set(row.advertiser_id, w.balance_cents);
    }
    if ((walletCache.get(row.advertiser_id) ?? 0) < row.bid_cents) continue;
    if (
      matchesTargeting(
        {
          campaign_id: row.id,
          advertiser_id: row.advertiser_id,
          advertiser_name: row.advertiser_name,
          billing_model: row.billing_model,
          bid_cents: row.bid_cents,
          daily_budget_cents: row.daily_budget_cents,
          total_budget_cents: row.total_budget_cents,
          spent_today_cents: row.spent_today_cents,
          spent_total_cents: row.spent_total_cents,
          spent_day_key: row.spent_day_key,
          starts_at: null,
          ends_at: null,
          balance_cents: walletCache.get(row.advertiser_id) ?? 0,
          creative_id: row.creative_id,
          format: row.format,
          headline: row.headline,
          body: row.body,
          cta_label: row.cta_label,
          image_url: row.image_url ?? null,
          badge: row.badge,
          destination_url: row.destination_url,
          verticals_json: row.verticals_json,
          cities_json: row.cities_json,
          countries_json: row.countries_json,
          modules_json: row.modules_json,
          placements_json: row.placements_json,
          locales_json: row.locales_json,
        },
        opts.req,
      )
    ) {
      candidates.push(row);
    }
  }

  candidates.sort((a, b) => b.bid_cents - a.bid_cents);
  const winner = candidates[0];
  if (!winner) return { filled: false, ad: null, ttl_seconds: 60 };

  const impressionId = `imp_${crypto.randomUUID()}`;
  const expiresAt = nowSec + 1800;
  const token = await signAdToken(opts.signingSecret, {
    imp: impressionId,
    cmp: winner.id,
    crt: winner.creative_id,
    tnt: opts.req.tenant_id,
    exp: expiresAt,
  });

  const stats = await kvGetJson<KvStatsRecord>(kv, `ad:stats:${winner.advertiser_id}`, {
    impressions: 0,
    clicks: 0,
    spend_cents: 0,
  });
  stats.impressions += 1;
  await kv.put(`ad:stats:${winner.advertiser_id}`, JSON.stringify(stats));

  const origin = opts.adOrigin.replace(/\/$/, '');
  return {
    filled: true,
    ad: {
      impression_id: impressionId,
      campaign_id: winner.id,
      creative_id: winner.creative_id,
      advertiser_name: winner.advertiser_name,
      headline: winner.headline,
      body: winner.body,
      cta_label: winner.cta_label,
      image_url: winner.image_url,
      badge: winner.badge || 'Sponsored',
      click_url: `${origin}/track/click/${encodeURIComponent(token)}`,
      impression_url: `${origin}/track/impression?t=${encodeURIComponent(token)}`,
      format: winner.format,
      expires_at: expiresAt,
    },
    ttl_seconds: 300,
  };
}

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
    const adOrigin = c.env.AD_ORIGIN || new URL(c.req.url).origin;
    if (!c.env.DB) {
      const res = await kvServeTargetedAd(c.env.KV, {
        req,
        adOrigin,
        signingSecret: adTokenSecret(c.env),
      });
      return c.json(res);
    }

    const { ipHash, uaHash } = await hashVisitorSignals(
      c.req.header('CF-Connecting-IP') || '127.0.0.1',
      c.req.header('User-Agent') || 'unknown',
    );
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
    const adOrigin = c.env.AD_ORIGIN || new URL(c.req.url).origin;
    if (!c.env.DB) {
      const res = await kvServeTargetedAd(c.env.KV, {
        req,
        adOrigin,
        signingSecret: adTokenSecret(c.env),
      });
      return c.json(res);
    }

    const { ipHash, uaHash } = await hashVisitorSignals(
      c.req.header('CF-Connecting-IP') || '127.0.0.1',
      c.req.header('User-Agent') || 'unknown',
    );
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
    if (c.env.DB) {
      await c.env.DB.prepare('UPDATE ad_impressions SET viewed_at = COALESCE(viewed_at, ?) WHERE id = ?')
        .bind(nowSec, verified.payload.imp)
        .run();
    } else {
      await c.env.KV.put(`ad:imp:view:${verified.payload.imp}`, String(nowSec), { expirationTtl: 86400 });
    }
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

    const kvKey = `click:used:${imp}`;
    const alreadyClickedKv = await c.env.KV.get(kvKey);
    const ipRateKey = `click:rate:${await sha256Hex(`${ip}:${cmp}`)}`;
    const recentIpClicks = Number((await c.env.KV.get(ipRateKey)) || 0);

    if (!c.env.DB) {
      const campaigns = await kvGetCampaigns(c.env.KV);
      const cmpRow = campaigns.find((item) => item.id === cmp && item.creative_id === crt);
      if (!cmpRow) return c.json({ ok: false, error: 'creative_not_found' }, 404);

      const duplicate = Boolean(alreadyClickedKv);
      const valid = !duplicate && !isBotUserAgent(ua) && recentIpClicks < 5;
      let billedCents = 0;

      if (valid && cmpRow.billing_model === 'cpc') {
        const wallet = await kvGetWallet(c.env.KV, cmpRow.advertiser_id);
        const bid = Number(cmpRow.bid_cents || 0);
        const spentToday = cmpRow.spent_day_key === dayKey ? Number(cmpRow.spent_today_cents || 0) : 0;
        const withinDaily = spentToday + bid <= Number(cmpRow.daily_budget_cents || 0);
        const withinTotal = Number(cmpRow.spent_total_cents || 0) + bid <= Number(cmpRow.total_budget_cents || 0);

        if (wallet.balance_cents >= bid && withinDaily && withinTotal) {
          billedCents = bid;
          wallet.balance_cents -= bid;
          wallet.lifetime_spend_cents += bid;
          wallet.updated_at = nowSec;
          await c.env.KV.put(`ad:wallet:${cmpRow.advertiser_id}`, JSON.stringify(wallet));

          cmpRow.spent_today_cents = spentToday + bid;
          cmpRow.spent_day_key = dayKey;
          cmpRow.spent_total_cents += bid;
          cmpRow.updated_at = nowSec;
          await c.env.KV.put('ad:campaigns:all', JSON.stringify(campaigns));

          const stats = await kvGetJson<KvStatsRecord>(c.env.KV, `ad:stats:${cmpRow.advertiser_id}`, {
            impressions: 0,
            clicks: 0,
            spend_cents: 0,
          });
          stats.clicks += 1;
          stats.spend_cents += bid;
          await c.env.KV.put(`ad:stats:${cmpRow.advertiser_id}`, JSON.stringify(stats));
        }
      }

      if (!duplicate) {
        await c.env.KV.put(kvKey, '1', { expirationTtl: 86400 });
        await c.env.KV.put(ipRateKey, String(recentIpClicks + 1), { expirationTtl: 3600 });
      }

      if (c.req.query('mode') === 'json') {
        return c.json({
          ok: valid,
          impression_id: imp,
          billed_cents: billedCents,
          duplicate,
          fraud_flagged: !valid,
          redirect_url: cmpRow.destination_url,
        });
      }
      return c.redirect(cmpRow.destination_url, 302);
    }

    const creative = await c.env.DB.prepare(
      `SELECT cr.destination_url, c.advertiser_id, c.billing_model, c.bid_cents, c.daily_budget_cents, c.total_budget_cents, c.spent_today_cents, c.spent_total_cents, c.spent_day_key
       FROM creatives cr JOIN campaigns c ON c.id = cr.campaign_id WHERE cr.id = ? AND c.id = ?`,
    )
      .bind(crt, cmp)
      .first<Record<string, any>>();
    if (!creative) return c.json({ ok: false, error: 'creative_not_found' }, 404);

    // Check single-use replay via KV + D1 unique impression_id constraint
    const existingClick = alreadyClickedKv
      ? { id: 'kv' }
      : await c.env.DB.prepare('SELECT id FROM ad_clicks WHERE impression_id = ?').bind(imp).first();

    const fraudFlags: string[] = [];
    if (existingClick) fraudFlags.push('duplicate_click');
    if (isBotUserAgent(ua)) fraudFlags.push('bot_ua');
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

  // Advertiser SSO: public_pkce against id.chth.wtf or first_party against id.chth.me
  app.get('/api/auth/chth/start', async (c) => {
    const origin = (c.env.AD_ORIGIN || new URL(c.req.url).origin).replace(/\/$/, '');
    const idOrigin = (c.env.CHTH_ID_ORIGIN || identityOriginFromApp(platformOrigins().app)).replace(/\/$/, '');
    const usePublicPkce = c.env.AUTH_MODE === 'public_pkce' || !c.env.SOURCE_SECRET_AD;
    const redirectUri = `${origin}/api/auth/chth/callback`;

    const flow = usePublicPkce
      ? await createTenantSso({ clientId: `cafe_origin:${origin}`, idOrigin }).start(redirectUri)
      : await createFirstPartySso({
          clientId: 'ad',
          secret: c.env.SOURCE_SECRET_AD || 'dev-ad-secret-123456',
          idOrigin,
        }).start(redirectUri);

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
    const flow = JSON.parse(raw) as { state: string; verifier: string; nonce?: string };
    const code = c.req.query('code');
    const state = c.req.query('state');
    if (!code || state !== flow.state) return c.text('Invalid OAuth callback', 400);

    const origin = (c.env.AD_ORIGIN || new URL(c.req.url).origin).replace(/\/$/, '');
    const idOrigin = (c.env.CHTH_ID_ORIGIN || identityOriginFromApp(platformOrigins().app)).replace(/\/$/, '');
    const idFetcher = c.env.ID ? ((input: RequestInfo | URL, init?: RequestInit) => c.env.ID!.fetch(input as any, init as any)) : undefined;
    const usePublicPkce = c.env.AUTH_MODE === 'public_pkce' || !c.env.SOURCE_SECRET_AD;
    const redirectUri = `${origin}/api/auth/chth/callback`;

    let account: { account_id: string; name: string; email?: string };
    if (usePublicPkce) {
      const { claims } = await createTenantSso({
        clientId: `cafe_origin:${origin}`,
        idOrigin,
        fetch: idFetcher,
      }).exchangeAndVerify({
        code,
        codeVerifier: flow.verifier,
        redirectUri,
        audience: origin,
        nonce: flow.nonce,
      });
      account = {
        account_id: String(claims.sub),
        name: String(claims.name || 'Advertiser'),
        email: claims.email ? String(claims.email) : undefined,
      };
    } else {
      const sso = createFirstPartySso({
        clientId: 'ad',
        secret: c.env.SOURCE_SECRET_AD || 'dev-ad-secret-123456',
        idOrigin,
        fetch: idFetcher,
      });
      const res = await sso.exchange({ code, codeVerifier: flow.verifier, redirectUri });
      account = { account_id: res.account_id, name: res.name, email: res.email };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    let adv: { id: string; chth_account_id: string; company_name: string } | null = null;

    if (c.env.DB) {
      adv = await c.env.DB.prepare('SELECT id, chth_account_id, company_name FROM advertisers WHERE chth_account_id = ?')
        .bind(account.account_id)
        .first<{ id: string; chth_account_id: string; company_name: string }>();

      if (!adv) {
        const advId = `adv_${crypto.randomUUID()}`;
        await c.env.DB.batch([
          c.env.DB.prepare(
            'INSERT INTO advertisers (id, chth_account_id, company_name, contact_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          ).bind(advId, account.account_id, account.name || 'Advertiser', account.email || '', nowSec, nowSec),
          c.env.DB.prepare("INSERT INTO ad_wallets (advertiser_id, currency, balance_cents, reserved_cents, lifetime_spend_cents, updated_at) VALUES (?, 'USD', 0, 0, 0, ?)")
            .bind(advId, nowSec),
        ]);
        adv = { id: advId, chth_account_id: account.account_id, company_name: account.name || 'Advertiser' };
      }
    } else {
      const existingByAcc = await kvGetJson<KvAdvertiser | null>(c.env.KV, `ad:adv:acc:${account.account_id}`, null);
      if (existingByAcc) {
        adv = { id: existingByAcc.id, chth_account_id: existingByAcc.chth_account_id, company_name: existingByAcc.company_name };
      } else {
        const advId = `adv_${crypto.randomUUID()}`;
        const rec: KvAdvertiser = {
          id: advId,
          chth_account_id: account.account_id,
          company_name: account.name || 'Advertiser',
          contact_email: account.email || '',
          status: 'active',
          created_at: nowSec,
          updated_at: nowSec,
        };
        await c.env.KV.put(`ad:adv:acc:${account.account_id}`, JSON.stringify(rec));
        await c.env.KV.put(`ad:adv:id:${advId}`, JSON.stringify(rec));
        await c.env.KV.put(
          `ad:wallet:${advId}`,
          JSON.stringify({ advertiser_id: advId, currency: 'USD', balance_cents: 0, reserved_cents: 0, lifetime_spend_cents: 0, updated_at: nowSec }),
        );
        adv = { id: advId, chth_account_id: rec.chth_account_id, company_name: rec.company_name };
      }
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
      if (c.env.DB) {
        const adv = await c.env.DB.prepare('SELECT id, chth_account_id, company_name FROM advertisers WHERE id = ?')
          .bind(advId)
          .first<{ id: string; chth_account_id: string; company_name: string }>();
        if (adv) c.set('advertiser', adv);
      } else {
        const rec = await kvGetJson<KvAdvertiser | null>(c.env.KV, `ad:adv:id:${advId}`, null);
        if (rec) c.set('advertiser', { id: rec.id, chth_account_id: rec.chth_account_id, company_name: rec.company_name });
      }
    }
    if (!c.get('advertiser')) return c.json({ ok: false, error: 'unauthorized' }, 401);
    await next();
  });

  app.get('/api/advertiser/me', async (c) => {
    const adv = c.get('advertiser')!;
    if (!c.env.DB) {
      const [wallet, allCampaigns, stats] = await Promise.all([
        kvGetWallet(c.env.KV, adv.id),
        kvGetCampaigns(c.env.KV),
        kvGetJson<KvStatsRecord>(c.env.KV, `ad:stats:${adv.id}`, { impressions: 0, clicks: 0, spend_cents: 0 }),
      ]);
      const campaigns = allCampaigns.filter((cmp) => cmp.advertiser_id === adv.id).sort((a, b) => b.created_at - a.created_at);
      return c.json({ advertiser: adv, wallet, campaigns, stats });
    }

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
      if (c.env.DB) {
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
      } else {
        const wallet = await kvGetWallet(c.env.KV, adv.id);
        wallet.balance_cents += amount;
        wallet.updated_at = nowSec;
        await c.env.KV.put(`ad:wallet:${adv.id}`, JSON.stringify(wallet));
      }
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
    const dayKey = new Date().toISOString().slice(0, 10);

    if (!c.env.DB) {
      const existing = await kvGetCampaigns(c.env.KV);
      existing.unshift({
        id: cmpId,
        advertiser_id: adv.id,
        advertiser_name: adv.company_name,
        name,
        status: 'active',
        billing_model: body.billing_model === 'cpm' ? 'cpm' : 'cpc',
        bid_cents: Math.max(5, Math.round(Number(body.bid_cents || 50))),
        daily_budget_cents: Math.max(100, Math.round(Number(body.daily_budget_cents || 2500))),
        total_budget_cents: Math.max(500, Math.round(Number(body.total_budget_cents || 20000))),
        spent_today_cents: 0,
        spent_total_cents: 0,
        spent_day_key: dayKey,
        creative_id: crtId,
        format: body.format === 'card' ? 'card' : 'compact_banner',
        headline,
        body: String(body.body || ''),
        cta_label: String(body.cta_label || 'Learn more'),
        image_url: body.image_url ? String(body.image_url) : undefined,
        badge: String(body.badge || 'Sponsored'),
        destination_url: destUrl,
        verticals_json: JSON.stringify(body.verticals ?? []),
        cities_json: JSON.stringify(body.cities ?? []),
        countries_json: JSON.stringify(body.countries ?? []),
        modules_json: JSON.stringify(body.modules ?? []),
        placements_json: JSON.stringify(body.placements ?? ['admin_banner']),
        locales_json: JSON.stringify(body.locales ?? []),
        created_at: nowSec,
        updated_at: nowSec,
      });
      await c.env.KV.put('ad:campaigns:all', JSON.stringify(existing));
      return c.json({ ok: true, campaignId: cmpId, creativeId: crtId }, 201);
    }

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
        dayKey,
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
