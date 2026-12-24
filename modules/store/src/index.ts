import { defineModule } from '@chth/module-sdk';
import fa from './i18n/fa.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };
import { registerStoreRoutes } from './routes.ts';

const MIGRATION_0001_STORE_MODULE = `CREATE TABLE IF NOT EXISTS store_product_meta (
  catalog_item_id TEXT PRIMARY KEY,
  slug TEXT NOT NULL DEFAULT '',
  attributes_json TEXT NOT NULL DEFAULT '{}',
  gallery_json TEXT NOT NULL DEFAULT '[]',
  price_on_request INTEGER NOT NULL DEFAULT 0,
  allow_backorder INTEGER NOT NULL DEFAULT 0,
  low_stock_threshold INTEGER NOT NULL DEFAULT 3,
  search_text_norm TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_store_product_meta_slug ON store_product_meta (slug);

CREATE TABLE IF NOT EXISTS store_variants (
  id TEXT PRIMARY KEY,
  catalog_item_id TEXT NOT NULL,
  sku TEXT NOT NULL DEFAULT '',
  title_fa TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  options_json TEXT NOT NULL DEFAULT '{}',
  price REAL NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_store_variants_item ON store_variants (catalog_item_id, active);

CREATE TABLE IF NOT EXISTS store_carts (
  id TEXT PRIMARY KEY,
  session_key TEXT NOT NULL UNIQUE,
  customer_id TEXT,
  items_json TEXT NOT NULL DEFAULT '[]',
  coupon_code TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS store_order_meta (
  order_id TEXT PRIMARY KEY,
  tracking_code TEXT NOT NULL UNIQUE,
  fulfillment_status TEXT NOT NULL DEFAULT 'pending_payment',
  payment_method TEXT NOT NULL DEFAULT 'cod',
  receipt_url TEXT NOT NULL DEFAULT '',
  receipt_status TEXT NOT NULL DEFAULT '',
  receipt_note TEXT NOT NULL DEFAULT '',
  address_json TEXT NOT NULL DEFAULT '{}',
  shipping_zone_id TEXT,
  shipping_fee REAL NOT NULL DEFAULT 0,
  discount_amount REAL NOT NULL DEFAULT 0,
  coupon_code TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT UNIQUE,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_store_order_meta_status ON store_order_meta (fulfillment_status);

CREATE TABLE IF NOT EXISTS store_rfqs (
  id TEXT PRIMARY KEY,
  tracking_code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'new',
  converted_order_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS store_settings (
  id TEXT PRIMARY KEY,
  card_to_card_number TEXT NOT NULL DEFAULT '',
  card_to_card_holder TEXT NOT NULL DEFAULT '',
  cod_enabled INTEGER NOT NULL DEFAULT 1,
  card_to_card_enabled INTEGER NOT NULL DEFAULT 1,
  gateway_enabled INTEGER NOT NULL DEFAULT 1,
  whatsapp_number TEXT NOT NULL DEFAULT '',
  telegram_username TEXT NOT NULL DEFAULT '',
  telegram_bot_enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS store_bot_sessions (
  chat_id TEXT PRIMARY KEY,
  step TEXT NOT NULL DEFAULT 'idle',
  draft_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);
`;

export * from './persian.ts';
export * from './checkout.ts';
export * from './csv.ts';
export * from './payments.ts';
export * from './telegram-catalog.ts';
export { registerStoreRoutes } from './routes.ts';

/**
 * Store vertical: online retail storefront, variant matrix, Persian search,
 * coupons/shipping, COD/card-to-card/Zarinpal checkout, pick-pack fulfillment,
 * RFQs, bulk CSV, and tenant Telegram catalog bot.
 */
export const storeModule = defineModule({
  id: 'store',
  title: { fa: 'فروشگاه', en: 'Store' },
  description: {
    fa: 'گالری کالا، تنوع، سبد خرید، کد تخفیف، پرداخت در محل و کارت‌به‌کارت، صف آماده‌سازی و استعلام قیمت.',
    en: 'Online storefront with variants, Persian search, coupons, COD/card-to-card/Zarinpal, pick-pack queue, and RFQs.',
  },
  routeAliases: ['storefront'],
  registerRoutes: registerStoreRoutes,
  migrations: [{ id: '0001_store_module', sql: MIGRATION_0001_STORE_MODULE }],
  permissions: [
    { id: 'store.shipping.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن مناطق ارسال', en: 'View shipping zones' } },
    { id: 'store.shipping.write', surfaces: ['admin'], description: { fa: 'ویرایش ارسال و کالا', en: 'Edit shipping zones & catalog' } },
    { id: 'store.checkout', surfaces: ['public'], description: { fa: 'تسویه خریدار', en: 'Customer checkout' } },
    { id: 'store.shipments.read', surfaces: ['desk', 'admin'], description: { fa: 'دیدن مرسوله‌ها و سفارش‌ها', en: 'View shipments & orders' } },
    { id: 'store.shipments.write', surfaces: ['desk', 'admin'], description: { fa: 'به‌روزرسانی مرسوله و سفارش', en: 'Update shipment & order status' } },
  ],
  panels: {
    public: { id: 'store.public.catalog', title: { fa: 'کالاها', en: 'Products' }, component: './web/public.tsx' },
    desk: { id: 'store.desk.pack', title: { fa: 'آماده‌سازی', en: 'Pick and pack' }, component: './web/desk.tsx' },
    admin: { id: 'store.admin.shipping', title: { fa: 'ارسال', en: 'Shipping' }, component: './web/admin.tsx' },
  },
  blocks: [
    {
      id: 'store.catalog',
      owner: 'store',
      surface: 'public',
      title: { fa: 'محصولات فروشگاه', en: 'Store catalog' },
      description: { fa: 'کالاهای فیزیکی فروشگاه با دکمه افزودن به سبد.', en: 'Physical storefront products with quick add to cart.' },
      defaultOrder: 60,
      defaultEnabled: true,
      settingsSchema: [
        { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
        { type: 'number', name: 'maxItems', label: { fa: 'حداکثر کالا در صفحه اصلی', en: 'Max products on home' }, min: 1, max: 60, default: 12 },
      ],
    },
    {
      id: 'store',
      owner: 'store',
      surface: 'desk',
      title: { fa: 'آماده‌سازی و ارسال', en: 'Fulfillment' },
      description: { fa: 'بسته‌بندی، ثبت کد رهگیری و ارسال مرسوله‌ها.', en: 'Pick, pack, and ship storefront orders.' },
      defaultOrder: 60,
      defaultEnabled: true,
      permissions: ['store'],
      settingsSchema: [],
    },
  ],
  settings: [
    { key: 'card_to_card_number', type: 'string', label: { fa: 'شماره کارت بانکی', en: 'Card-to-card number' } },
    { key: 'card_to_card_holder', type: 'string', label: { fa: 'نام صاحب کارت', en: 'Card holder name' } },
    { key: 'cod_enabled', type: 'boolean', label: { fa: 'فعال‌سازی پرداخت در محل', en: 'Enable Cash on Delivery' } },
    { key: 'telegram_bot_enabled', type: 'boolean', label: { fa: 'ربات تلگرام کاتالوگ فروشگاه', en: 'Telegram catalog bot' } },
  ],
  i18n: { fa, en },
  offline: {
    cacheKeys: ['store.shipping', 'store.shipments', 'store.cart'],
    outboxHandlers: ['store.shipments.update'],
  },
  branding: { extends: [] },
});
