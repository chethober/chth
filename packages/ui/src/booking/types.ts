import {
  GREGORIAN_MONTHS,
  PERSIAN_MONTHS,
  WEEKDAY_SHORT,
  formatDigits,
  parseIsoDate,
  toJalali,
} from '../jalali.ts';

export type BookingLocale = 'fa' | 'en';

export interface BookingServiceItem {
  id: string;
  name: string;
  description?: string;
  durationMinutes?: number;
  basePrice: number;
  imageUrl?: string;
}

export interface BookingStaffMember {
  id: string;
  name: string;
  role?: string;
  avatarUrl?: string;
}

export interface BookingTimeSlot {
  startAt: string;
  endAt?: string;
  available: boolean;
  held?: boolean;
}

export interface BookingDateStripItem {
  isoDate: string;
  weekday: number;
  weekdayShort: string;
  dayLabel: string;
  monthLabel: string;
}

export interface BookingConfirmationData {
  id: string;
  startAt: string;
  serviceName?: string;
  staffName?: string;
  icsUrl?: string;
  googleCalendarUrl?: string;
  manageToken?: string;
}

export interface BookingManageData {
  serviceName: string;
  customerName: string;
  startAt: string;
  status: string;
  icsUrl?: string;
  googleCalendarUrl?: string;
  canReschedule?: boolean;
}

export interface BookingTimelineItem {
  id: string;
  customerName: string;
  customerPhone?: string;
  serviceName: string;
  staffName?: string;
  startAt: string;
  endAt: string;
  status: string;
}

export function buildJalaliDateStrip(
  startIso: string,
  count = 14,
  locale: BookingLocale = 'fa',
): BookingDateStripItem[] {
  const safe = parseIsoDate(startIso.slice(0, 10));
  const baseUtc = Date.UTC(safe.gy, safe.gm - 1, safe.gd, 12, 0, 0);
  const out: BookingDateStripItem[] = [];
  const total = Math.max(1, Math.min(60, Math.trunc(count)));

  for (let i = 0; i < total; i += 1) {
    const dt = new Date(baseUtc + i * 86_400_000);
    const gy = dt.getUTCFullYear();
    const gm = dt.getUTCMonth() + 1;
    const gd = dt.getUTCDate();
    const isoDate = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
    const weekday = dt.getUTCDay();
    const weekdayShort = WEEKDAY_SHORT[weekday]?.[locale] ?? '';

    if (locale === 'fa') {
      const j = toJalali(gy, gm, gd);
      out.push({
        isoDate,
        weekday,
        weekdayShort,
        dayLabel: formatDigits(j.jd, 'fa'),
        monthLabel: PERSIAN_MONTHS[j.jm - 1] ?? '',
      });
    } else {
      out.push({
        isoDate,
        weekday,
        weekdayShort,
        dayLabel: String(gd),
        monthLabel: (GREGORIAN_MONTHS[gm - 1] ?? '').slice(0, 3),
      });
    }
  }
  return out;
}

export function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase();
  return `${parts[0]!.slice(0, 1)}${parts[1]!.slice(0, 1)}`.toUpperCase();
}

export function bookingStatusLabel(status: string, locale: BookingLocale = 'fa'): string {
  const s = String(status || '').toLowerCase();
  const labels: Record<string, { fa: string; en: string }> = {
    pending: { fa: 'در انتظار', en: 'Pending' },
    confirmed: { fa: 'تأیید شده', en: 'Confirmed' },
    checked_in: { fa: 'حضور یافته', en: 'Checked in' },
    completed: { fa: 'تکمیل شده', en: 'Completed' },
    cancelled: { fa: 'لغو شده', en: 'Cancelled' },
    no_show: { fa: 'عدم حضور', en: 'No show' },
  };
  return labels[s]?.[locale] ?? status;
}

export function bookingStatusTone(
  status: string,
): 'accent' | 'positive' | 'warning' | 'danger' | 'neutral' {
  const s = String(status || '').toLowerCase();
  if (s === 'completed' || s === 'confirmed') return 'positive';
  if (s === 'checked_in') return 'accent';
  if (s === 'pending') return 'warning';
  if (s === 'cancelled' || s === 'no_show') return 'danger';
  return 'neutral';
}
