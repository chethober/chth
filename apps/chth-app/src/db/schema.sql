-- CHTH dashboard (`chth.app`) D1 schema.
-- Onboarding drafts only. Nothing on chth.app is paid; revenue is ads (`chth-ad`).

CREATE TABLE IF NOT EXISTS onboarding_drafts (
  id               TEXT PRIMARY KEY,
  owner_account_id TEXT NOT NULL UNIQUE,
  vertical         TEXT NOT NULL DEFAULT 'cafe' CHECK (vertical IN ('cafe', 'gym', 'salon', 'retail', 'clinic', 'general')),
  business_name    TEXT NOT NULL DEFAULT '',
  city             TEXT NOT NULL DEFAULT '',
  country          TEXT NOT NULL DEFAULT '',
  modules_json     TEXT NOT NULL DEFAULT '["cafe"]',
  custom_domain    TEXT NOT NULL DEFAULT '',
  step             INTEGER NOT NULL DEFAULT 1,
  updated_at       INTEGER NOT NULL
);
