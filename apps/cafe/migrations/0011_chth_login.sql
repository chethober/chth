-- Mirrors the tail of src/services/operationsMigration.ts. Keep both in sync. Release 1.3: customer sign-in with CHTH ID and Telegram updates through @chththcbot.
CREATE TABLE IF NOT EXISTS customer_chth (
  chth_user_id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  telegram_linked INTEGER NOT NULL DEFAULT 0,
  notify_token TEXT,
  allow_transactional INTEGER NOT NULL DEFAULT 0,
  allow_promos INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS order_telegram (
  order_id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  created_at TEXT NOT NULL
);
