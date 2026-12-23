import { formatDigits } from '../jalali.ts';

export type StoreLocale = 'fa' | 'en';

export interface StoreProductVariant {
  id: string;
  titleFa: string;
  titleEn?: string;
  price: number;
  compareAtPrice?: number | null;
  stockQty: number;
}

export interface StoreProductItem {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  basePrice: number;
  compareAtPrice?: number | null;
  effectiveStock?: number | null;
  soldOut?: boolean;
  allowBackorder?: boolean;
  priceOnRequest?: boolean;
  attributes?: Record<string, unknown>;
  variants?: StoreProductVariant[];
}

export interface StoreCartLine {
  key: string;
  name: string;
  variantLabel?: string;
  unitPrice: number;
  quantity: number;
}

export interface StoreShippingZone {
  id: string;
  name: string;
  flatRate: number;
  freeOverSubtotal?: number | null;
}

export interface StoreTrackingStep {
  key: string;
  label: string;
  active: boolean;
  done: boolean;
}

export interface StoreFulfillmentOrder {
  id: string;
  orderNumber: string;
  trackingCode: string;
  customerName: string;
  totalAmount: number;
  currency?: string;
  createdAt: string;
  fulfillmentStatus: string;
  addressText?: string;
  carrier?: string;
  trackingNumber?: string;
}

export interface StockBadgeResult {
  state: 'in_stock' | 'low_stock' | 'backorder' | 'sold_out';
  label: string;
  tone: 'positive' | 'warning' | 'danger' | 'neutral';
}

export function deriveStockBadge(
  input: {
    stockQty?: number | null;
    soldOut?: boolean;
    allowBackorder?: boolean;
    lowStockThreshold?: number;
  },
  locale: StoreLocale = 'fa',
): StockBadgeResult {
  const threshold = Math.max(1, Math.trunc(input.lowStockThreshold ?? 5));
  const qty = input.stockQty === null || input.stockQty === undefined ? null : Number(input.stockQty);

  if (input.soldOut || (qty !== null && qty <= 0 && !input.allowBackorder)) {
    return {
      state: 'sold_out',
      label: locale === 'fa' ? 'ناموجود' : 'Sold out',
      tone: 'danger',
    };
  }
  if (input.allowBackorder && qty !== null && qty <= 0) {
    return {
      state: 'backorder',
      label: locale === 'fa' ? 'پیش‌فروش' : 'Backorder',
      tone: 'warning',
    };
  }
  if (qty !== null && qty > 0 && qty <= threshold) {
    return {
      state: 'low_stock',
      label:
        locale === 'fa'
          ? `تنها ${formatDigits(qty, 'fa')} عدد باقی‌مانده`
          : `Only ${qty} left`,
      tone: 'warning',
    };
  }
  return {
    state: 'in_stock',
    label: locale === 'fa' ? 'موجود' : 'In stock',
    tone: 'positive',
  };
}

export function fulfillmentStatusLabel(status: string, locale: StoreLocale = 'fa'): string {
  const s = String(status || '').toLowerCase();
  const map: Record<string, { fa: string; en: string }> = {
    pending: { fa: 'ثبت شده', en: 'Placed' },
    open: { fa: 'ثبت شده', en: 'Placed' },
    confirmed: { fa: 'تأیید شده', en: 'Confirmed' },
    packing: { fa: 'در حال بسته‌بندی', en: 'Packing' },
    shipped: { fa: 'ارسال شده', en: 'Shipped' },
    delivered: { fa: 'تحویل شده', en: 'Delivered' },
    cancelled: { fa: 'لغو شده', en: 'Cancelled' },
    returned: { fa: 'مرجوع شده', en: 'Returned' },
  };
  return map[s]?.[locale] ?? status;
}

export function fulfillmentStatusSteps(status: string, locale: StoreLocale = 'fa'): StoreTrackingStep[] {
  const s = String(status || 'open').toLowerCase();
  if (s === 'cancelled' || s === 'returned') {
    return [
      { key: 'placed', label: locale === 'fa' ? 'ثبت شده' : 'Placed', active: false, done: true },
      { key: s, label: fulfillmentStatusLabel(s, locale), active: true, done: false },
    ];
  }

  const order = ['placed', 'packing', 'shipped', 'delivered'];
  const currentIdx =
    s === 'delivered' ? 3 : s === 'shipped' ? 2 : s === 'packing' ? 1 : 0;

  return order.map((key, idx) => ({
    key,
    label: fulfillmentStatusLabel(key === 'placed' ? 'open' : key, locale),
    active: idx === currentIdx,
    done: idx < currentIdx,
  }));
}
