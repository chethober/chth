-- Forward-only. Do not edit after it has been applied.
-- Core branding tables (Issue #8): About, address/map, hours, and feedback/partnership inbox.

CREATE TABLE IF NOT EXISTS branding_profile (
  id                     TEXT PRIMARY KEY,
  about_fa               TEXT NOT NULL DEFAULT '',
  about_en               TEXT NOT NULL DEFAULT '',
  story_fa               TEXT NOT NULL DEFAULT '',
  story_en               TEXT NOT NULL DEFAULT '',
  values_json            TEXT NOT NULL DEFAULT '[]',
  team_json              TEXT NOT NULL DEFAULT '[]',
  logo_url               TEXT NOT NULL DEFAULT '',
  cover_url              TEXT NOT NULL DEFAULT '',
  gallery_json           TEXT NOT NULL DEFAULT '[]',
  social_json            TEXT NOT NULL DEFAULT '{}',
  address_json           TEXT NOT NULL DEFAULT '{}',
  holiday_overrides_json TEXT NOT NULL DEFAULT '[]',
  consent_fa             TEXT NOT NULL DEFAULT 'ارسال این فرم به معنای موافقت با ذخیره موقت اطلاعات تماس برای پیگیری پیام است.',
  consent_en             TEXT NOT NULL DEFAULT 'By submitting this form, you consent to temporary storage of your contact details for follow-up.',
  retention_days         INTEGER NOT NULL DEFAULT 365 CHECK (retention_days >= 1 AND retention_days <= 3650),
  quiet_hours_start      TEXT NOT NULL DEFAULT '',
  quiet_hours_end        TEXT NOT NULL DEFAULT '',
  updated_at             TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS branding_hours (
  weekday    INTEGER PRIMARY KEY CHECK (weekday >= 0 AND weekday <= 6),
  open_time  TEXT NOT NULL DEFAULT '09:00',
  close_time TEXT NOT NULL DEFAULT '21:00',
  is_closed  INTEGER NOT NULL DEFAULT 0,
  note_fa    TEXT NOT NULL DEFAULT '',
  note_en    TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS branding_inbox (
  id              TEXT PRIMARY KEY,
  kind            TEXT NOT NULL CHECK (kind IN ('feedback', 'partnership')),
  subtype         TEXT NOT NULL DEFAULT '',
  sender_name     TEXT NOT NULL DEFAULT '',
  company_name    TEXT NOT NULL DEFAULT '',
  contact         TEXT NOT NULL DEFAULT '',
  rating          INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  reference_code  TEXT NOT NULL DEFAULT '',
  links_json      TEXT NOT NULL DEFAULT '[]',
  message         TEXT NOT NULL,
  attachment_url  TEXT NOT NULL DEFAULT '',
  consent_accepted INTEGER NOT NULL DEFAULT 1,
  status          TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved', 'archived')),
  assignee_id     TEXT,
  internal_notes  TEXT NOT NULL DEFAULT '',
  ip_hash         TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  expires_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_branding_inbox_status ON branding_inbox (status, created_at);
CREATE INDEX IF NOT EXISTS idx_branding_inbox_kind ON branding_inbox (kind, created_at);
CREATE INDEX IF NOT EXISTS idx_branding_inbox_expires ON branding_inbox (expires_at);

INSERT OR IGNORE INTO branding_profile (id, updated_at)
VALUES ('default', '2026-01-01T00:00:00.000Z');

INSERT OR IGNORE INTO branding_hours (weekday, open_time, close_time, is_closed, note_fa, note_en) VALUES
  (6, '09:00', '21:00', 0, '', ''),
  (0, '09:00', '21:00', 0, '', ''),
  (1, '09:00', '21:00', 0, '', ''),
  (2, '09:00', '21:00', 0, '', ''),
  (3, '09:00', '21:00', 0, '', ''),
  (4, '09:00', '22:00', 0, '', ''),
  (5, '10:00', '20:00', 0, '', '');
