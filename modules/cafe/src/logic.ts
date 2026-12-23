import { toAsciiDigits, toPersianDigits as sharedPersianDigits } from '@chth/ui/jalali';
import { formatMoney } from '@chth/ui/money';

function escHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface SmsProvider {
  sendOtp(phone: string, code: string): Promise<{ ok: boolean; provider: string }>;
}

export class ConsoleSmsProvider implements SmsProvider {
  async sendOtp(phone: string, code: string): Promise<{ ok: boolean; provider: string }> {
    void phone;
    void code;
    return { ok: true, provider: 'console-dev' };
  }
}

export interface DeliveryZoneSpec {
  name: string;
  fee: number;
  minOrder: number;
  freeOver?: number;
}

export interface ItemAvailabilityRule {
  isSoldOut?: boolean | number;
  stockQty?: number | null;
  availStart?: string | null;
  availEnd?: string | null;
  availDays?: number[];
}

export function normalizePersianDigits(input: string): string {
  return toAsciiDigits(input || '');
}

export function toPersianDigits(input: string | number): string {
  return sharedPersianDigits(input);
}

export function normalizePersianPhone(raw: string): string {
  const clean = normalizePersianDigits(raw).replace(/[\s()-]+/g, '');
  if (/^\+989\d{9}$/.test(clean)) return `0${clean.slice(3)}`;
  if (/^00989\d{9}$/.test(clean)) return `0${clean.slice(4)}`;
  if (/^989\d{9}$/.test(clean)) return `0${clean.slice(2)}`;
  if (/^9\d{9}$/.test(clean)) return `0${clean}`;
  return clean;
}

export function normalizeSearchText(raw: string): string {
  return normalizePersianDigits(raw)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\s]+/g, ' ')
    .trim()
    .toLowerCase();
}

export function formatJalaliDate(iso: string | Date, locale: 'fa' | 'en' = 'fa'): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso || '');
  try {
    return new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR-u-ca-persian' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function formatToman(amount: number, locale: 'fa' | 'en' = 'fa'): string {
  return formatMoney(Number(amount || 0), { currency: 'IRT', locale });
}

export function parseTimeToMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(normalizePersianDigits(hhmm || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function isItemAvailableNow(
  rule: ItemAvailabilityRule,
  nowMinuteOfDay: number,
  weekday: number,
): boolean {
  if (rule.isSoldOut === true || Number(rule.isSoldOut) === 1) return false;
  if (rule.stockQty !== null && rule.stockQty !== undefined && Number(rule.stockQty) <= 0) return false;
  if (Array.isArray(rule.availDays) && rule.availDays.length > 0 && !rule.availDays.includes(weekday)) {
    return false;
  }
  const start = rule.availStart ? parseTimeToMinutes(rule.availStart) : null;
  const end = rule.availEnd ? parseTimeToMinutes(rule.availEnd) : null;
  if (start !== null && end !== null) {
    if (start <= end) {
      return nowMinuteOfDay >= start && nowMinuteOfDay <= end;
    }
    return nowMinuteOfDay >= start || nowMinuteOfDay <= end;
  }
  return true;
}

export function generateScheduledSlots(
  prepMinutes: number,
  openMinutes = 8 * 60,
  closeMinutes = 23 * 60,
  nowMinutes = 9 * 60,
  stepMinutes = 15,
): string[] {
  const start = Math.max(openMinutes, Math.ceil((nowMinutes + Math.max(5, prepMinutes)) / stepMinutes) * stepMinutes);
  const out: string[] = [];
  for (let m = start; m <= closeMinutes; m += stepMinutes) {
    const h = Math.floor(m / 60) % 24;
    const min = m % 60;
    out.push(`${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`);
  }
  return out;
}

export function computeDeliveryQuote(
  zones: readonly DeliveryZoneSpec[],
  zoneName: string,
  subtotal: number,
): { ok: boolean; fee: number; minOrder: number; reason?: string } {
  const zone = zones.find((z) => z.name.toLowerCase() === zoneName.trim().toLowerCase());
  if (!zone) return { ok: false, fee: 0, minOrder: 0, reason: 'Delivery zone not found' };
  if (subtotal < zone.minOrder) {
    return {
      ok: false,
      fee: zone.fee,
      minOrder: zone.minOrder,
      reason: `Minimum order for ${zone.name} is ${zone.minOrder}`,
    };
  }
  const freeOver = zone.freeOver && zone.freeOver > 0 ? zone.freeOver : null;
  const fee = freeOver !== null && subtotal >= freeOver ? 0 : Math.max(0, zone.fee);
  return { ok: true, fee, minOrder: zone.minOrder };
}

export type ClubTier = 'bronze' | 'silver' | 'gold' | 'vip';

export function computeClubTier(visits: number): ClubTier {
  if (visits >= 30) return 'vip';
  if (visits >= 15) return 'gold';
  if (visits >= 5) return 'silver';
  return 'bronze';
}

export function computeStampProgress(stamps: number, target = 8): { stamps: number; target: number; freeDrinksAvailable: number; towardsNext: number } {
  const safe = Math.max(0, Math.floor(stamps));
  return {
    stamps: safe,
    target,
    freeDrinksAvailable: Math.floor(safe / target),
    towardsNext: safe % target,
  };
}

export interface PrepForecastInput {
  itemName: string;
  recent7dQty: number;
}

export function computePrepForecast(
  history: readonly PrepForecastInput[],
  bufferMultiplier = 1.15,
): { itemName: string; dailyAvg: number; recommendedPrep: number }[] {
  return history.map((h) => {
    const dailyAvg = Math.round((Math.max(0, h.recent7dQty) / 7) * 10) / 10;
    const recommendedPrep = Math.max(1, Math.ceil(dailyAvg * bufferMultiplier));
    return { itemName: h.itemName, dailyAvg, recommendedPrep };
  });
}

export interface CafeHourEntry {
  weekday: number;
  open_time: string;
  close_time: string;
  is_closed?: number | boolean;
}

export function isCafeOpenNow(hours: readonly CafeHourEntry[], now = new Date()): { open: boolean; nextChange?: string } {
  if (!Array.isArray(hours) || hours.length === 0) return { open: true };
  const weekday = now.getDay();
  const today = hours.find((h) => Number(h.weekday) === weekday);
  if (!today) return { open: true };
  if (today.is_closed === true || Number(today.is_closed) === 1) return { open: false };
  const start = parseTimeToMinutes(today.open_time);
  const end = parseTimeToMinutes(today.close_time);
  if (start === null || end === null) return { open: true };
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  if (start <= end) {
    const open = nowMinutes >= start && nowMinutes < end;
    return { open, nextChange: open ? today.close_time : today.open_time };
  }
  const open = nowMinutes >= start || nowMinutes < end;
  return { open, nextChange: open ? today.close_time : today.open_time };
}

function parseIdArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function computePromotionDiscount(
  promotions: readonly Record<string, any>[],
  lines: readonly { catalog_item_id: string; category_id?: string; line_total: number }[],
  now = new Date(),
): { discount: number; appliedNames: string[] } {
  if (!promotions.length || !lines.length) return { discount: 0, appliedNames: [] };
  const dateStr = now.toISOString().slice(0, 10);
  const weekday = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let totalDiscount = 0;
  const appliedNames: string[] = [];

  for (const promo of promotions) {
    if (promo.active === false || Number(promo.active ?? 1) === 0) continue;
    if (promo.starts_on && String(promo.starts_on) > dateStr) continue;
    if (promo.ends_on && String(promo.ends_on) < dateStr) continue;
    const days = parseIdArray(promo.days).map(Number);
    if (days.length > 0 && !days.includes(weekday)) continue;
    const startMin = promo.start_time ? parseTimeToMinutes(String(promo.start_time)) : null;
    const endMin = promo.end_time ? parseTimeToMinutes(String(promo.end_time)) : null;
    if (startMin !== null && endMin !== null) {
      const inWindow = startMin <= endMin
        ? nowMinutes >= startMin && nowMinutes <= endMin
        : nowMinutes >= startMin || nowMinutes <= endMin;
      if (!inWindow) continue;
    }

    const catIds = new Set(parseIdArray(promo.category_ids));
    const itemIds = new Set(parseIdArray(promo.item_ids));
    let eligibleTotal = 0;
    for (const line of lines) {
      const matchesAll = catIds.size === 0 && itemIds.size === 0;
      const matchesItem = itemIds.has(line.catalog_item_id);
      const matchesCat = line.category_id ? catIds.has(line.category_id) : false;
      if (matchesAll || matchesItem || matchesCat) {
        eligibleTotal += Math.max(0, Number(line.line_total || 0));
      }
    }
    if (eligibleTotal <= 0) continue;

    const val = Math.max(0, Number(promo.value || 0));
    const discount = promo.kind === 'fixed'
      ? Math.min(eligibleTotal, val)
      : Math.min(eligibleTotal, Math.round((eligibleTotal * Math.min(100, val)) / 100));
    if (discount > 0) {
      totalDiscount += discount;
      appliedNames.push(String(promo.name || 'Promo'));
    }
  }

  const orderSubtotal = lines.reduce((s, l) => s + Math.max(0, Number(l.line_total || 0)), 0);
  return { discount: Math.min(orderSubtotal, Math.round(totalDiscount)), appliedNames };
}

export function buildThermalReceiptHtml(
  receipt: {
    businessName: string;
    orderNumber: string;
    trackingCode: string;
    fulfillmentType: string;
    tableLabel?: string;
    createdAt: string;
    items: { name: string; quantity: number; total: number }[];
    deliveryFee?: number;
    totalAmount: number;
    paymentMethod: string;
  },
  locale: 'fa' | 'en' = 'fa',
): string {
  const dir = locale === 'fa' ? 'rtl' : 'ltr';
  const rows = receipt.items
    .map(
      (i) =>
        `<tr><td>${escHtml(i.name)} × ${locale === 'fa' ? toPersianDigits(i.quantity) : escHtml(i.quantity)}</td><td style="text-align:end">${escHtml(formatToman(i.total, locale))}</td></tr>`,
    )
    .join('');
  return `<!doctype html><html dir="${dir}" lang="${locale}"><head><meta charset="utf-8"><style>@media print{@page{margin:2mm;size:80mm auto;}}body{font-family:Vazirmatn,monospace;width:72mm;margin:0 auto;padding:8px;font-size:12px;}h2{margin:0 0 4px;font-size:15px;}table{width:100%;border-collapse:collapse;}td{padding:3px 0;border-bottom:1px dashed #999;}</style></head><body><h2>${escHtml(receipt.businessName)}</h2><div>${escHtml(receipt.orderNumber)} · ${escHtml(receipt.trackingCode)}</div><div>${escHtml(formatJalaliDate(receipt.createdAt, locale))} · ${escHtml(receipt.fulfillmentType)}${receipt.tableLabel ? ` (${escHtml(receipt.tableLabel)})` : ''}</div><hr><table>${rows}</table>${receipt.deliveryFee ? `<div>${locale === 'fa' ? 'پیک' : 'Delivery'}: ${escHtml(formatToman(receipt.deliveryFee, locale))}</div>` : ''}<h3>${locale === 'fa' ? 'جمع کل' : 'Total'}: ${escHtml(formatToman(receipt.totalAmount, locale))}</h3><div>${escHtml(receipt.paymentMethod)}</div></body></html>`;
}
