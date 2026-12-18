import { toAsciiDigits as sharedAscii, toJalali, toPersianDigits as sharedPersian } from '@chth/ui/jalali';

export function toAsciiDigits(raw: unknown): string {
  return sharedAscii(raw);
}

export function toPersianDigits(raw: unknown): string {
  if (raw == null) return '';
  return sharedPersian(typeof raw === 'number' ? raw : String(raw));
}

export function formatDigits(raw: unknown, lang: 'fa' | 'en'): string {
  return lang === 'fa' ? toPersianDigits(raw) : String(raw ?? '');
}

export function normalizePersianSearch(raw: unknown): string {
  return toAsciiDigits(raw)
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\u200C/g, ' ')
    .replace(/[يی]/g, 'ی')
    .replace(/[كک]/g, 'ک')
    .replace(/[ةه]/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ی')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatToman(amount: number, lang: 'fa' | 'en', currency = 'تومان'): string {
  const n = Math.round(Number(amount) || 0);
  const formatted = n.toLocaleString('en-US');
  if (lang === 'fa') {
    const label = currency === 'IRR' || currency === 'تومان' ? 'تومان' : currency;
    return `${toPersianDigits(formatted)} ${label}`;
  }
  const label = currency === 'تومان' ? 'Toman' : currency;
  return `${formatted} ${label}`;
}

/**
 * Forgiving parser for Persian & English catalog prices:
 * handles "1.25m", "850k", "۱٬۲۵۰٬۰۰۰", "۱.۲۵ میلیون", "۸۵۰ هزار",
 * and "توافقی" / "on request" / "تماس" -> priceOnRequest: true.
 */
export function parseForgivingPrice(raw: unknown): { price: number | null; priceOnRequest: boolean } {
  const norm = normalizePersianSearch(raw);
  if (!norm) return { price: null, priceOnRequest: false };
  if (
    norm.includes('توافقی') ||
    norm.includes('تماس') ||
    norm.includes('استعلام') ||
    norm.includes('on request') ||
    norm.includes('price on request') ||
    norm === 'rfq'
  ) {
    return { price: null, priceOnRequest: true };
  }

  let mult = 1;
  if (/(\bمیلیون\b|\bملیون\b|\bm\b|\bmillion\b)/.test(norm) || /\d\s*m\b/i.test(norm) || /\d\s*میلیون/.test(norm)) {
    mult = 1_000_000;
  } else if (/(\bهزار\b|\bk\b|\bthousand\b)/.test(norm) || /\d\s*k\b/i.test(norm) || /\d\s*هزار/.test(norm)) {
    mult = 1_000;
  }

  const cleaned = norm
    .replace(/[٬,،\s_]/g, '')
    .replace(/٫|\//g, '.')
    .replace(/[^0-9.]/g, '');

  if (!cleaned) return { price: null, priceOnRequest: false };
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val < 0) return { price: null, priceOnRequest: false };
  return { price: Math.round(val * mult), priceOnRequest: false };
}

export function toJalaliDate(gy: number, gm: number, gd: number): { jy: number; jm: number; jd: number } {
  return toJalali(gy, gm, gd);
}

export function formatJalaliDateTime(iso: string, lang: 'fa' | 'en', timeZone = 'Asia/Tehran'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
    if (lang === 'fa') {
      const j = toJalaliDate(Number(get('year')), Number(get('month')), Number(get('day')));
      return toPersianDigits(`${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')} · ${get('hour')}:${get('minute')}`);
    }
    return `${get('year')}-${get('month')}-${get('day')} · ${get('hour')}:${get('minute')}`;
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}
