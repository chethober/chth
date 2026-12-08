-- CHTH B2B Ad Network (`chth.ad`) D1 Schema

CREATE TABLE IF NOT EXISTS advertisers (
  id              TEXT PRIMARY KEY,              -- 'adv_' || uuid
  chth_account_id TEXT NOT NULL UNIQUE,          -- 'usr_...' from id.chth.me
  company_name    TEXT NOT NULL,
  website_url     TEXT NOT NULL DEFAULT '',
  contact_email   TEXT NOT NULL DEFAULT '',
  vertical        TEXT NOT NULL DEFAULT 'general',
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'suspended')),
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_wallets (
  advertiser_id        TEXT PRIMARY KEY REFERENCES advertisers(id) ON DELETE CASCADE,
  currency             TEXT NOT NULL DEFAULT 'USD',
  balance_cents        INTEGER NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  reserved_cents       INTEGER NOT NULL DEFAULT 0 CHECK (reserved_cents >= 0),
  lifetime_spend_cents INTEGER NOT NULL DEFAULT 0,
  updated_at           INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id                  TEXT PRIMARY KEY,
  advertiser_id       TEXT NOT NULL REFERENCES advertisers(id) ON DELETE CASCADE,
  kind                TEXT NOT NULL CHECK (kind IN ('topup', 'click_charge', 'impression_charge', 'refund', 'adjustment')),
  amount_cents        INTEGER NOT NULL,          -- positive for credit, negative for charge
  balance_after_cents INTEGER NOT NULL,
  payment_provider    TEXT,
  external_ref        TEXT,
  campaign_id         TEXT,
  note                TEXT NOT NULL DEFAULT '',
  created_at          INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_advertiser ON wallet_transactions (advertiser_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_tx_ext_ref ON wallet_transactions (payment_provider, external_ref) WHERE external_ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS campaigns (
  id                 TEXT PRIMARY KEY,           -- 'cmp_' || uuid
  advertiser_id      TEXT NOT NULL REFERENCES advertisers(id) ON DELETE CASCADE,
  name               TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'exhausted', 'archived')),
  billing_model      TEXT NOT NULL DEFAULT 'cpc' CHECK (billing_model IN ('cpc', 'cpm')),
  bid_cents          INTEGER NOT NULL CHECK (bid_cents > 0),
  daily_budget_cents INTEGER NOT NULL CHECK (daily_budget_cents > 0),
  total_budget_cents INTEGER NOT NULL CHECK (total_budget_cents > 0),
  spent_today_cents  INTEGER NOT NULL DEFAULT 0,
  spent_total_cents  INTEGER NOT NULL DEFAULT 0,
  spent_day_key      TEXT NOT NULL DEFAULT '',   -- YYYY-MM-DD UTC
  starts_at          INTEGER,
  ends_at            INTEGER,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_campaigns_advertiser ON campaigns (advertiser_id, status);
CREATE INDEX IF NOT EXISTS idx_campaigns_active ON campaigns (status, billing_model);

CREATE TABLE IF NOT EXISTS creatives (
  id              TEXT PRIMARY KEY,              -- 'crt_' || uuid
  campaign_id     TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  format          TEXT NOT NULL DEFAULT 'compact_banner' CHECK (format IN ('compact_banner', 'card')),
  headline        TEXT NOT NULL,
  body            TEXT NOT NULL,
  cta_label       TEXT NOT NULL DEFAULT 'Learn more',
  image_url       TEXT,
  badge           TEXT DEFAULT 'Sponsored',
  destination_url TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'rejected')),
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_creatives_campaign ON creatives (campaign_id, status);

CREATE TABLE IF NOT EXISTS targeting_rules (
  id              TEXT PRIMARY KEY,
  campaign_id     TEXT NOT NULL UNIQUE REFERENCES campaigns(id) ON DELETE CASCADE,
  verticals_json  TEXT NOT NULL DEFAULT '[]',    -- empty array = all verticals
  cities_json     TEXT NOT NULL DEFAULT '[]',    -- empty array = all cities
  countries_json  TEXT NOT NULL DEFAULT '[]',    -- empty array = all countries
  modules_json    TEXT NOT NULL DEFAULT '[]',    -- empty array = all modules
  placements_json TEXT NOT NULL DEFAULT '["admin_banner"]',
  locales_json    TEXT NOT NULL DEFAULT '[]'     -- empty array = all locales
);

CREATE TABLE IF NOT EXISTS ad_impressions (
  id              TEXT PRIMARY KEY,              -- 'imp_' || uuid
  campaign_id     TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  creative_id     TEXT NOT NULL REFERENCES creatives(id) ON DELETE CASCADE,
  tenant_id       TEXT NOT NULL,
  tenant_vertical TEXT NOT NULL DEFAULT '',
  tenant_city     TEXT NOT NULL DEFAULT '',
  tenant_country  TEXT NOT NULL DEFAULT '',
  placement       TEXT NOT NULL,
  token_hash      TEXT NOT NULL UNIQUE,
  ip_hash         TEXT NOT NULL DEFAULT '',
  ua_hash         TEXT NOT NULL DEFAULT '',
  viewed_at       INTEGER,
  billed_cents    INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_impressions_campaign ON ad_impressions (campaign_id, created_at);
CREATE INDEX IF NOT EXISTS idx_impressions_tenant ON ad_impressions (tenant_id, created_at);

CREATE TABLE IF NOT EXISTS ad_clicks (
  id               TEXT PRIMARY KEY,             -- 'clk_' || uuid
  impression_id    TEXT NOT NULL UNIQUE REFERENCES ad_impressions(id) ON DELETE CASCADE,
  campaign_id      TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  creative_id      TEXT NOT NULL REFERENCES creatives(id) ON DELETE CASCADE,
  tenant_id        TEXT NOT NULL,
  ip_hash          TEXT NOT NULL DEFAULT '',
  ua_hash          TEXT NOT NULL DEFAULT '',
  fraud_flags_json TEXT NOT NULL DEFAULT '[]',
  valid            INTEGER NOT NULL DEFAULT 1,
  billed_cents     INTEGER NOT NULL DEFAULT 0,
  created_at       INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_clicks_campaign ON ad_clicks (campaign_id, valid, created_at);

CREATE TABLE IF NOT EXISTS fraud_blocks (
  key        TEXT PRIMARY KEY,
  reason     TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fraud_blocks_exp ON fraud_blocks (expires_at);
