-- Mirrors the tail of src/services/operationsMigration.ts. Keep both in sync. Release 1.4: MCP access for customers' own AI agents (read and write grants, per-grant rate limits).
CREATE TABLE IF NOT EXISTS customer_mcp_grants (
  id TEXT PRIMARY KEY,
  chth_user_id TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  origin TEXT NOT NULL,
  can_write INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_mcp_grants_user ON customer_mcp_grants(chth_user_id);
CREATE TABLE IF NOT EXISTS mcp_rate_limits (
  key TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, bucket)
);
