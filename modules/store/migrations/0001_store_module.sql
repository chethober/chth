CREATE TABLE IF NOT EXISTS store_product_meta (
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
