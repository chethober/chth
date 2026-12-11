-- ============================================================================
-- Migration: 0012_mcp_grants.sql
-- Agent grants for the MCP endpoint (POST /mcp): a person signs in with CHTH ID, creates a grant
-- in the app and pastes its token into their own AI agent. Only the SHA-256 of the token is kept.
-- mcp_audit is one row per tool call (tool name and outcome, never arguments or results); it
-- feeds the per-grant rate limit and is pruned after 30 days by the cron trigger.
-- ============================================================================

CREATE TABLE IF NOT EXISTS mcp_grants (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    token_prefix TEXT NOT NULL,
    access TEXT NOT NULL CHECK (access IN ('read', 'write')),
    created_at TEXT NOT NULL,
    expires_at TEXT,
    last_used_at TEXT,
    revoked_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mcp_grants_user ON mcp_grants(user_id);

CREATE TABLE IF NOT EXISTS mcp_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    grant_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    tool TEXT NOT NULL,
    is_write INTEGER NOT NULL DEFAULT 0,
    ok INTEGER NOT NULL,
    error TEXT,
    ms INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mcp_audit_grant_time ON mcp_audit(grant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_mcp_audit_time ON mcp_audit(created_at);
