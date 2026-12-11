const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const PERSIAN_DIGIT_MAP: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

export function toAsciiDigits(raw: unknown): string {
  return String(raw ?? '').replace(/[۰-۹٠-٩]/g, (d) => PERSIAN_DIGIT_MAP[d] ?? d);
}

export function toPersianDigits(raw: unknown): string {
  return String(raw ?? '').replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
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

const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192,
  2262, 2324, 2394, 2456, 3178,
];

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm = 0;
  let jump = 0;
  for (let i = 1; i < JALALI_BREAKS.length; i++) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += Math.trunc(jump / 33) * 8 + Math.trunc((jump % 33) / 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ += Math.trunc(n / 33) * 8 + Math.trunc(((n % 33) + 3) / 4);
  if (jump % 33 === 4 && jump - n === 4) leapJ += 1;
  const leapG = Math.trunc(gy / 4) - Math.trunc((Math.trunc(gy / 100) + 1) * 3 / 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + Math.trunc((jump + 4) / 33) * 33;
  let leap = (((n + 1) % 33) - 1) % 4;
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    Math.trunc(((gy + Math.trunc((gm - 8) / 6) + 100100) * 1461) / 4) +
    Math.trunc((153 * ((gm + 9) % 12) + 2) / 5) +
    gd -
    34840408;
  d = d - Math.trunc((Math.trunc((gy + 100100 + Math.trunc((gm - 8) / 6)) / 100) * 3) / 4) + 752;
  return d;
}

export function toJalaliDate(gy: number, gm: number, gd: number): { jy: number; jm: number; jd: number } {
  const jdn = g2d(gy, gm, gd);
  let jy = gy - 621;
  const r = jalCal(jy);
  let k = jdn - g2d(gy, 3, r.march);
  if (k >= 0) {
    if (k <= 185) return { jy, jm: 1 + Math.trunc(k / 31), jd: (k % 31) + 1 };
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  return { jy, jm: 7 + Math.trunc(k / 30), jd: (k % 30) + 1 };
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
