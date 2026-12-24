import { defineModule } from '@chth/module-sdk';
import fa from './i18n/fa.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };
import { registerCafeRoutes } from './routes.ts';

const MIGRATION_0001_CAFE_FEATURES = `CREATE TABLE IF NOT EXISTS cafe_branches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'Asia/Tehran',
  hours_json TEXT NOT NULL DEFAULT '{}',
  holidays_json TEXT NOT NULL DEFAULT '[]',
  delivery_zones_json TEXT NOT NULL DEFAULT '[]',
  printer_name TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cafe_branch_overrides (
  branch_id TEXT NOT NULL,
  catalog_item_id TEXT NOT NULL,
  price_override REAL,
  is_sold_out INTEGER NOT NULL DEFAULT 0,
  stock_qty INTEGER,
  avail_start TEXT NOT NULL DEFAULT '',
  avail_end TEXT NOT NULL DEFAULT '',
  avail_days_json TEXT NOT NULL DEFAULT '[]',
  station TEXT NOT NULL DEFAULT 'bar',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (branch_id, catalog_item_id)
);

CREATE TABLE IF NOT EXISTS cafe_table_calls (
  id TEXT PRIMARY KEY,
  table_id TEXT NOT NULL,
  table_label TEXT NOT NULL DEFAULT '',
  call_type TEXT NOT NULL CHECK (call_type IN ('waiter', 'bill')),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acked', 'resolved')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cafe_table_calls_status ON cafe_table_calls (status, created_at);

CREATE TABLE IF NOT EXISTS cafe_kds_courses (
  ticket_id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL DEFAULT 'main',
  table_id TEXT NOT NULL DEFAULT '',
  table_label TEXT NOT NULL DEFAULT '',
  course_no INTEGER NOT NULL DEFAULT 1,
  fired INTEGER NOT NULL DEFAULT 1,
  station TEXT NOT NULL DEFAULT 'bar',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cafe_club_members (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  visits INTEGER NOT NULL DEFAULT 0,
  stamps INTEGER NOT NULL DEFAULT 0,
  tier TEXT NOT NULL DEFAULT 'bronze',
  birthday_jalali TEXT NOT NULL DEFAULT '',
  referral_code TEXT NOT NULL UNIQUE,
  referred_by TEXT NOT NULL DEFAULT '',
  telegram_chat_id TEXT NOT NULL DEFAULT '',
  telegram_opt_in INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cafe_otp_challenges (
  phone TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cafe_online_orders (
  order_id TEXT PRIMARY KEY,
  tracking_code TEXT NOT NULL UNIQUE,
  branch_id TEXT NOT NULL DEFAULT 'main',
  fulfillment_type TEXT NOT NULL DEFAULT 'pickup' CHECK (fulfillment_type IN ('dine_in', 'pickup', 'delivery')),
  table_id TEXT NOT NULL DEFAULT '',
  delivery_zone TEXT NOT NULL DEFAULT '',
  delivery_fee REAL NOT NULL DEFAULT 0,
  delivery_address TEXT NOT NULL DEFAULT '',
  scheduled_for TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT 'branch' CHECK (payment_method IN ('branch', 'cod', 'card_to_card')),
  receipt_ref TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cafe_online_orders_code ON cafe_online_orders (tracking_code);

CREATE TABLE IF NOT EXISTS cafe_cash_counts (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL DEFAULT 'main',
  count_date TEXT NOT NULL,
  expected_cash REAL NOT NULL DEFAULT 0,
  counted_cash REAL NOT NULL DEFAULT 0,
  variance REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cafe_waste_logs (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL DEFAULT 'main',
  item_name TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'unit',
  cost REAL NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cafe_reviews (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL DEFAULT '',
  tracking_code TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL DEFAULT '',
  routed_to_inbox INTEGER NOT NULL DEFAULT 0,
  low_rating_alerted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
`;

export const cafeModule = defineModule({
  id: 'cafe',
  title: { fa: 'کافه', en: 'Cafe' },
  description: {
    fa: 'سفارش آنلاین، چندشعبه، مدیریت ۸۶، میز و KDS، باشگاه مشتریان، عملیات روزانه و بازخورد.',
    en: 'Online ordering, multi-branch menu, 86 controls, table service & KDS, club tiers, daily ops, and reviews.',
  },
  routeAliases: ['cafe-menu'],
  migrations: [{ id: '0001_cafe_features', sql: MIGRATION_0001_CAFE_FEATURES }],
  registerRoutes: registerCafeRoutes,
  permissions: [
    { id: 'cafe.tables.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن میزها', en: 'View tables' } },
    { id: 'cafe.tables.write', surfaces: ['admin'], description: { fa: 'مدیریت میز و شعب', en: 'Manage tables and branches' } },
    { id: 'cafe.kds.read', surfaces: ['desk', 'admin'], description: { fa: 'دیدن صف آشپزخانه و عملیات', en: 'View kitchen queue and operations' } },
    { id: 'cafe.kds.write', surfaces: ['desk', 'admin'], description: { fa: 'به‌روزرسانی تیکت، ۸۶ و عملیات', en: 'Update tickets, 86 status, and operations' } },
  ],
  panels: {
    public: { id: 'cafe.public.menu', title: { fa: 'منو', en: 'Menu' }, component: './web/public.tsx' },
    desk: { id: 'cafe.desk.kds', title: { fa: 'آشپزخانه', en: 'Kitchen' }, component: './web/desk.tsx' },
    admin: { id: 'cafe.admin.tables', title: { fa: 'مدیریت کافه', en: 'Cafe Admin' }, component: './web/admin.tsx' },
  },
  blocks: [
    {
      id: 'cafe.menu',
      owner: 'cafe',
      surface: 'public',
      title: { fa: 'منوی کافه', en: 'Cafe menu' },
      description: { fa: 'دسته‌بندی‌ها و آیتم‌های منوی کافه.', en: 'Cafe menu categories and photo-first items.' },
      defaultOrder: 40,
      defaultEnabled: true,
      settingsSchema: [
        { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
        { type: 'number', name: 'maxItems', label: { fa: 'حداکثر آیتم در صفحه اصلی', en: 'Max items on home' }, min: 1, max: 60, default: 12 },
        { type: 'boolean', name: 'showCategories', label: { fa: 'نمایش نوار دسته‌بندی', en: 'Show category rail' }, default: true },
      ],
    },
    {
      id: 'kds',
      owner: 'cafe',
      surface: 'desk',
      title: { fa: 'صف آشپزخانه (KDS)', en: 'Kitchen KDS' },
      description: { fa: 'مدیریت تیکت‌های بار و آشپزخانه و وضعیت ۸۶.', en: 'Bar/kitchen ticket queue and 86 controls.' },
      defaultOrder: 30,
      defaultEnabled: true,
      permissions: ['cafe'],
      settingsSchema: [],
    },
  ],
  settings: [],
  i18n: { fa, en },
  offline: {
    cacheKeys: ['cafe.tables', 'cafe.kds', 'cafe.menu', 'cafe.branches'],
    outboxHandlers: ['cafe.kds.status', 'cafe.items.toggle86', 'cafe.tables.call'],
  },
  branding: { extends: ['feedback'] },
});
