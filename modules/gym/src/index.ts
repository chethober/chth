import { defineModule } from '@chth/module-sdk';
import fa from './i18n/fa.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };
import { registerGymRoutes } from './routes.ts';

const MIGRATION_0001_GYM_BUSINESS = `CREATE TABLE IF NOT EXISTS gym_membership_plans (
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
`;

/**
 * Gym vertical module. Routes mount under `/api/modules/gym` via `registerGymRoutes`.
 * The standalone personal workout app in `apps/gym` stays deployed until parity (ADR-003).
 */
export const gymModule = defineModule({
  id: 'gym',
  title: { fa: 'باشگاه', en: 'Gym' },
  description: {
    fa: 'مدیریت اعضا و اشتراک، ورود ضدتکرار، کلاس‌ها، ابزار مربی، پیشرفت و نگهداری تجهیزات.',
    en: 'Memberships, anti-passback check-in, classes, coach tools, progress tracking, and equipment maintenance.',
  },
  routeAliases: [],
  migrations: [{ id: '0001_gym_business', sql: MIGRATION_0001_GYM_BUSINESS }],
  registerRoutes: registerGymRoutes,
  permissions: [
    { id: 'gym.exercises.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن حرکت‌ها', en: 'View exercises' } },
    { id: 'gym.exercises.write', surfaces: ['admin'], description: { fa: 'مدیریت حرکت‌ها', en: 'Manage exercises' } },
    { id: 'gym.programs.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن برنامه‌ها', en: 'View programs' } },
    { id: 'gym.programs.write', surfaces: ['desk', 'admin'], description: { fa: 'ساخت برنامه', en: 'Create a program' } },
    { id: 'gym.checkins.write', surfaces: ['desk', 'admin'], description: { fa: 'ثبت ورود و خروج', en: 'Check members in and out' } },
    { id: 'gym.memberships.read', surfaces: ['desk', 'admin'], description: { fa: 'دیدن اشتراک‌ها', en: 'View memberships' } },
    { id: 'gym.memberships.write', surfaces: ['desk', 'admin'], description: { fa: 'مدیریت طرح و اشتراک', en: 'Manage plans and memberships' } },
    { id: 'gym.coach.write', surfaces: ['desk', 'admin'], description: { fa: 'ابزار مربی و پیشرفت', en: 'Coach tools and progress' } },
    { id: 'gym.equipment.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن تجهیزات', en: 'View equipment' } },
    { id: 'gym.equipment.write', surfaces: ['desk', 'admin'], description: { fa: 'مدیریت تجهیزات و خرابی', en: 'Manage equipment and maintenance' } },
    { id: 'gym.settings.write', surfaces: ['admin'], description: { fa: 'تنظیمات باشگاه', en: 'Configure gym settings' } },
  ],
  panels: {
    public: { id: 'gym.public.programs', title: { fa: 'باشگاه و برنامه‌ها', en: 'Gym & Programs' }, component: './web/public.tsx' },
    desk: { id: 'gym.desk.checkins', title: { fa: 'ورود و کلاس‌ها', en: 'Check-in & Classes' }, component: './web/desk.tsx' },
    admin: { id: 'gym.admin.exercises', title: { fa: 'مدیریت باشگاه', en: 'Gym Admin' }, component: './web/admin.tsx' },
  },
  blocks: [
    {
      id: 'gym.overview',
      owner: 'gym',
      surface: 'public',
      title: { fa: 'نمای باشگاه', en: 'Gym overview' },
      description: { fa: 'طرح‌های عضویت، برنامه‌ها، برنامه هفتگی کلاس‌ها و BMI.', en: 'Membership plans, public programs, class timetable, and BMI calculator.' },
      defaultOrder: 50,
      defaultEnabled: true,
      settingsSchema: [
        { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
        { type: 'boolean', name: 'showBmi', label: { fa: 'نمایش محاسبه‌گر BMI', en: 'Show BMI calculator' }, default: true },
      ],
    },
    {
      id: 'gym',
      owner: 'gym',
      surface: 'desk',
      title: { fa: 'پذیرش باشگاه', en: 'Gym Check-in' },
      description: { fa: 'ثبت ورود و خروج اعضا، ظرفیت سالن و کلاس‌ها.', en: 'Member check-in/out, live capacity, and classes.' },
      defaultOrder: 40,
      defaultEnabled: true,
      permissions: ['gym'],
      settingsSchema: [],
    },
  ],
  settings: [],
  i18n: { fa, en },
  offline: {
    cacheKeys: ['gym.exercises', 'gym.programs', 'gym.memberships', 'gym.attendance', 'gym.equipment'],
    outboxHandlers: ['gym.checkins.write', 'gym.sessions.write', 'gym.attendance.checkout'],
  },
  branding: { extends: [] },
});
