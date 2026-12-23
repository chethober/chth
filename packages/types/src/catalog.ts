import type { BusinessVertical } from './modules.ts';

export const CATALOG_ITEM_TYPES = [
  'physical',
  'service',
  'menu_item',
  'bookable',
] as const;

export type CatalogItemType = (typeof CATALOG_ITEM_TYPES)[number];

export type OrderType =
  | 'dine_in'
  | 'takeout'
  | 'pickup'
  | 'delivery'
  | 'shipping'
  | 'appointment'
  | 'pos_sale';

export type OrderStatus = 'open' | 'in_progress' | 'fulfilled' | 'cancelled';

export type PaymentStatus =
  | 'unpaid'
  | 'deposit_paid'
  | 'paid'
  | 'partially_refunded'
  | 'refunded';

export type CommissionType = 'none' | 'percent_revenue' | 'percent_margin' | 'fixed_per_item';

export interface BusinessSettings {
  id: string;
  business_name: string;
  vertical: BusinessVertical;
  tagline: string;
  shout_out: string;
  logo_url: string;
  r2_public_url: string;
  brand_primary: string;
  brand_secondary: string;
  appearance_json: string;
  time_zone: string;
  currency: string;
  tax_rate: number;
  open_hours_json: string;
  contact_phone: string;
  address: string;
  city: string;
  country: string;
  calendar_system: string;
  secondary_calendar: string;
  module_configs_json: string;
  enabled_modules_json?: string;
  notify_sales?: number;
  notify_shifts?: number;
  notify_tasks?: number;
  notify_daily_report?: number;
  notify_low_stock?: number;
  notify_bookings?: number;
  updated_at: string;
}

export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
  display_order: number;
  is_private: number;
  applicable_types_json: string;
  translations: string;
}

export interface CatalogItem {
  id: string;
  category_id: string;
  item_type: CatalogItemType;
  sku: string | null;
  name: string;
  description: string;
  base_price: number;
  cost_price: number;
  track_inventory: number;
  stock_qty: number | null;
  duration_minutes: number | null;
  buffer_minutes: number;
  capacity: number;
  deposit_amount: number;
  weight_grams: number | null;
  requires_shipping: number;
  is_active: number;
  is_in_stock: number;
  image_url: string;
  media_key: string;
  badge: string;
  display_order: number;
  attributes_json: string;
  translations: string;
  created_at: string;
  updated_at: string;
}

export interface CatalogVariant {
  id: string;
  catalog_item_id: string;
  group_name: string;
  name: string;
  sku: string | null;
  price_modifier: number;
  duration_delta_minutes: number;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string | null;
  customer_name: string;
  order_type: OrderType;
  table_id: string | null;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  shipping_fee: number;
  tip_amount: number;
  deposit_applied: number;
  total_amount: number;
  currency: string;
  payment_method: string;
  payment_status: PaymentStatus;
  external_payment_ref: string | null;
  status: OrderStatus;
  pickup_at: string | null;
  guest_note: string;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  catalog_item_id: string;
  item_type: CatalogItemType;
  item_name: string;
  assigned_staff_id: string | null;
  quantity: number;
  unit_price: number;
  variants_json: string;
  discount_amount: number;
  for_person: string;
  item_total: number;
}

export interface LedgerAccount {
  code: string;
  name: string;
  account_type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  normal_side: 'debit' | 'credit';
  is_system: number;
}

export interface JournalEntry {
  id: string;
  reference_type: string;
  reference_id: string | null;
  description: string;
  entry_date: string;
  created_by: string | null;
  created_at: string;
}

export interface JournalLine {
  id: string;
  entry_id: string;
  account_code: string;
  debit_cents: number;
  credit_cents: number;
  memo: string;
}

export interface StaffMember {
  id: string;
  chth_user_id: string | null;
  name: string;
  email: string | null;
  role: string;
  role_scope: 'admin' | 'desk';
  pin: string;
  hourly_rate: number;
  base_salary: number;
  commission_type: CommissionType;
  commission_rate: number;
  bookable_services_json: string;
  status: 'active' | 'inactive';
  created_at: string;
}

export interface Shift {
  id: string;
  staff_id: string;
  clock_in: string;
  clock_out: string | null;
  total_hours: number;
  total_pay: number;
  notes: string;
  created_at: string;
}

export interface PayrollRun {
  id: string;
  period_start: string;
  period_end: string;
  status: 'draft' | 'approved' | 'paid';
  total_gross_cents: number;
  created_at: string;
  paid_at: string | null;
}

export interface PayrollLine {
  id: string;
  payroll_run_id: string;
  staff_id: string;
  hours_worked: number;
  hourly_pay_cents: number;
  base_salary_cents: number;
  commission_cents: number;
  tips_cents: number;
  deductions_cents: number;
  net_pay_cents: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
  tags_json: string;
  wallet_balance_cents: number;
  created_at: string;
  updated_at: string;
}

export interface Booking {
  id: string;
  catalog_item_id: string;
  staff_id: string | null;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string;
  start_at: string;
  end_at: string;
  party_size: number;
  deposit_amount: number;
  deposit_paid: number;
  payment_intent_id: string | null;
  status: 'pending' | 'confirmed' | 'checked_in' | 'completed' | 'cancelled' | 'no_show';
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface DiningTable {
  id: string;
  label: string;
  zone: string;
  seats: number;
  qr_code_slug: string;
  active: number;
}

export interface KitchenTicket {
  id: string;
  order_id: string;
  station: string;
  status: 'queued' | 'preparing' | 'ready' | 'bumped';
  items_json: string;
  created_at: string;
  updated_at: string;
}

export interface GymExercise {
  id: string;
  name: string;
  muscle_group: string;
  equipment: string;
  gif_path: string;
  instructions: string;
  translations: string;
}

export interface GymProgram {
  id: string;
  title: string;
  goal: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  weeks: number;
  created_by_staff_id: string | null;
  is_public: number;
  created_at: string;
}

export interface GymSession {
  id: string;
  customer_id: string;
  program_id: string | null;
  title: string;
  started_at: string;
  ended_at: string | null;
  total_volume_kg: number;
  status: 'active' | 'completed' | 'discarded';
}
