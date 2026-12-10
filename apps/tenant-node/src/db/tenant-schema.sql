-- CHTH Tenant Node Unified D1 Schema
-- Covers Core Engine (Universal Catalog, CRM, Double-Entry Accounting, HR & Commission Payroll, Settings)
-- + all 6 License-Gated Modules (cafe-menu, gym, booking, storefront, inventory, loyalty).
-- Module access is enforced cleanly in Hono middleware & React routing without schema fragmentation.

-- =========================================================================
-- 1. CORE: BUSINESS SETTINGS, WORKSPACE AUTH & INTEGRATIONS
-- =========================================================================

CREATE TABLE IF NOT EXISTS business_settings (
  id                      TEXT PRIMARY KEY,      -- 'business_config'
  business_name           TEXT NOT NULL DEFAULT 'CHTH Business',
  vertical                TEXT NOT NULL DEFAULT 'cafe' CHECK (vertical IN ('cafe', 'gym', 'salon', 'retail', 'clinic', 'general')),
  tagline                 TEXT NOT NULL DEFAULT '',
  shout_out               TEXT NOT NULL DEFAULT '',
  logo_url                TEXT NOT NULL DEFAULT '',
  r2_public_url           TEXT NOT NULL DEFAULT '',
  brand_primary           TEXT NOT NULL DEFAULT '#059669',
  brand_secondary         TEXT NOT NULL DEFAULT '#064e3b',
  appearance_json         TEXT NOT NULL DEFAULT '{}',
  time_zone               TEXT NOT NULL DEFAULT 'UTC',
  currency                TEXT NOT NULL DEFAULT 'USD',
  tax_rate                REAL NOT NULL DEFAULT 0.0,
  open_hours_json         TEXT NOT NULL DEFAULT '{}',
  contact_phone           TEXT NOT NULL DEFAULT '',
  address                 TEXT NOT NULL DEFAULT '',
  city                    TEXT NOT NULL DEFAULT '',
  country                 TEXT NOT NULL DEFAULT '',
  calendar_system         TEXT NOT NULL DEFAULT 'gregory',
  secondary_calendar      TEXT NOT NULL DEFAULT '',
  telegram_bot_token      TEXT NOT NULL DEFAULT '',
  telegram_chat_id        TEXT NOT NULL DEFAULT '',
  telegram_events_chat_id TEXT NOT NULL DEFAULT '',
  notify_sales            INTEGER NOT NULL DEFAULT 1,
  notify_shifts           INTEGER NOT NULL DEFAULT 1,
  notify_tasks            INTEGER NOT NULL DEFAULT 1,
  notify_daily_report     INTEGER NOT NULL DEFAULT 1,
  notify_low_stock        INTEGER NOT NULL DEFAULT 1,
  notify_bookings         INTEGER NOT NULL DEFAULT 1,
  stock_categories_json   TEXT,
  module_configs_json     TEXT NOT NULL DEFAULT '{}', -- JSON for cafe_menu, gym, booking, storefront, loyalty, payroll rules
  updated_at              TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_credentials (
  workspace     TEXT PRIMARY KEY CHECK (workspace IN ('admin', 'desk')),
  password_hash TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_state (
  id      INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id   TEXT NOT NULL DEFAULT '',
  actor_name TEXT NOT NULL,
  action     TEXT NOT NULL,
  detail     TEXT NOT NULL DEFAULT '',
  timestamp  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_mcp_grants (
  id           TEXT PRIMARY KEY,
  label        TEXT NOT NULL DEFAULT '',
  token_hash   TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  origin       TEXT NOT NULL,
  can_write    INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_admin_mcp_grants_origin ON admin_mcp_grants (origin);

CREATE TABLE IF NOT EXISTS mcp_rate_limits (
  key    TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  count  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, bucket)
);

-- =========================================================================
-- 2. CORE: UNIVERSAL CATALOG & PROMOTIONS
-- =========================================================================

CREATE TABLE IF NOT EXISTS catalog_categories (
  id                    TEXT PRIMARY KEY,
  name                  TEXT NOT NULL,
  slug                  TEXT NOT NULL DEFAULT '',
  icon                  TEXT NOT NULL DEFAULT 'Package',
  display_order         INTEGER NOT NULL DEFAULT 0,
  is_private            INTEGER NOT NULL DEFAULT 0,
  applicable_types_json TEXT NOT NULL DEFAULT '["physical","service","menu_item","bookable"]',
  translations          TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS catalog_items (
  id               TEXT PRIMARY KEY,
  category_id      TEXT NOT NULL REFERENCES catalog_categories(id) ON DELETE CASCADE,
  item_type        TEXT NOT NULL CHECK (item_type IN ('physical', 'service', 'menu_item', 'bookable')),
  sku              TEXT,
  name             TEXT NOT NULL,
  description      TEXT NOT NULL DEFAULT '',
  base_price       REAL NOT NULL DEFAULT 0.0,
  cost_price       REAL NOT NULL DEFAULT 0.0,
  track_inventory  INTEGER NOT NULL DEFAULT 0,
  stock_qty        REAL,                         -- direct SKU stock for physical retail goods
  duration_minutes INTEGER,                      -- for service / bookable
  buffer_minutes   INTEGER NOT NULL DEFAULT 0,
  capacity         INTEGER NOT NULL DEFAULT 1,
  deposit_amount   REAL NOT NULL DEFAULT 0.0,
  weight_grams     INTEGER,                      -- for physical / storefront shipping
  requires_shipping INTEGER NOT NULL DEFAULT 0,
  is_active        INTEGER NOT NULL DEFAULT 1,
  is_in_stock      INTEGER NOT NULL DEFAULT 1,
  image_url        TEXT NOT NULL DEFAULT '',
  media_key        TEXT NOT NULL DEFAULT '',     -- R2 key when MEDIA_R2 is provisioned
  badge            TEXT NOT NULL DEFAULT '',
  display_order    INTEGER NOT NULL DEFAULT 0,
  attributes_json  TEXT NOT NULL DEFAULT '{}',   -- allergens, dietary_labels, showcase_order, etc.
  translations     TEXT NOT NULL DEFAULT '{}',
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_catalog_items_cat ON catalog_items (category_id, display_order);
CREATE INDEX IF NOT EXISTS idx_catalog_items_type ON catalog_items (item_type, is_active);
CREATE UNIQUE INDEX IF NOT EXISTS idx_catalog_items_sku ON catalog_items (sku) WHERE sku IS NOT NULL AND sku != '';

CREATE TABLE IF NOT EXISTS catalog_variants (
  id                     TEXT PRIMARY KEY,
  catalog_item_id        TEXT NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  group_name             TEXT NOT NULL,
  name                   TEXT NOT NULL,
  sku                    TEXT,
  price_modifier         REAL NOT NULL DEFAULT 0.0,
  duration_delta_minutes INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_catalog_variants_item ON catalog_variants (catalog_item_id);

CREATE TABLE IF NOT EXISTS catalog_waitlist (
  id              TEXT PRIMARY KEY,
  customer_id     TEXT NOT NULL,
  catalog_item_id TEXT NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  created_at      TEXT NOT NULL,
  UNIQUE (customer_id, catalog_item_id)
);

CREATE TABLE IF NOT EXISTS promotions (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  kind         TEXT NOT NULL DEFAULT 'percent' CHECK (kind IN ('percent', 'fixed')),
  value        REAL NOT NULL CHECK (value > 0),
  category_ids TEXT NOT NULL DEFAULT '[]',
  item_ids     TEXT NOT NULL DEFAULT '[]',
  days         TEXT NOT NULL DEFAULT '[]',
  start_time   TEXT NOT NULL DEFAULT '',
  end_time     TEXT NOT NULL DEFAULT '',
  starts_on    TEXT NOT NULL DEFAULT '',
  ends_on      TEXT NOT NULL DEFAULT '',
  active       INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

-- =========================================================================
-- 3. CORE: CRM & CUSTOMER IDENTITY
-- =========================================================================

CREATE TABLE IF NOT EXISTS customers (
  id                   TEXT PRIMARY KEY,
  name                 TEXT NOT NULL,
  phone                TEXT NOT NULL UNIQUE,
  email                TEXT NOT NULL DEFAULT '',
  notes                TEXT NOT NULL DEFAULT '',
  tags_json            TEXT NOT NULL DEFAULT '[]',
  wallet_balance_cents INTEGER NOT NULL DEFAULT 0,
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_chth (
  chth_user_id        TEXT PRIMARY KEY,
  customer_id         TEXT NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
  name                TEXT NOT NULL DEFAULT '',
  avatar_url          TEXT NOT NULL DEFAULT '',
  telegram_linked     INTEGER NOT NULL DEFAULT 0,
  notify_token        TEXT,
  allow_transactional INTEGER NOT NULL DEFAULT 0,
  allow_promos        INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL,
  last_seen_at        TEXT NOT NULL
);

-- =========================================================================
-- 4. CORE: ORDERS, POS & STAFF HR / COMMISSION PAYROLL
-- =========================================================================

CREATE TABLE IF NOT EXISTS staff (
  id                     TEXT PRIMARY KEY,
  chth_user_id           TEXT,
  name                   TEXT NOT NULL,
  email                  TEXT,
  role                   TEXT NOT NULL DEFAULT 'Staff',
  role_scope             TEXT NOT NULL DEFAULT 'desk' CHECK (role_scope IN ('admin', 'desk')),
  pin                    TEXT NOT NULL,
  hourly_rate            REAL NOT NULL DEFAULT 0.0,
  base_salary            REAL NOT NULL DEFAULT 0.0,
  commission_type        TEXT NOT NULL DEFAULT 'none' CHECK (commission_type IN ('none', 'percent_revenue', 'percent_margin', 'fixed_per_item')),
  commission_rate        REAL NOT NULL DEFAULT 0.0,
  bookable_services_json TEXT NOT NULL DEFAULT '[]',
  status                 TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at             TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shifts (
  id          TEXT PRIMARY KEY,
  staff_id    TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  clock_in    TEXT NOT NULL,
  clock_out   TEXT,
  total_hours REAL NOT NULL DEFAULT 0.0,
  total_pay   REAL NOT NULL DEFAULT 0.0,
  notes       TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shifts_staff ON shifts (staff_id, clock_in);

CREATE TABLE IF NOT EXISTS payroll_runs (
  id                TEXT PRIMARY KEY,
  period_start      TEXT NOT NULL,
  period_end        TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'paid')),
  total_gross_cents INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL,
  paid_at           TEXT
);

CREATE TABLE IF NOT EXISTS payroll_lines (
  id               TEXT PRIMARY KEY,
  payroll_run_id   TEXT NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
  staff_id         TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  hours_worked     REAL NOT NULL DEFAULT 0.0,
  hourly_pay_cents INTEGER NOT NULL DEFAULT 0,
  base_salary_cents INTEGER NOT NULL DEFAULT 0,
  commission_cents INTEGER NOT NULL DEFAULT 0,
  tips_cents       INTEGER NOT NULL DEFAULT 0,
  deductions_cents INTEGER NOT NULL DEFAULT 0,
  net_pay_cents    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_payroll_lines_run ON payroll_lines (payroll_run_id);

CREATE TABLE IF NOT EXISTS tasks (
  id                TEXT PRIMARY KEY,
  title             TEXT NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  category          TEXT NOT NULL DEFAULT 'Opening',
  priority          TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  assigned_staff_id TEXT REFERENCES staff(id) ON DELETE SET NULL,
  due_date          TEXT NOT NULL DEFAULT '',
  completed_at      TEXT,
  created_at        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id                   TEXT PRIMARY KEY,
  order_number         TEXT NOT NULL,
  customer_id          TEXT REFERENCES customers(id) ON DELETE SET NULL,
  customer_name        TEXT NOT NULL DEFAULT 'Walk-in Customer',
  order_type           TEXT NOT NULL DEFAULT 'pos_sale' CHECK (order_type IN ('dine_in', 'takeout', 'pickup', 'delivery', 'shipping', 'appointment', 'pos_sale')),
  table_id             TEXT,
  subtotal             REAL NOT NULL DEFAULT 0.0,
  tax_amount           REAL NOT NULL DEFAULT 0.0,
  discount_amount      REAL NOT NULL DEFAULT 0.0,
  shipping_fee         REAL NOT NULL DEFAULT 0.0,
  tip_amount           REAL NOT NULL DEFAULT 0.0,
  deposit_applied      REAL NOT NULL DEFAULT 0.0,
  total_amount         REAL NOT NULL DEFAULT 0.0,
  currency             TEXT NOT NULL DEFAULT 'USD',
  payment_method       TEXT NOT NULL DEFAULT 'card',
  payment_status       TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('unpaid', 'deposit_paid', 'paid', 'partially_refunded', 'refunded')),
  external_payment_ref TEXT,
  status               TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'fulfilled', 'cancelled')),
  pickup_at            TEXT,
  guest_note           TEXT NOT NULL DEFAULT '',
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);

CREATE TABLE IF NOT EXISTS order_items (
  id                TEXT PRIMARY KEY,
  order_id          TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  catalog_item_id   TEXT NOT NULL,
  item_type         TEXT NOT NULL DEFAULT 'physical' CHECK (item_type IN ('physical', 'service', 'menu_item', 'bookable')),
  item_name         TEXT NOT NULL,
  assigned_staff_id TEXT REFERENCES staff(id) ON DELETE SET NULL,
  quantity          INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price        REAL NOT NULL,
  variants_json     TEXT NOT NULL DEFAULT '[]',
  discount_amount   REAL NOT NULL DEFAULT 0.0,
  for_person        TEXT NOT NULL DEFAULT '',
  item_total        REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_staff ON order_items (assigned_staff_id);

CREATE TABLE IF NOT EXISTS order_requests (
  id          TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  fingerprint TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS order_telegram (
  order_id   TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  token      TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- =========================================================================
-- 5. CORE: DOUBLE-ENTRY ACCOUNTING LEDGER, EXPENSES & RECONCILIATIONS
-- =========================================================================

CREATE TABLE IF NOT EXISTS ledger_accounts (
  code         TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  normal_side  TEXT NOT NULL CHECK (normal_side IN ('debit', 'credit')),
  is_system    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id             TEXT PRIMARY KEY,
  reference_type TEXT NOT NULL,                  -- 'order' | 'expense' | 'payroll' | 'booking_deposit' | 'manual'
  reference_id   TEXT,
  description    TEXT NOT NULL,
  entry_date     TEXT NOT NULL,                  -- YYYY-MM-DD
  created_by     TEXT,
  created_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_journal_entries_date ON journal_entries (entry_date);

CREATE TABLE IF NOT EXISTS journal_lines (
  id           TEXT PRIMARY KEY,
  entry_id     TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL REFERENCES ledger_accounts(code),
  debit_cents  INTEGER NOT NULL DEFAULT 0 CHECK (debit_cents >= 0),
  credit_cents INTEGER NOT NULL DEFAULT 0 CHECK (credit_cents >= 0),
  memo         TEXT NOT NULL DEFAULT '',
  CHECK (debit_cents > 0 OR credit_cents > 0)
);
CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines (entry_id);
CREATE INDEX IF NOT EXISTS idx_journal_lines_account ON journal_lines (account_code);

CREATE TABLE IF NOT EXISTS expenses (
  id                 TEXT PRIMARY KEY,
  category           TEXT NOT NULL,
  description        TEXT NOT NULL,
  amount             REAL NOT NULL CHECK (amount >= 0),
  date               TEXT NOT NULL,
  payment_method     TEXT NOT NULL DEFAULT 'bank_transfer',
  logged_by_staff_id TEXT REFERENCES staff(id) ON DELETE SET NULL,
  created_at         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (date);

CREATE TABLE IF NOT EXISTS reconciliations (
  date          TEXT PRIMARY KEY,
  opening_cash  REAL NOT NULL,
  expected_cash REAL NOT NULL,
  expected_card REAL NOT NULL,
  actual_cash   REAL NOT NULL,
  actual_card   REAL NOT NULL,
  notes         TEXT NOT NULL DEFAULT '',
  updated_at    TEXT NOT NULL
);

-- =========================================================================
-- 6. MODULE: CAFE-MENU (Dining Tables & KDS Kitchen Tickets)
-- =========================================================================

CREATE TABLE IF NOT EXISTS dining_tables (
  id           TEXT PRIMARY KEY,
  label        TEXT NOT NULL,
  zone         TEXT NOT NULL DEFAULT 'Main',
  seats        INTEGER NOT NULL DEFAULT 4,
  qr_code_slug TEXT NOT NULL UNIQUE,
  active       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS kitchen_tickets (
  id         TEXT PRIMARY KEY,
  order_id   TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  station    TEXT NOT NULL DEFAULT 'bar',
  status     TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'preparing', 'ready', 'bumped')),
  items_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_kds_status ON kitchen_tickets (status, created_at);

-- =========================================================================
-- 7. MODULE: GYM (Fitness Studio Exercises, Programs & Member Logs)
-- =========================================================================

CREATE TABLE IF NOT EXISTS gym_exercises (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  muscle_group TEXT NOT NULL DEFAULT 'full_body',
  equipment    TEXT NOT NULL DEFAULT 'bodyweight',
  gif_path     TEXT NOT NULL DEFAULT '',         -- relative path appended to GYM_CDN_BASE_URL
  instructions TEXT NOT NULL DEFAULT '',
  translations TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS gym_programs (
  id                  TEXT PRIMARY KEY,
  title               TEXT NOT NULL,
  goal                TEXT NOT NULL DEFAULT 'general_fitness',
  difficulty          TEXT NOT NULL DEFAULT 'intermediate' CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  weeks               INTEGER NOT NULL DEFAULT 4,
  created_by_staff_id TEXT REFERENCES staff(id) ON DELETE SET NULL,
  is_public           INTEGER NOT NULL DEFAULT 1,
  created_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gym_program_exercises (
  id           TEXT PRIMARY KEY,
  program_id   TEXT NOT NULL REFERENCES gym_programs(id) ON DELETE CASCADE,
  exercise_id  TEXT NOT NULL REFERENCES gym_exercises(id) ON DELETE CASCADE,
  day_index    INTEGER NOT NULL DEFAULT 0,
  order_index  INTEGER NOT NULL DEFAULT 0,
  target_sets  INTEGER NOT NULL DEFAULT 3,
  target_reps  INTEGER NOT NULL DEFAULT 10,
  rest_seconds INTEGER NOT NULL DEFAULT 60
);
CREATE INDEX IF NOT EXISTS idx_gym_prog_ex ON gym_program_exercises (program_id, day_index, order_index);

CREATE TABLE IF NOT EXISTS gym_member_assignments (
  id          TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  program_id  TEXT NOT NULL REFERENCES gym_programs(id) ON DELETE CASCADE,
  coach_id    TEXT REFERENCES staff(id) ON DELETE SET NULL,
  assigned_at TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused'))
);

CREATE TABLE IF NOT EXISTS gym_workout_sessions (
  id              TEXT PRIMARY KEY,
  customer_id     TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  program_id      TEXT REFERENCES gym_programs(id) ON DELETE SET NULL,
  title           TEXT NOT NULL,
  started_at      TEXT NOT NULL,
  ended_at        TEXT,
  total_volume_kg REAL NOT NULL DEFAULT 0.0,
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'discarded'))
);
CREATE INDEX IF NOT EXISTS idx_gym_sessions_customer ON gym_workout_sessions (customer_id, started_at);

CREATE TABLE IF NOT EXISTS gym_workout_sets (
  id           TEXT PRIMARY KEY,
  session_id   TEXT NOT NULL REFERENCES gym_workout_sessions(id) ON DELETE CASCADE,
  exercise_id  TEXT NOT NULL REFERENCES gym_exercises(id) ON DELETE CASCADE,
  set_number   INTEGER NOT NULL,
  reps         INTEGER NOT NULL DEFAULT 0,
  weight_kg    REAL NOT NULL DEFAULT 0.0,
  rpe          REAL,
  is_pr        INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gym_member_checkins (
  id          TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  checked_at  TEXT NOT NULL,
  notes       TEXT NOT NULL DEFAULT ''
);

-- =========================================================================
-- 8. MODULE: BOOKING (1:1 Appointments, Staff Schedules & Events)
-- =========================================================================

CREATE TABLE IF NOT EXISTS staff_schedules (
  id          TEXT PRIMARY KEY,
  staff_id    TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  weekday     INTEGER NOT NULL CHECK (weekday >= 0 AND weekday <= 6),
  start_time  TEXT NOT NULL,                     -- '09:00'
  end_time    TEXT NOT NULL,                     -- '18:00'
  is_off      INTEGER NOT NULL DEFAULT 0,
  UNIQUE (staff_id, weekday)
);

CREATE TABLE IF NOT EXISTS staff_time_off (
  id         TEXT PRIMARY KEY,
  staff_id   TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  start_at   TEXT NOT NULL,
  end_at     TEXT NOT NULL,
  reason     TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_staff_time_off ON staff_time_off (staff_id, start_at, end_at);

CREATE TABLE IF NOT EXISTS bookings (
  id                TEXT PRIMARY KEY,
  catalog_item_id   TEXT NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  staff_id          TEXT REFERENCES staff(id) ON DELETE SET NULL,
  customer_id       TEXT REFERENCES customers(id) ON DELETE SET NULL,
  customer_name     TEXT NOT NULL,
  customer_phone    TEXT NOT NULL DEFAULT '',
  start_at          TEXT NOT NULL,
  end_at            TEXT NOT NULL,
  party_size        INTEGER NOT NULL DEFAULT 1 CHECK (party_size > 0),
  deposit_amount    REAL NOT NULL DEFAULT 0.0,
  deposit_paid      INTEGER NOT NULL DEFAULT 0,
  payment_intent_id TEXT,
  status            TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show')),
  notes             TEXT NOT NULL DEFAULT '',
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bookings_staff_window ON bookings (staff_id, start_at, end_at);
CREATE INDEX IF NOT EXISTS idx_bookings_start ON bookings (start_at);

CREATE TABLE IF NOT EXISTS events (
  id                  TEXT PRIMARY KEY,
  title               TEXT NOT NULL,
  description         TEXT NOT NULL DEFAULT '',
  image_url           TEXT NOT NULL DEFAULT '',
  location            TEXT NOT NULL DEFAULT '',
  tag                 TEXT NOT NULL DEFAULT '',
  price_note          TEXT NOT NULL DEFAULT '',
  visibility          TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'internal')),
  status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled')),
  start_date          TEXT NOT NULL,
  end_date            TEXT NOT NULL,
  all_day             INTEGER NOT NULL DEFAULT 0,
  start_time          TEXT NOT NULL DEFAULT '',
  end_time            TEXT NOT NULL DEFAULT '',
  recurrence          TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'weekly', 'monthly')),
  recurrence_until    TEXT NOT NULL DEFAULT '',
  skipped_dates       TEXT NOT NULL DEFAULT '[]',
  booking_enabled     INTEGER NOT NULL DEFAULT 0,
  capacity            INTEGER NOT NULL DEFAULT 0,
  max_party           INTEGER NOT NULL DEFAULT 6,
  cutoff_hours        REAL NOT NULL DEFAULT 0,
  telegram_chat_id    TEXT NOT NULL DEFAULT '',
  telegram_message_id INTEGER,
  telegram_has_photo  INTEGER NOT NULL DEFAULT 0,
  telegram_posted_at  TEXT NOT NULL DEFAULT '',
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_start ON events (start_date);

CREATE TABLE IF NOT EXISTS event_bookings (
  id              TEXT PRIMARY KEY,
  event_id        TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  occurrence_date TEXT NOT NULL,
  name            TEXT NOT NULL,
  phone           TEXT NOT NULL,
  customer_id     TEXT,
  seats           INTEGER NOT NULL CHECK (seats > 0),
  note            TEXT NOT NULL DEFAULT '',
  code            TEXT NOT NULL UNIQUE,
  status          TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled', 'checked_in')),
  paid            INTEGER NOT NULL DEFAULT 0,
  source          TEXT NOT NULL DEFAULT 'public',
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_event_bookings_occurrence ON event_bookings (event_id, occurrence_date);

-- =========================================================================
-- 9. MODULE: STOREFRONT (Payments, Shipping Zones & Shipments)
-- =========================================================================

CREATE TABLE IF NOT EXISTS payment_transactions (
  id              TEXT PRIMARY KEY,
  order_id        TEXT REFERENCES orders(id) ON DELETE SET NULL,
  booking_id      TEXT REFERENCES bookings(id) ON DELETE SET NULL,
  provider        TEXT NOT NULL CHECK (provider IN ('stripe', 'zarinpal', 'crypto', 'manual')),
  intent_id       TEXT NOT NULL UNIQUE,
  amount_cents    INTEGER NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'USD',
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
  raw_payload_json TEXT NOT NULL DEFAULT '{}',
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payment_tx_order ON payment_transactions (order_id);

CREATE TABLE IF NOT EXISTS shipping_zones (
  id                    TEXT PRIMARY KEY,
  name                  TEXT NOT NULL,
  countries_json        TEXT NOT NULL DEFAULT '[]',
  flat_rate             REAL NOT NULL DEFAULT 0.0,
  free_over_subtotal    REAL,
  estimated_days_min    INTEGER NOT NULL DEFAULT 2,
  estimated_days_max    INTEGER NOT NULL DEFAULT 5,
  active                INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS shipments (
  id              TEXT PRIMARY KEY,
  order_id        TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  zone_id         TEXT REFERENCES shipping_zones(id) ON DELETE SET NULL,
  carrier         TEXT NOT NULL DEFAULT 'standard',
  tracking_number TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'packed', 'shipped', 'delivered', 'returned')),
  recipient_json  TEXT NOT NULL DEFAULT '{}',
  shipped_at      TEXT,
  delivered_at    TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipments_order ON shipments (order_id);

-- =========================================================================
-- 10. MODULE: INVENTORY (Raw Stock, BOM Recipes, Suppliers & Purchase Orders)
-- =========================================================================

CREATE TABLE IF NOT EXISTS suppliers (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  phone          TEXT NOT NULL DEFAULT '',
  telegram       TEXT NOT NULL DEFAULT '',
  lead_time_days INTEGER NOT NULL DEFAULT 1,
  notes          TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_items (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  category      TEXT NOT NULL DEFAULT 'General',
  quantity      REAL NOT NULL DEFAULT 0.0,
  unit          TEXT NOT NULL DEFAULT 'units',
  unit_cost     REAL NOT NULL DEFAULT 0.0,
  total_price   REAL NOT NULL DEFAULT 0.0,
  min_threshold REAL NOT NULL DEFAULT 5.0,
  supplier_id   TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
  updated_at    TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recipes (
  id                TEXT PRIMARY KEY,
  catalog_item_id   TEXT NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  stock_item_id     TEXT NOT NULL REFERENCES stock_items(id) ON DELETE CASCADE,
  quantity_required REAL NOT NULL DEFAULT 0.0
);
CREATE INDEX IF NOT EXISTS idx_recipes_item ON recipes (catalog_item_id);

CREATE TABLE IF NOT EXISTS variant_recipes (
  id             TEXT PRIMARY KEY,
  variant_id     TEXT NOT NULL REFERENCES catalog_variants(id) ON DELETE CASCADE,
  stock_item_id  TEXT NOT NULL REFERENCES stock_items(id) ON DELETE CASCADE,
  quantity_delta REAL NOT NULL CHECK (quantity_delta != 0)
);
CREATE INDEX IF NOT EXISTS idx_variant_recipes_variant ON variant_recipes (variant_id);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id            TEXT PRIMARY KEY,
  stock_item_id TEXT NOT NULL REFERENCES stock_items(id),
  kind          TEXT NOT NULL CHECK (kind IN ('purchase', 'consumption', 'waste', 'adjustment', 'return')),
  quantity      REAL NOT NULL CHECK (quantity != 0),
  notes         TEXT NOT NULL DEFAULT '',
  order_id      TEXT,
  reason        TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_created ON inventory_movements (created_at);

CREATE TRIGGER IF NOT EXISTS movement_validate BEFORE INSERT ON inventory_movements BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM stock_items WHERE id = NEW.stock_item_id)
    THEN RAISE(ABORT, 'Stock item missing') END;
  SELECT CASE WHEN (SELECT quantity FROM stock_items WHERE id = NEW.stock_item_id) + NEW.quantity < -0.000001
    THEN RAISE(ABORT, 'Insufficient stock') END;
END;

CREATE TRIGGER IF NOT EXISTS movement_apply AFTER INSERT ON inventory_movements BEGIN
  UPDATE stock_items
    SET quantity = MAX(0, quantity + NEW.quantity),
        total_price = MAX(0, quantity + NEW.quantity) * unit_cost,
        updated_at = NEW.created_at
    WHERE id = NEW.stock_item_id;
END;

CREATE TABLE IF NOT EXISTS purchase_orders (
  id          TEXT PRIMARY KEY,
  supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'received', 'cancelled')),
  notes       TEXT NOT NULL DEFAULT '',
  expected_on TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  sent_at     TEXT,
  received_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders (status);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
  id                TEXT PRIMARY KEY,
  purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  stock_item_id     TEXT NOT NULL REFERENCES stock_items(id),
  quantity          REAL NOT NULL CHECK (quantity > 0),
  unit_cost         REAL NOT NULL DEFAULT 0.0,
  received_quantity REAL NOT NULL DEFAULT 0.0
);
CREATE INDEX IF NOT EXISTS idx_purchase_order_lines_order ON purchase_order_lines (purchase_order_id);

-- =========================================================================
-- 11. MODULE: LOYALTY (Stamps, Points, Cashback & Customer Wallet Ledger)
-- =========================================================================

CREATE TABLE IF NOT EXISTS customer_ledger (
  id                 TEXT PRIMARY KEY,
  customer_id        TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  order_id           TEXT,
  kind               TEXT NOT NULL CHECK (kind IN ('earn', 'redeem', 'adjust', 'cashback')),
  stamps             INTEGER NOT NULL DEFAULT 0,
  points             INTEGER NOT NULL DEFAULT 0,
  cashback_cents     INTEGER NOT NULL DEFAULT 0,
  wallet_delta_cents INTEGER NOT NULL DEFAULT 0,
  note               TEXT NOT NULL DEFAULT '',
  expires_at         TEXT,
  created_at         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ledger_customer ON customer_ledger (customer_id);
CREATE INDEX IF NOT EXISTS idx_ledger_order ON customer_ledger (order_id);

-- =========================================================================
-- 12. DEFAULT SEED DATA (Chart of Accounts, Sync State, Base Settings)
-- =========================================================================

INSERT OR IGNORE INTO sync_state (id, version) VALUES (1, 1);

INSERT OR IGNORE INTO business_settings (id, business_name, vertical, brand_primary, brand_secondary, currency, tax_rate, open_hours_json, updated_at)
VALUES (
  'business_config',
  'CHTH Business',
  'cafe',
  '#059669',
  '#064e3b',
  'USD',
  0.0,
  '{"Monday":{"open":"08:00","close":"20:00","closed":false},"Tuesday":{"open":"08:00","close":"20:00","closed":false},"Wednesday":{"open":"08:00","close":"20:00","closed":false},"Thursday":{"open":"08:00","close":"20:00","closed":false},"Friday":{"open":"08:00","close":"22:00","closed":false},"Saturday":{"open":"09:00","close":"22:00","closed":false},"Sunday":{"open":"09:00","close":"18:00","closed":false}}',
  '2026-01-01T00:00:00.000Z'
);

INSERT OR IGNORE INTO ledger_accounts (code, name, account_type, normal_side, is_system) VALUES
('1000', 'Cash on Hand', 'asset', 'debit', 1),
('1010', 'Bank & Card Clearing', 'asset', 'debit', 1),
('1200', 'Inventory Asset', 'asset', 'debit', 1),
('2100', 'Customer Wallet Liability', 'liability', 'credit', 1),
('2200', 'Sales Tax Payable', 'liability', 'credit', 1),
('2300', 'Booking Deposits Held', 'liability', 'credit', 1),
('4000', 'Sales & Service Revenue', 'revenue', 'credit', 1),
('5000', 'Cost of Goods Sold (COGS)', 'expense', 'debit', 1),
('5100', 'Payroll & Commissions Expense', 'expense', 'debit', 1),
('5200', 'Operating Expenses', 'expense', 'debit', 1);

CREATE TABLE IF NOT EXISTS tenant_users (
  chth_user_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'customer',
  surfaces_json TEXT NOT NULL DEFAULT '["public"]',
  permissions_json TEXT NOT NULL DEFAULT '[]',
  staff_pin_hash TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tenant_invites (
  token TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'staff',
  surfaces_json TEXT NOT NULL DEFAULT '["public","daily"]',
  permissions_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  used_by TEXT DEFAULT NULL,
  created_at TEXT NOT NULL
);
