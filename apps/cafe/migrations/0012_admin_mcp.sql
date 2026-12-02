-- Mirrors the tail of src/services/operationsMigration.ts. Keep both in sync. Release 1.5.0: admin MCP grants (staff AI agents) and shared rate limits.
CREATE TABLE IF NOT EXISTS admin_mcp_grants (
  id TEXT PRIMARY KEY,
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
CREATE INDEX IF NOT EXISTS idx_admin_mcp_grants_origin ON admin_mcp_grants(origin);
CREATE TABLE IF NOT EXISTS mcp_rate_limits (
  key TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, bucket)
);
