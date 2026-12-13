export interface CheckoutLineInput {
  catalog_item_id: string;
  category_id?: string | null;
  name: string;
  unit_price: number;
  quantity: number;
  requires_shipping?: boolean;
}

export interface PromotionSpec {
  id: string;
  name: string;
  kind: 'percent' | 'fixed';
  value: number;
  category_ids?: string | string[];
  item_ids?: string | string[];
  starts_on?: string;
  ends_on?: string;
  active?: number | boolean;
}

export interface ShippingZoneSpec {
  id: string;
  name: string;
  flat_rate: number;
  free_over_subtotal?: number | null;
}

export interface CheckoutTotals {
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  taxAmount: number;
  totalAmount: number;
  freeOverSubtotal: number | null;
  freeShippingRemaining: number | null;
  freeShippingProgressPct: number;
  couponApplied: string | null;
}

function parseList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string' && raw) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function calculateStoreCheckout(input: {
  lines: CheckoutLineInput[];
  coupon?: PromotionSpec | null;
  shippingZone?: ShippingZoneSpec | null;
  taxRate?: number;
  nowIso?: string;
}): CheckoutTotals {
  const subtotal = Number(
    input.lines
      .reduce((acc, l) => acc + Math.max(0, Number(l.unit_price || 0)) * Math.max(1, Number(l.quantity || 1)), 0)
      .toFixed(2),
  );

  let discountAmount = 0;
  let couponApplied: string | null = null;
  const coupon = input.coupon;
  if (coupon && (coupon.active === undefined || Boolean(coupon.active))) {
    const today = (input.nowIso || new Date().toISOString()).slice(0, 10);
    const dateOk =
      (!coupon.starts_on || today >= coupon.starts_on.slice(0, 10)) &&
      (!coupon.ends_on || today <= coupon.ends_on.slice(0, 10));

    if (dateOk) {
      const catFilter = parseList(coupon.category_ids);
      const itemFilter = parseList(coupon.item_ids);
      const eligibleSubtotal =
        catFilter.length === 0 && itemFilter.length === 0
          ? subtotal
          : input.lines
              .filter(
                (l) =>
                  (itemFilter.length > 0 && itemFilter.includes(l.catalog_item_id)) ||
                  (catFilter.length > 0 && l.category_id && catFilter.includes(l.category_id)),
              )
              .reduce((acc, l) => acc + Number(l.unit_price) * l.quantity, 0);

      if (eligibleSubtotal > 0) {
        const rawDisc =
          coupon.kind === 'fixed'
            ? Number(coupon.value || 0)
            : (eligibleSubtotal * Math.min(100, Math.max(0, Number(coupon.value || 0)))) / 100;
        discountAmount = Number(Math.min(subtotal, Math.max(0, rawDisc)).toFixed(2));
        if (discountAmount > 0) couponApplied = coupon.name;
      }
    }
  }

  const afterDiscount = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));
  const needsShipping = input.lines.some((l) => l.requires_shipping !== false);
  const zone = input.shippingZone;
  const freeOverSubtotal =
    zone?.free_over_subtotal !== undefined && zone?.free_over_subtotal !== null && Number(zone.free_over_subtotal) > 0
      ? Number(zone.free_over_subtotal)
      : null;

  let shippingFee = 0;
  if (needsShipping && zone) {
    shippingFee = freeOverSubtotal !== null && afterDiscount >= freeOverSubtotal ? 0 : Math.max(0, Number(zone.flat_rate || 0));
  }

  const freeShippingRemaining = freeOverSubtotal !== null ? Math.max(0, Number((freeOverSubtotal - afterDiscount).toFixed(2))) : null;
  const freeShippingProgressPct =
    freeOverSubtotal !== null && freeOverSubtotal > 0 ? Math.min(100, Math.round((afterDiscount / freeOverSubtotal) * 100)) : 100;

  const rate = Math.max(0, Number(input.taxRate || 0));
  const taxAmount = Number(((afterDiscount + shippingFee) * rate).toFixed(2));
  const totalAmount = Number((afterDiscount + shippingFee + taxAmount).toFixed(2));

  return {
    subtotal,
    discountAmount,
    shippingFee,
    taxAmount,
    totalAmount,
    freeOverSubtotal,
    freeShippingRemaining,
    freeShippingProgressPct,
    couponApplied,
  };
}
