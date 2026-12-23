import { toPersianDigits } from './jalali.ts';
import type { Locale } from './kit/locales.js';

export const DEFAULT_CURRENCY = 'IRT';

const TOMAN_CODES = new Set(['IRT', 'تومان', 'toman', 'Toman', 'TOMAN', 'IRR', 'ریال', '﷼']);
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

function toArabicDigits(input: string): string {
  return input.replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

/**
 * Display label for a currency code.
 * Maps IRT/IRR/toman variants to localized تومان / Toman so Iranian tenants never display raw IRR or USD.
 */
export function currencyLabel(currency?: string | null, locale: Locale = 'fa'): string {
  const raw = String(currency ?? '').trim() || DEFAULT_CURRENCY;
  if (raw === 'IRT' || raw === 'IRR' || raw.toLowerCase() === 'toman' || raw === 'تومان') {
    return locale === 'fa' || locale === 'ar' ? 'تومان' : 'Toman';
  }
  return raw;
}

export function isWholeCurrency(currency?: string | null): boolean {
  const raw = String(currency ?? '').trim() || DEFAULT_CURRENCY;
  return TOMAN_CODES.has(raw);
}

function isSuffixCurrency(currency: string): boolean {
  return isWholeCurrency(currency) || /^[\u0600-\u06FF]/.test(currency) || currency.toLowerCase() === 'toman';
}

export interface FormatMoneyOptions {
  currency?: string | null;
  locale?: Locale;
  trimZeros?: boolean;
}

/**
 * Shared money formatter across tenant-node and modules.
 * - Default currency: IRT (displayed as تومان in fa / Toman in en).
 * - Whole amounts for تومان / IRT / ریال with localized digits (Persian in fa, Western in en).
 * - Negatives use the typographic minus sign `−`.
 */
export function formatMoney(amount: number, opts: FormatMoneyOptions = {}): string {
  const locale: Locale = opts.locale ?? 'fa';
  const rawCurrency = String(opts.currency ?? '').trim() || DEFAULT_CURRENCY;
  const label = currencyLabel(rawCurrency, locale);
  const value = Number(amount) || 0;
  const whole = isWholeCurrency(rawCurrency);
  const decimals = whole ? 0 : 2;
  const abs = whole ? Math.round(Math.abs(value)) : Math.abs(value);

  const grouped = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: opts.trimZeros ? 0 : decimals,
    maximumFractionDigits: decimals,
  }).format(abs);

  const digits =
    locale === 'fa' ? toPersianDigits(grouped) : locale === 'ar' ? toArabicDigits(grouped) : grouped;

  const sign = value < 0 && abs !== 0 ? '−' : '';
  return isSuffixCurrency(rawCurrency) ? `${sign}${digits} ${label}` : `${sign}${label}${digits}`;
}

/**
 * Formats an integer minor-unit amount (cents/stored units divided by 100) using {@link formatMoney}.
 */
export function formatCents(cents: number, opts: FormatMoneyOptions = {}): string {
  return formatMoney((Number(cents) || 0) / 100, opts);
}
