import { defineModule } from '@chth/module-sdk';
import fa from './i18n/fa.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };
import { registerServiceRoutes } from './routes.ts';

const MIGRATION_0001_SERVICE_BOOKING = `CREATE TABLE IF NOT EXISTS service_resources (
  id TEXT PRIMARY KEY,
  name_fa TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  resource_type TEXT NOT NULL DEFAULT 'room',
  capacity INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_configs (
  catalog_item_id TEXT PRIMARY KEY,
  buffer_before_minutes INTEGER NOT NULL DEFAULT 0,
  buffer_after_minutes INTEGER NOT NULL DEFAULT 0,
  min_notice_minutes INTEGER NOT NULL DEFAULT 0,
  max_horizon_days INTEGER NOT NULL DEFAULT 60,
  slot_granularity_minutes INTEGER NOT NULL DEFAULT 15,
  cancel_window_hours INTEGER NOT NULL DEFAULT 24,
  max_party_size INTEGER NOT NULL DEFAULT 1,
  requires_resource_id TEXT,
  auto_confirm INTEGER NOT NULL DEFAULT 1,
  intake_fields_json TEXT NOT NULL DEFAULT '[]',
  price_tiers_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_staff_skills (
  staff_id TEXT NOT NULL,
  catalog_item_id TEXT NOT NULL,
  PRIMARY KEY (staff_id, catalog_item_id)
);

CREATE TABLE IF NOT EXISTS service_staff_breaks (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL,
  weekday INTEGER NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_availability_exceptions (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  date_iso TEXT NOT NULL,
  is_closed INTEGER NOT NULL DEFAULT 1,
  start_time TEXT NOT NULL DEFAULT '',
  end_time TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS service_booking_meta (
  booking_id TEXT PRIMARY KEY,
  resource_id TEXT,
  manage_token_hash TEXT NOT NULL,
  intake_json TEXT NOT NULL DEFAULT '{}',
  reminder_24h_sent_at TEXT,
  reminder_2h_sent_at TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT NOT NULL DEFAULT '',
  rescheduled_from TEXT,
  checked_in_at TEXT,
  completed_at TEXT,
  sequence_group_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_service_booking_meta_token ON service_booking_meta (manage_token_hash);

CREATE TABLE IF NOT EXISTS service_holds (
  id TEXT PRIMARY KEY,
  catalog_item_id TEXT NOT NULL,
  staff_id TEXT,
  resource_id TEXT,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_service_holds_expires ON service_holds (expires_at);

CREATE TABLE IF NOT EXISTS service_slot_locks (
  lock_key TEXT PRIMARY KEY,
  holder_type TEXT NOT NULL,
  holder_id TEXT NOT NULL,
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_service_slot_locks_holder ON service_slot_locks (holder_id);

CREATE TABLE IF NOT EXISTS service_waitlist (
  id TEXT PRIMARY KEY,
  catalog_item_id TEXT NOT NULL,
  preferred_date TEXT NOT NULL,
  staff_id TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting',
  offered_slot_start TEXT,
  offer_expires_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_service_waitlist_lookup ON service_waitlist (catalog_item_id, preferred_date, status);

CREATE TABLE IF NOT EXISTS service_class_series (
  id TEXT PRIMARY KEY,
  title_fa TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  staff_id TEXT,
  resource_id TEXT,
  weekday INTEGER NOT NULL,
  start_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  capacity INTEGER NOT NULL DEFAULT 12,
  price REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_class_sessions (
  id TEXT PRIMARY KEY,
  series_id TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  capacity INTEGER NOT NULL,
  enrolled_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'scheduled'
);

CREATE TABLE IF NOT EXISTS service_class_enrollments (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  customer_id TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  pack_id TEXT,
  status TEXT NOT NULL DEFAULT 'enrolled',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_packs (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  total_credits INTEGER NOT NULL,
  remaining_credits INTEGER NOT NULL,
  expires_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_settings (
  id TEXT PRIMARY KEY,
  time_zone TEXT NOT NULL DEFAULT 'Asia/Tehran',
  default_granularity_minutes INTEGER NOT NULL DEFAULT 30,
  hold_ttl_minutes INTEGER NOT NULL DEFAULT 5,
  telegram_reminders_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
`;

export * from './jalali.ts';
export * from './availability.ts';
export * from './ics.ts';
export * from './notifications.ts';
export { expireStaleServiceHolds, registerServiceRoutes, sendDueServiceReminders } from './routes.ts';

/**
 * Service vertical: online booking for services, salons, and rooms.
 * Canonical id is `service`. Legacy ids `book` and `booking` remain mounted
 * via `routeAliases` for backwards compatibility.
 */
export const serviceModule = defineModule({
  id: 'service',
  title: { fa: 'نوبت‌دهی', en: 'Service booking' },
  description: {
    fa: 'رزرو آنلاین خدمات، سالن و اتاق، با تقویم جلالی، نگهداری موقت زمان و برنامه کارکنان.',
    en: 'Online booking for services, salons, and rooms with Jalali calendar, atomic holds, and staff schedules.',
  },
  routeAliases: ['book', 'booking'],
  registerRoutes: registerServiceRoutes,
  migrations: [{ id: '0001_service_booking', sql: MIGRATION_0001_SERVICE_BOOKING }],
  permissions: [
    { id: 'service.schedule.read', surfaces: ['desk', 'admin'], description: { fa: 'دیدن برنامه هفتگی', en: 'View the weekly schedule' } },
    { id: 'service.schedule.write', surfaces: ['admin'], description: { fa: 'ویرایش برنامه', en: 'Edit the schedule' } },
    { id: 'service.availability.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن زمان آزاد', en: 'View open slots' } },
    { id: 'service.appointments.read', surfaces: ['desk', 'admin'], description: { fa: 'دیدن نوبت‌ها', en: 'View appointments' } },
    { id: 'service.appointments.write', surfaces: ['public', 'desk', 'admin'], description: { fa: 'ثبت نوبت', en: 'Book an appointment' } },
  ],
  panels: {
    public: { id: 'service.public.calendar', title: { fa: 'تقویم', en: 'Calendar' }, component: './web/public.tsx' },
    desk: { id: 'service.desk.timeline', title: { fa: 'خط زمان', en: 'Timeline' }, component: './web/desk.tsx' },
    admin: { id: 'service.admin.schedule', title: { fa: 'برنامه', en: 'Schedule' }, component: './web/admin.tsx' },
  },
  blocks: [
    {
      id: 'service.booking',
      owner: 'service',
      surface: 'public',
      title: { fa: 'رزرو نوبت', en: 'Online booking' },
      description: { fa: 'انتخاب خدمت، متخصص و زمان ۲۴ ساعته در تقویم جلالی.', en: 'Book services, specialists, and 24-hour Jalali slots.' },
      defaultOrder: 70,
      defaultEnabled: true,
      settingsSchema: [
        { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
        {
          type: 'select',
          name: 'defaultMode',
          label: { fa: 'نمای پیش‌فرض', en: 'Default mode' },
          options: [
            { value: 'appointments', label: { fa: 'نوبت‌ها', en: 'Appointments' } },
            { value: 'classes', label: { fa: 'کلاس‌ها', en: 'Classes' } },
          ],
          default: 'appointments',
        },
      ],
    },
    {
      id: 'book',
      owner: 'service',
      surface: 'desk',
      title: { fa: 'نوبت‌ها', en: 'Bookings' },
      description: { fa: 'خط زمان روزانه و هفتگی نوبت‌ها.', en: 'Daily and weekly appointment timeline.' },
      defaultOrder: 50,
      defaultEnabled: true,
      permissions: ['service', 'book'],
      settingsSchema: [],
    },
  ],
  settings: [
    { key: 'time_zone', type: 'string', label: { fa: 'منطقه زمانی', en: 'Time zone' } },
    { key: 'default_granularity_minutes', type: 'number', label: { fa: 'بازه زمانی پیش‌فرض (دقیقه)', en: 'Default slot step (minutes)' } },
    { key: 'hold_ttl_minutes', type: 'number', label: { fa: 'زمان نگهداری موقت اسلات (دقیقه)', en: 'Slot hold TTL (minutes)' } },
    { key: 'telegram_reminders_enabled', type: 'boolean', label: { fa: 'یادآور تلگرام ۲۴ و ۲ ساعت قبل', en: 'Telegram 24h & 2h reminders' } },
  ],
  i18n: { fa, en },
  offline: {
    cacheKeys: ['service.schedule', 'service.appointments'],
    outboxHandlers: ['service.appointments.create'],
  },
  branding: { extends: [] },
});
