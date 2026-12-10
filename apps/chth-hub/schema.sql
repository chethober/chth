-- CHTH hub database (D1). Apply with: npm run db:init (or db:init:local).

-- Everything products report: one row per event. `uid` is a per-product pseudonym, never a raw
-- Telegram or account id; `data` is a small JSON object of counts and ids.
CREATE TABLE IF NOT EXISTS events (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  source   TEXT    NOT NULL,
  type     TEXT    NOT NULL,
  uid      TEXT,
  at       INTEGER NOT NULL,
  data     TEXT    NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_events_source_type_at ON events (source, type, at);
CREATE INDEX IF NOT EXISTS idx_events_type_at ON events (type, at);
CREATE INDEX IF NOT EXISTS idx_events_source_uid ON events (source, uid) WHERE uid IS NOT NULL;

-- The first time each pseudonymous user was seen per product, for new-user counts.
CREATE TABLE IF NOT EXISTS users (
  source   TEXT    NOT NULL,
  uid      TEXT    NOT NULL,
  first_at INTEGER NOT NULL,
  last_at  INTEGER NOT NULL,
  PRIMARY KEY (source, uid)
);
CREATE INDEX IF NOT EXISTS idx_users_first ON users (source, first_at);
CREATE INDEX IF NOT EXISTS idx_users_last ON users (source, last_at);

-- Signatures of accepted requests, so a captured request can't be replayed. Pruned daily.
CREATE TABLE IF NOT EXISTS seen (
  sig TEXT PRIMARY KEY,
  at  INTEGER NOT NULL
);

-- Stats the hub pulls from sites (GET /internal/stats), newest per site shown in the bot.
CREATE TABLE IF NOT EXISTS snapshots (
  source TEXT    NOT NULL,
  at     INTEGER NOT NULL,
  data   TEXT    NOT NULL,
  PRIMARY KEY (source, at)
);

-- Small key/value state: alert switches, last digest day, alert de-duplication.
CREATE TABLE IF NOT EXISTS state (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
