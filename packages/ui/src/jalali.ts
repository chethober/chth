export const PERSIAN_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const GREGORIAN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** Saturday-first JS Date.getDay() order: [Sat=6, Sun=0, Mon=1, Tue=2, Wed=3, Thu=4, Fri=5]. */
export const SATURDAY_FIRST_WEEKDAYS = [6, 0, 1, 2, 3, 4, 5] as const;

export const WEEKDAY_SHORT: Record<number, { fa: string; en: string }> = {
  6: { fa: 'ش', en: 'Sat' },
  0: { fa: 'ی', en: 'Sun' },
  1: { fa: 'د', en: 'Mon' },
  2: { fa: 'س', en: 'Tue' },
  3: { fa: 'چ', en: 'Wed' },
  4: { fa: 'پ', en: 'Thu' },
  5: { fa: 'ج', en: 'Fri' },
};

export const WEEKDAY_FULL: Record<number, { fa: string; en: string }> = {
  6: { fa: 'شنبه', en: 'Saturday' },
  0: { fa: 'یکشنبه', en: 'Sunday' },
  1: { fa: 'دوشنبه', en: 'Monday' },
  2: { fa: 'سه‌شنبه', en: 'Tuesday' },
  3: { fa: 'چهارشنبه', en: 'Wednesday' },
  4: { fa: 'پنجشنبه', en: 'Thursday' },
  5: { fa: 'جمعه', en: 'Friday' },
};

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

/** Persian (U+06F0) and Arabic-Indic (U+0660) digits to ASCII. Nullish input becomes ''. */
export function toAsciiDigits(raw: unknown): string {
  return String(raw ?? '').replace(/[۰-۹٠-٩]/g, (d) => {
    const code = d.charCodeAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return d;
  });
}

export function formatDigits(input: string | number, lang: 'fa' | 'en'): string {
  return lang === 'fa' ? toPersianDigits(input) : String(input);
}

/**
 * The gym tracker's inlined `toPersianDigits`. Null and undefined stay blank, matching the
 * page script that cannot import this module.
 */
export const TO_PERSIAN_DIGITS_SOURCE = `    function toPersianDigits(num) {
      if (num === null || num === undefined) return '';
      const persianNumbers = [${PERSIAN_DIGITS.map((d) => `'${d}'`).join(', ')}];
      return num.toString().replace(/\\d/g, x => persianNumbers[parseInt(x)]);
    }`;

/**
 * Pure Birashk / Borkowski-exact Iranian Jalali calendar conversion covering 1200–1600 SH
 * (validated on leap years 1399, 1403, 1404, 1408).
 */
const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192,
  2262, 2324, 2394, 2456, 3178,
];

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm = 0;
  let jump = 0;
  let n = 0;

  if (jy < jp || jy >= JALALI_BREAKS[bl - 1]) {
    throw new RangeError(`Invalid Jalali year: ${jy}`);
  }

  for (let i = 1; i < bl; i++) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += Math.trunc(jump / 33) * 8 + Math.trunc((jump % 33) / 4);
    jp = jm;
  }
  n = jy - jp;
  leapJ += Math.trunc(n / 33) * 8 + Math.trunc(((n % 33) + 3) / 4);
  if (jump % 33 === 4 && jump - n === 4) leapJ += 1;

  const leapG = Math.trunc(gy / 4) - Math.trunc((Math.trunc(gy / 100) + 1) * 3 / 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + Math.trunc((jump + 4) / 33) * 33;
  let leap = (((n + 1) % 33) - 1) % 4;
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}

export function isJalaliLeapYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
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

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + Math.trunc((Math.trunc((4 * jdn + 183187720) / 146097) * 3) / 4) * 4 - 3908;
  const i = Math.trunc((j % 1461) / 4) * 5 + 308;
  const gd = Math.trunc((i % 153) / 5) + 1;
  const gm = (Math.trunc(i / 153) % 12) + 1;
  const gy = Math.trunc(j / 1461) - 100100 + Math.trunc((8 - gm) / 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - Math.trunc(jm / 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): { jy: number; jm: number; jd: number } {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  let jm = 0;
  let jd = 0;
  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + Math.trunc(k / 31);
      jd = (k % 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + Math.trunc(k / 30);
  jd = (k % 30) + 1;
  return { jy, jm, jd };
}

export function toJalali(gy: number, gm: number, gd: number): { jy: number; jm: number; jd: number } {
  return d2j(g2d(gy, gm, gd));
}

export function toGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  return d2g(j2d(jy, jm, jd));
}

export function isoFromGregorian(gy: number, gm: number, gd: number): string {
  return `${String(gy).padStart(4, '0')}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export function parseIsoDate(dateIso: string): { gy: number; gm: number; gd: number } {
  const [y, m, d] = dateIso.slice(0, 10).split('-').map(Number);
  return { gy: y || 2026, gm: m || 1, gd: d || 1 };
}

export interface CalendarCell {
  isoDate: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  weekday: number;
}

/**
 * Generates a Saturday-first month grid (42 cells max / whole weeks) in either Jalali or Gregorian.
 */
export function buildMonthGrid(
  calendar: 'persian' | 'gregorian',
  year: number,
  month: number,
): { cells: CalendarCell[]; labelFa: string; labelEn: string } {
  let daysInMonth: number;
  let firstIso: string;

  if (calendar === 'persian') {
    daysInMonth = jalaliMonthLength(year, month);
    const g = toGregorian(year, month, 1);
    firstIso = isoFromGregorian(g.gy, g.gm, g.gd);
  } else {
    daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    firstIso = isoFromGregorian(year, month, 1);
  }

  const firstJsDay = new Date(`${firstIso}T12:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
  const satOffset = (firstJsDay + 1) % 7; // Sat=0, Sun=1, ..., Fri=6

  const cells: CalendarCell[] = [];
  for (let i = 0; i < satOffset; i++) {
    cells.push({ isoDate: '', dayNumber: 0, isCurrentMonth: false, weekday: SATURDAY_FIRST_WEEKDAYS[i]! });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const isoDate =
      calendar === 'persian'
        ? (() => {
            const g = toGregorian(year, month, d);
            return isoFromGregorian(g.gy, g.gm, g.gd);
          })()
        : isoFromGregorian(year, month, d);
    const wd = new Date(`${isoDate}T12:00:00Z`).getUTCDay();
    cells.push({ isoDate, dayNumber: d, isCurrentMonth: true, weekday: wd });
  }

  while (cells.length % 7 !== 0) {
    const idx = cells.length % 7;
    cells.push({ isoDate: '', dayNumber: 0, isCurrentMonth: false, weekday: SATURDAY_FIRST_WEEKDAYS[idx]! });
  }

  const labelFa =
    calendar === 'persian'
      ? `${PERSIAN_MONTHS[month - 1] ?? ''} ${toPersianDigits(year)}`
      : `${GREGORIAN_MONTHS[month - 1] ?? ''} ${year}`;
  const labelEn =
    calendar === 'persian'
      ? `${PERSIAN_MONTHS[month - 1] ?? ''} ${year}`
      : `${GREGORIAN_MONTHS[month - 1] ?? ''} ${year}`;

  return { cells, labelFa, labelEn };
}

export function formatTime24h(isoInstant: string, timeZone = 'Asia/Tehran', lang: 'fa' | 'en' = 'fa'): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timeZone || 'Asia/Tehran',
    }).format(new Date(isoInstant));
    return formatDigits(fmt, lang);
  } catch {
    return formatDigits(isoInstant.slice(11, 16), lang);
  }
}

export function formatDisplayDate(isoInstantOrDate: string, lang: 'fa' | 'en' = 'fa', timeZone = 'Asia/Tehran'): string {
  const iso = isoInstantOrDate.length === 10 ? `${isoInstantOrDate}T12:00:00.000Z` : isoInstantOrDate;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return isoInstantOrDate;
  if (lang === 'fa') {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    const { gy, gm, gd } = parseIsoDate(parts);
    const j = toJalali(gy, gm, gd);
    return toPersianDigits(`${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`);
  }
  return new Intl.DateTimeFormat('en-GB', { timeZone: timeZone || 'Asia/Tehran', dateStyle: 'medium' }).format(d);
}

/** First weekday as Date.getUTCDay(): Saturday (6) for Persian and Arabic, Monday (1) for ru/es, Sunday (0) for English. */
export function weekStart(locale: string): number {
  const lang = locale.toLowerCase().slice(0, 2);
  if (lang === 'fa' || lang === 'ar') return 6;
  if (lang === 'ru' || lang === 'es') return 1;
  return 0;
}

/** "18:30" in 24-hour form, Persian digits when lang is fa. */
export function formatClock(value: string, lang: 'fa' | 'en' = 'en'): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value ?? ''));
  if (!m) return '';
  const text = `${m[1].padStart(2, '0')}:${m[2]}`;
  return formatDigits(text, lang);
}
