import type { AdCreativePayload, AdServeRequest, AdServeResponse, AdPlacement, BusinessVertical, ModuleId } from '@chth/types';
import { sha256Hex, signAdToken } from './fraud.ts';

interface CandidateRow {
  campaign_id: string;
  advertiser_id: string;
  advertiser_name: string;
  billing_model: 'cpc' | 'cpm';
  bid_cents: number;
  daily_budget_cents: number;
  total_budget_cents: number;
  spent_today_cents: number;
  spent_total_cents: number;
  spent_day_key: string;
  starts_at: number | null;
  ends_at: number | null;
  balance_cents: number;
  creative_id: string;
  format: 'compact_banner' | 'card';
  headline: string;
  body: string;
  cta_label: string;
  image_url: string | null;
  badge: string | null;
  destination_url: string;
  verticals_json: string;
  cities_json: string;
  countries_json: string;
  modules_json: string;
  placements_json: string;
  locales_json: string;
}

function parseArray(raw: string | null | undefined): string[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.map((x) => String(x).toLowerCase()) : [];
  } catch {
    return [];
  }
}

export function matchesTargeting(row: CandidateRow, req: AdServeRequest): boolean {
  const verticals = parseArray(row.verticals_json);
  if (verticals.length > 0 && !verticals.includes(req.vertical.toLowerCase())) return false;

  const cities = parseArray(row.cities_json);
  if (cities.length > 0 && (!req.city || !cities.includes(req.city.toLowerCase()))) return false;

  const countries = parseArray(row.countries_json);
  if (countries.length > 0 && (!req.country || !countries.includes(req.country.toLowerCase()))) return false;

  const placements = parseArray(row.placements_json);
  if (placements.length > 0 && !placements.includes(req.placement.toLowerCase())) return false;

  const locales = parseArray(row.locales_json);
  if (locales.length > 0 && (!req.locale || !locales.includes(req.locale.toLowerCase()))) return false;

  const reqModules = (req.modules ?? []).map((m) => m.toLowerCase());
  const targetModules = parseArray(row.modules_json);
  if (targetModules.length > 0 && !targetModules.some((m) => reqModules.includes(m))) return false;

  return true;
}

export async function serveTargetedAd(
  db: D1Database,
  opts: { req: AdServeRequest; adOrigin: string; signingSecret: string; ipHash: string; uaHash: string },
): Promise<AdServeResponse> {
  const nowSec = Math.floor(Date.now() / 1000);
  const dayKey = new Date().toISOString().slice(0, 10);

  const { results } = await db
    .prepare(
      `SELECT
         c.id AS campaign_id, c.advertiser_id, a.company_name AS advertiser_name,
         c.billing_model, c.bid_cents, c.daily_budget_cents, c.total_budget_cents,
         c.spent_today_cents, c.spent_total_cents, c.spent_day_key, c.starts_at, c.ends_at,
         w.balance_cents,
         cr.id AS creative_id, cr.format, cr.headline, cr.body, cr.cta_label, cr.image_url, cr.badge, cr.destination_url,
         tr.verticals_json, tr.cities_json, tr.countries_json, tr.modules_json, tr.placements_json, tr.locales_json
       FROM campaigns c
       JOIN advertisers a ON a.id = c.advertiser_id AND a.status = 'active'
       JOIN ad_wallets w ON w.advertiser_id = a.id AND w.balance_cents >= c.bid_cents
       JOIN creatives cr ON cr.campaign_id = c.id AND cr.status = 'active'
       JOIN targeting_rules tr ON tr.campaign_id = c.id
       WHERE c.status = 'active'
       ORDER BY c.bid_cents DESC
       LIMIT 50`,
    )
    .all<CandidateRow>();

  const eligible = (results ?? []).filter((row) => {
    if (row.starts_at && nowSec < row.starts_at) return false;
    if (row.ends_at && nowSec > row.ends_at) return false;
    const spentToday = row.spent_day_key === dayKey ? row.spent_today_cents : 0;
    if (spentToday + row.bid_cents > row.daily_budget_cents) return false;
    if (row.spent_total_cents + row.bid_cents > row.total_budget_cents) return false;
    return matchesTargeting(row, opts.req);
  });

  if (eligible.length === 0) {
    return { filled: false, ad: null, ttl_seconds: 60 };
  }

  // Pick top bidder (already ordered by bid_cents DESC; slight jitter among top 2 could be added later)
  const winner = eligible[0];
  const impressionId = `imp_${crypto.randomUUID()}`;
  const expiresAt = nowSec + 1800; // 30-min token validity
  const token = await signAdToken(opts.signingSecret, {
    imp: impressionId,
    cmp: winner.campaign_id,
    crt: winner.creative_id,
    tnt: opts.req.tenant_id,
    exp: expiresAt,
  });

  await db
    .prepare(
      `INSERT INTO ad_impressions (id, campaign_id, creative_id, tenant_id, tenant_vertical, tenant_city, tenant_country, placement, token_hash, ip_hash, ua_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      impressionId,
      winner.campaign_id,
      winner.creative_id,
      opts.req.tenant_id,
      opts.req.vertical,
      opts.req.city || '',
      opts.req.country || '',
      opts.req.placement,
      await sha256Hex(token),
      opts.ipHash,
      opts.uaHash,
      nowSec,
    )
    .run();

  const origin = opts.adOrigin.replace(/\/$/, '');
  const ad: AdCreativePayload = {
    impression_id: impressionId,
    campaign_id: winner.campaign_id,
    creative_id: winner.creative_id,
    advertiser_name: winner.advertiser_name,
    headline: winner.headline,
    body: winner.body,
    cta_label: winner.cta_label,
    image_url: winner.image_url ?? undefined,
    badge: winner.badge ?? 'Sponsored',
    click_url: `${origin}/track/click/${encodeURIComponent(token)}`,
    impression_url: `${origin}/track/impression?t=${encodeURIComponent(token)}`,
    format: winner.format,
    expires_at: expiresAt,
  };

  return { filled: true, ad, ttl_seconds: 300 };
}

export function parseServeQuery(url: URL): AdServeRequest {
  const modulesRaw = url.searchParams.get('modules') || '';
  const modules = modulesRaw
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean) as ModuleId[];
  return {
    tenant_id: url.searchParams.get('tenant_id') || 'unknown',
    vertical: (url.searchParams.get('vertical') || 'general') as BusinessVertical,
    city: url.searchParams.get('city') || undefined,
    country: url.searchParams.get('country') || undefined,
    modules,
    placement: (url.searchParams.get('placement') || 'admin_banner') as AdPlacement,
    locale: url.searchParams.get('locale') || undefined,
  };
}
