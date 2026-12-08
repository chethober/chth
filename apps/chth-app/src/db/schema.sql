-- CHTH Business OS Control Plane UI (`chth.app`) D1 Schema
-- Holds onboarding drafts, commercial subscriptions, and invoices.
-- Cloudflare connections, tenant deployment records, and LICENSE_JWT authority live in `chth.me/id`.

CREATE TABLE IF NOT EXISTS subscriptions (
  id                       TEXT PRIMARY KEY,     -- 'sub_' || uuid
  owner_account_id         TEXT NOT NULL,        -- 'usr_...' from id.chth.me
  tenant_id                TEXT NOT NULL UNIQUE, -- 'tnt_...' in chth.me/id
  plan_tier                TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'pro', 'enterprise')),
  modules_json             TEXT NOT NULL DEFAULT '[]',
  billing_cycle            TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'annual')),
  amount_cents             INTEGER NOT NULL DEFAULT 0,
  currency                 TEXT NOT NULL DEFAULT 'USD',
  payment_provider         TEXT NOT NULL DEFAULT 'manual' CHECK (payment_provider IN ('stripe', 'zarinpal', 'crypto', 'manual')),
  external_subscription_id TEXT,
  status                   TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('trialing', 'active', 'past_due', 'canceled', 'expired')),
  current_period_start     INTEGER NOT NULL,
  current_period_end       INTEGER NOT NULL,
  created_at               INTEGER NOT NULL,
  updated_at               INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_owner ON subscriptions (owner_account_id);

CREATE TABLE IF NOT EXISTS invoices (
  id                  TEXT PRIMARY KEY,          -- 'inv_' || uuid
  subscription_id     TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  owner_account_id    TEXT NOT NULL,
  tenant_id           TEXT NOT NULL,
  amount_cents        INTEGER NOT NULL,
  currency            TEXT NOT NULL DEFAULT 'USD',
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'void', 'refunded')),
  payment_provider    TEXT NOT NULL,
  external_payment_id TEXT,
  paid_at             INTEGER,
  created_at          INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_invoices_owner ON invoices (owner_account_id, created_at);
CREATE INDEX IF NOT EXISTS idx_invoices_sub ON invoices (subscription_id);

CREATE TABLE IF NOT EXISTS onboarding_drafts (
  id               TEXT PRIMARY KEY,
  owner_account_id TEXT NOT NULL UNIQUE,
  vertical         TEXT NOT NULL DEFAULT 'cafe' CHECK (vertical IN ('cafe', 'gym', 'salon', 'retail', 'clinic', 'general')),
  business_name    TEXT NOT NULL DEFAULT '',
  city             TEXT NOT NULL DEFAULT '',
  country          TEXT NOT NULL DEFAULT '',
  modules_json     TEXT NOT NULL DEFAULT '["cafe-menu","inventory"]',
  custom_domain    TEXT NOT NULL DEFAULT '',
  step             INTEGER NOT NULL DEFAULT 1,
  updated_at       INTEGER NOT NULL
);
