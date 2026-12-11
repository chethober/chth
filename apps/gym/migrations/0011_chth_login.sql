-- ============================================================================
-- Migration: 0011_chth_login.sql
-- Sign-in moves to CHTH ID (id.chth.wtf): every account is bound to its usr_<ulid>.
-- Existing Google users are matched by their verified email at their first CHTH sign-in.
-- ============================================================================

ALTER TABLE users ADD COLUMN chth_user_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_chth_user_id ON users(chth_user_id) WHERE chth_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(lower(email));
