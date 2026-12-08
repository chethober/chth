import type { BusinessVertical, ModuleId } from './license.ts';

export const AD_PLACEMENTS = [
  'admin_banner',
  'admin_sidebar',
  'admin_card',
] as const;

export type AdPlacement = (typeof AD_PLACEMENTS)[number];

export type AdFormat = 'compact_banner' | 'card';

export type CampaignBillingModel = 'cpc' | 'cpm';

export type CampaignStatus =
  | 'draft'
  | 'active'
  | 'paused'
  | 'exhausted'
  | 'archived';

export interface AdServeRequest {
  tenant_id: string;
  vertical: BusinessVertical;
  city?: string;
  country?: string;
  modules?: ModuleId[];
  placement: AdPlacement;
  locale?: string;
}

export interface AdCreativePayload {
  impression_id: string;
  campaign_id: string;
  creative_id: string;
  advertiser_name: string;
  headline: string;
  body: string;
  cta_label: string;
  image_url?: string;
  badge?: string;
  click_url: string;
  impression_url: string;
  format: AdFormat;
  expires_at: number;
}

export interface AdServeResponse {
  filled: boolean;
  ad: AdCreativePayload | null;
  ttl_seconds: number;
}

export interface AdTrackResult {
  ok: boolean;
  impression_id: string;
  billed_cents: number;
  duplicate?: boolean;
  fraud_flagged?: boolean;
  redirect_url?: string;
  error?: string;
}

export interface CampaignTargeting {
  verticals: BusinessVertical[];
  cities: string[];
  countries: string[];
  modules: ModuleId[];
  placements: AdPlacement[];
  locales: string[];
}

export interface Campaign {
  id: string;
  advertiser_id: string;
  name: string;
  status: CampaignStatus;
  billing_model: CampaignBillingModel;
  bid_cents: number;
  daily_budget_cents: number;
  total_budget_cents: number;
  spent_today_cents: number;
  spent_total_cents: number;
  spent_day_key: string;
  starts_at: number | null;
  ends_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface Creative {
  id: string;
  campaign_id: string;
  format: AdFormat;
  headline: string;
  body: string;
  cta_label: string;
  image_url: string | null;
  badge: string | null;
  destination_url: string;
  status: 'active' | 'paused' | 'rejected';
  created_at: number;
  updated_at: number;
}

export interface AdvertiserWallet {
  advertiser_id: string;
  currency: string;
  balance_cents: number;
  reserved_cents: number;
  lifetime_spend_cents: number;
  updated_at: number;
}
