-- CHTH Core Private (`id.chth.me` & `chth.me`) Unified D1 Schema
-- Preserves all existing `chth-id-db` tables from `chth.hub/hub/id/schema.sql`
-- and adds License Authority, BYOC Cloudflare Provisioning, Smart Links, and Audit logs.

-- =========================================================================
-- 1. CENTRAL SSO & IDENTITY (Preserved from chth-id)
-- =========================================================================

CREATE TABLE IF NOT EXISTS accounts (
  id              TEXT PRIMARY KEY,              -- 'usr_' || ulid
  display_name    TEXT NOT NULL,
  avatar_url      TEXT,
  primary_email   TEXT,
  phone_norm      TEXT,
  locale          TEXT NOT NULL DEFAULT 'en',
  plan            TEXT NOT NULL DEFAULT 'free',  -- 'free' | 'pro'
  plan_status     TEXT NOT NULL DEFAULT 'none',  -- 'none' | 'active' | 'grace' | 'expired'
  plan_expires_at INTEGER,                       -- unix seconds
  plan_source     TEXT,
  plan_ver        INTEGER NOT NULL DEFAULT 1,
  merged_into     TEXT,
  created_at      INTEGER NOT NULL,
  disabled_at     INTEGER
);

CREATE TABLE IF NOT EXISTS account_products (
  account_id TEXT NOT NULL REFERENCES accounts(id),
  product    TEXT NOT NULL,                      -- 'app' | 'ad' | 'gym' | 'shop' | 'cafe'
  first_at   INTEGER NOT NULL,
  PRIMARY KEY (account_id, product)
);

CREATE TABLE IF NOT EXISTS telegram_reach (
  telegram_id TEXT PRIMARY KEY,
  blocked     INTEGER NOT NULL DEFAULT 0,
  at          INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS account_aliases (
  alias_id   TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_aliases_account ON account_aliases (account_id);

CREATE TABLE IF NOT EXISTS identities (
  provider       TEXT NOT NULL,                  -- 'google' | 'telegram'
  provider_id    TEXT NOT NULL,
  account_id     TEXT NOT NULL REFERENCES accounts(id),
  email          TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0,
  handle         TEXT,
  profile_json   TEXT,
  linked_at      INTEGER NOT NULL,
  PRIMARY KEY (provider, provider_id)
);
CREATE INDEX IF NOT EXISTS idx_identities_account ON identities (account_id);
CREATE INDEX IF NOT EXISTS idx_identities_email ON identities (lower(email)) WHERE email_verified = 1;

CREATE TABLE IF NOT EXISTS auth_sessions (
  id_hash      TEXT PRIMARY KEY,                 -- SHA-256 of cookie token
  account_id   TEXT NOT NULL REFERENCES accounts(id),
  device_label TEXT NOT NULL,
  ip_country   TEXT,
  sites_json   TEXT NOT NULL DEFAULT '[]',
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_account ON auth_sessions (account_id);

CREATE TABLE IF NOT EXISTS login_requests (
  id                    TEXT PRIMARY KEY,
  kind                  TEXT NOT NULL,           -- 'authorize' | 'oauth_code' | 'google_state' | 'bot_login' | 'link_provider' | 'merge_accounts' | 'cafe_optin'
  client_id             TEXT NOT NULL,
  redirect_uri          TEXT,
  scopes_json           TEXT,
  code_challenge        TEXT,
  match_code            TEXT,
  account_id            TEXT,
  merge_from_account_id TEXT,
  status                TEXT NOT NULL DEFAULT 'pending',
  meta_json             TEXT,
  created_at            INTEGER NOT NULL DEFAULT 0,
  expires_at            INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_requests_expires ON login_requests (expires_at);

CREATE TABLE IF NOT EXISTS cafe_grants (
  account_id          TEXT NOT NULL REFERENCES accounts(id),
  cafe_origin         TEXT NOT NULL,
  cafe_name           TEXT NOT NULL,
  cafe_ref            TEXT NOT NULL,
  scopes_json         TEXT NOT NULL,
  notify_token_hash   TEXT UNIQUE,
  ticket_hash         TEXT UNIQUE,
  ticket_expires_at   INTEGER,
  allow_transactional INTEGER NOT NULL DEFAULT 0,
  allow_promos        INTEGER NOT NULL DEFAULT 0,
  created_at          INTEGER NOT NULL,
  last_used_at        INTEGER NOT NULL,
  revoked_at          INTEGER,
  PRIMARY KEY (account_id, cafe_origin)
);
CREATE INDEX IF NOT EXISTS idx_cafe_grants_ref ON cafe_grants (cafe_ref);

CREATE TABLE IF NOT EXISTS product_notify_prefs (
  account_id      TEXT PRIMARY KEY REFERENCES accounts(id),
  shop_buyer      INTEGER NOT NULL DEFAULT 0,
  shop_seller     INTEGER NOT NULL DEFAULT 0,
  gym_reminders   INTEGER NOT NULL DEFAULT 0,
  security_alerts INTEGER NOT NULL DEFAULT 0,
  updated_at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS guest_order_grants (
  token_hash   TEXT PRIMARY KEY,
  cafe_origin  TEXT NOT NULL,
  cafe_name    TEXT NOT NULL,
  order_id     TEXT NOT NULL,
  order_number TEXT NOT NULL,
  tracking_url TEXT,
  telegram_id  TEXT,
  locale       TEXT NOT NULL DEFAULT 'en',
  stopped      INTEGER NOT NULL DEFAULT 0,
  sends_count  INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL DEFAULT 0,
  expires_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_guest_telegram ON guest_order_grants (telegram_id);

CREATE TABLE IF NOT EXISTS notification_jobs (
  id              TEXT PRIMARY KEY,
  idempotency_key TEXT UNIQUE,
  telegram_id     TEXT NOT NULL,
  account_id      TEXT,
  category        TEXT NOT NULL,
  scope           TEXT,
  cafe_origin     TEXT,
  payload_json    TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'queued',
  attempts        INTEGER NOT NULL DEFAULT 0,
  not_before      INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  sent_at         INTEGER
);
CREATE INDEX IF NOT EXISTS idx_jobs_queue ON notification_jobs (status, not_before);
CREATE INDEX IF NOT EXISTS idx_jobs_cafe ON notification_jobs (cafe_origin, telegram_id, category, created_at);

CREATE TABLE IF NOT EXISTS seen (
  sig TEXT PRIMARY KEY,
  at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL
);

-- =========================================================================
-- 2. JWKS KEY REGISTRY & LICENSE AUTHORITY
-- =========================================================================

CREATE TABLE IF NOT EXISTS signing_keys (
  kid             TEXT PRIMARY KEY,
  purpose         TEXT NOT NULL CHECK (purpose IN ('sso', 'license')),
  public_jwk_json TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired', 'revoked')),
  created_at      INTEGER NOT NULL,
  retired_at      INTEGER
);
CREATE INDEX IF NOT EXISTS idx_signing_keys_purpose ON signing_keys (purpose, status);

-- =========================================================================
-- 3. BYOC CLOUDFLARE PROVISIONING & TENANTS
-- =========================================================================

CREATE TABLE IF NOT EXISTS cf_connections (
  id              TEXT PRIMARY KEY,
  account_id      TEXT NOT NULL REFERENCES accounts(id),
  cf_account_id   TEXT NOT NULL,
  cf_account_name TEXT NOT NULL,
  method          TEXT NOT NULL CHECK (method IN ('token', 'oauth')),
  credentials_enc TEXT NOT NULL,                 -- AES-GCM v2.<kid>.<iv>.<ct> bound to account_id:cf_account_id
  key_version     TEXT NOT NULL DEFAULT 'v2',
  scopes_json     TEXT NOT NULL DEFAULT '[]',
  r2_capable      INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  revoked_at      INTEGER,
  UNIQUE (account_id, cf_account_id)
);
CREATE INDEX IF NOT EXISTS idx_cf_connections_account ON cf_connections (account_id);

CREATE TABLE IF NOT EXISTS cf_oauth_states (
  state_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  verifier   TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cf_oauth_states_exp ON cf_oauth_states (expires_at);

CREATE TABLE IF NOT EXISTS tenants (
  id               TEXT PRIMARY KEY,             -- 'tnt_' || random/ulid
  owner_account_id TEXT NOT NULL REFERENCES accounts(id),
  cf_connection_id TEXT NOT NULL REFERENCES cf_connections(id),
  cf_account_id    TEXT NOT NULL,
  name             TEXT NOT NULL,
  slug             TEXT NOT NULL,
  vertical         TEXT NOT NULL DEFAULT 'cafe' CHECK (vertical IN ('cafe', 'gym', 'salon', 'retail', 'clinic', 'general')),
  city             TEXT NOT NULL DEFAULT '',
  country          TEXT NOT NULL DEFAULT '',
  script_name      TEXT NOT NULL,
  d1_database_id   TEXT,
  kv_namespace_id  TEXT,
  r2_bucket_name   TEXT,
  r2_enabled       INTEGER NOT NULL DEFAULT 0,
  custom_domain    TEXT,
  url              TEXT,
  desk_url         TEXT,
  admin_url        TEXT,
  deployed_version TEXT,
  status           TEXT NOT NULL DEFAULT 'provisioning' CHECK (status IN ('provisioning', 'live', 'failed', 'suspended')),
  last_error       TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  UNIQUE (cf_account_id, script_name)
);
CREATE INDEX IF NOT EXISTS idx_tenants_owner ON tenants (owner_account_id);
CREATE INDEX IF NOT EXISTS idx_tenants_custom_domain ON tenants (custom_domain);

CREATE TABLE IF NOT EXISTS tenant_deployments (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  release_version TEXT NOT NULL,
  action          TEXT NOT NULL CHECK (action IN ('create', 'update', 'push_license', 'attach_domain', 'delete')),
  status          TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
  detail_json     TEXT NOT NULL DEFAULT '{}',
  started_at      TEXT NOT NULL,
  finished_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_tenant_deployments_tenant ON tenant_deployments (tenant_id, started_at);

CREATE TABLE IF NOT EXISTS licenses (
  id                       TEXT PRIMARY KEY,
  tenant_id                TEXT NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
  owner_account_id         TEXT NOT NULL REFERENCES accounts(id),
  plan_tier                TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'pro', 'enterprise')),
  modules_json             TEXT NOT NULL DEFAULT '[]',
  max_staff                INTEGER NOT NULL DEFAULT 5,
  max_locations            INTEGER NOT NULL DEFAULT 1,
  status                   TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'grace', 'expired', 'revoked')),
  jti                      TEXT NOT NULL UNIQUE,
  jwt_version              INTEGER NOT NULL DEFAULT 1,
  issued_at                INTEGER NOT NULL,
  expires_at               INTEGER NOT NULL,
  grace_until              INTEGER,
  payment_provider         TEXT,
  external_subscription_id TEXT,
  updated_at               INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_licenses_owner ON licenses (owner_account_id);

CREATE TABLE IF NOT EXISTS license_revocations (
  jti        TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL,
  reason     TEXT NOT NULL DEFAULT '',
  revoked_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_license_revocations_tenant ON license_revocations (tenant_id);

-- =========================================================================
-- 4. SMART LINKS & QR REDIRECTOR (chth.me/l/...)
-- =========================================================================

CREATE TABLE IF NOT EXISTS short_links (
  code             TEXT PRIMARY KEY,
  owner_account_id TEXT NOT NULL REFERENCES accounts(id),
  tenant_id        TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  kind             TEXT NOT NULL DEFAULT 'redirect' CHECK (kind IN ('redirect', 'table_qr', 'menu_qr', 'booking_qr', 'campaign')),
  target_url       TEXT NOT NULL,
  metadata_json    TEXT NOT NULL DEFAULT '{}',
  clicks           INTEGER NOT NULL DEFAULT 0,
  active           INTEGER NOT NULL DEFAULT 1,
  expires_at       INTEGER,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_short_links_owner ON short_links (owner_account_id);
CREATE INDEX IF NOT EXISTS idx_short_links_tenant ON short_links (tenant_id);

-- =========================================================================
-- 5. SECURITY AUDIT LOG
-- =========================================================================

CREATE TABLE IF NOT EXISTS audit_log (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_account_id TEXT NOT NULL,
  tenant_id        TEXT,
  action           TEXT NOT NULL,
  detail_json      TEXT NOT NULL DEFAULT '{}',
  created_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_log (actor_account_id, id);
CREATE INDEX IF NOT EXISTS idx_audit_tenant ON audit_log (tenant_id, id);
