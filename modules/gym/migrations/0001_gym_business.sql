CREATE TABLE IF NOT EXISTS gym_membership_plans (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  price_toman   INTEGER NOT NULL DEFAULT 0,
  duration_days INTEGER NOT NULL DEFAULT 30,
  session_limit INTEGER,
  is_active     INTEGER NOT NULL DEFAULT 1,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gym_memberships (
  id                   TEXT PRIMARY KEY,
  customer_id          TEXT NOT NULL,
  plan_id              TEXT NOT NULL REFERENCES gym_membership_plans(id) ON DELETE RESTRICT,
  status               TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen', 'expired', 'cancelled')),
  starts_at            TEXT NOT NULL,
  expires_at           TEXT NOT NULL,
  remaining_sessions   INTEGER,
  checkin_code         TEXT NOT NULL DEFAULT '',
  external_payment_ref TEXT NOT NULL DEFAULT '',
  frozen_at            TEXT,
  notes                TEXT NOT NULL DEFAULT '',
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gym_memberships_customer ON gym_memberships (customer_id, status);
CREATE INDEX IF NOT EXISTS idx_gym_memberships_code ON gym_memberships (checkin_code);

CREATE TABLE IF NOT EXISTS gym_settings (
  id                     TEXT PRIMARY KEY,
  max_capacity           INTEGER NOT NULL DEFAULT 60,
  anti_passback_minutes  INTEGER NOT NULL DEFAULT 30,
  nutrition_lite_enabled INTEGER NOT NULL DEFAULT 0,
  leaderboard_enabled    INTEGER NOT NULL DEFAULT 0,
  updated_at             TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gym_attendance_events (
  id             TEXT PRIMARY KEY,
  customer_id    TEXT NOT NULL,
  membership_id  TEXT,
  method         TEXT NOT NULL DEFAULT 'desk',
  checked_in_at  TEXT NOT NULL,
  checked_out_at TEXT,
  notes          TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_gym_attendance_customer ON gym_attendance_events (customer_id, checked_in_at);
CREATE INDEX IF NOT EXISTS idx_gym_attendance_open ON gym_attendance_events (checked_out_at, checked_in_at);

CREATE TABLE IF NOT EXISTS gym_shared_routines (
  id            TEXT PRIMARY KEY,
  assignment_id TEXT,
  program_id    TEXT NOT NULL,
  customer_id   TEXT NOT NULL,
  share_token   TEXT NOT NULL UNIQUE,
  notes         TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gym_shared_token ON gym_shared_routines (share_token);

CREATE TABLE IF NOT EXISTS gym_workout_comments (
  id          TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  session_id  TEXT,
  author_id   TEXT NOT NULL DEFAULT 'coach',
  body        TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gym_member_metrics (
  id           TEXT PRIMARY KEY,
  customer_id  TEXT NOT NULL,
  weight_kg    REAL,
  body_fat_pct REAL,
  waist_cm     REAL,
  chest_cm     REAL,
  recorded_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gym_metrics_customer ON gym_member_metrics (customer_id, recorded_at);

CREATE TABLE IF NOT EXISTS gym_progress_photos (
  id           TEXT PRIMARY KEY,
  customer_id  TEXT NOT NULL,
  r2_key       TEXT NOT NULL DEFAULT '',
  content_type TEXT NOT NULL DEFAULT 'image/jpeg',
  data_url     TEXT NOT NULL DEFAULT '',
  caption      TEXT NOT NULL DEFAULT '',
  taken_at     TEXT NOT NULL,
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gym_member_goals (
  id            TEXT PRIMARY KEY,
  customer_id   TEXT NOT NULL,
  title         TEXT NOT NULL,
  target_value  REAL NOT NULL DEFAULT 0,
  current_value REAL NOT NULL DEFAULT 0,
  unit          TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'active',
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gym_nutrition_logs (
  id           TEXT PRIMARY KEY,
  customer_id  TEXT NOT NULL,
  log_date     TEXT NOT NULL,
  water_liters REAL NOT NULL DEFAULT 0,
  protein_g    REAL NOT NULL DEFAULT 0,
  calories     REAL NOT NULL DEFAULT 0,
  notes        TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gym_equipment (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  zone            TEXT NOT NULL DEFAULT 'main',
  status          TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'maintenance', 'out_of_service')),
  last_service_at TEXT,
  notes           TEXT NOT NULL DEFAULT '',
  updated_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gym_maintenance_logs (
  id           TEXT PRIMARY KEY,
  equipment_id TEXT NOT NULL REFERENCES gym_equipment(id) ON DELETE CASCADE,
  issue        TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  created_by   TEXT NOT NULL DEFAULT '',
  resolved_at  TEXT,
  created_at   TEXT NOT NULL
);
