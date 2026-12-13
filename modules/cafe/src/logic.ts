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
  return String(input || '')
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660));
}

export function toPersianDigits(input: string | number): string {
  const map = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(input).replace(/\d/g, (d) => map[Number(d)]!);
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
  const rounded = Math.round(Number(amount || 0));
  const formatted = rounded.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US');
  return locale === 'fa' ? `${formatted} تومان` : `${formatted} Toman`;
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
        `<tr><td>${i.name} × ${locale === 'fa' ? toPersianDigits(i.quantity) : i.quantity}</td><td style="text-align:end">${formatToman(i.total, locale)}</td></tr>`,
    )
    .join('');
  return `<!doctype html><html dir="${dir}" lang="${locale}"><head><meta charset="utf-8"><style>@media print{@page{margin:2mm;size:80mm auto;}}body{font-family:Vazirmatn,monospace;width:72mm;margin:0 auto;padding:8px;font-size:12px;}h2{margin:0 0 4px;font-size:15px;}table{width:100%;border-collapse:collapse;}td{padding:3px 0;border-bottom:1px dashed #999;}</style></head><body><h2>${receipt.businessName}</h2><div>${receipt.orderNumber} · ${receipt.trackingCode}</div><div>${formatJalaliDate(receipt.createdAt, locale)} · ${receipt.fulfillmentType}${receipt.tableLabel ? ` (${receipt.tableLabel})` : ''}</div><hr><table>${rows}</table>${receipt.deliveryFee ? `<div>${locale === 'fa' ? 'پیک' : 'Delivery'}: ${formatToman(receipt.deliveryFee, locale)}</div>` : ''}<h3>${locale === 'fa' ? 'جمع کل' : 'Total'}: ${formatToman(receipt.totalAmount, locale)}</h3><div>${receipt.paymentMethod}</div></body></html>`;
}
