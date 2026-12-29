import {
  CalendarDate,
  GregorianCalendar,
  PersianCalendar,
  Time,
  parseDate,
  toCalendar,
  type DateValue,
} from '@internationalized/date';
import { toAsciiDigits } from '../jalali.ts';

const GREGORIAN_CAL = new GregorianCalendar();
const PERSIAN_CAL = new PersianCalendar();

/** Normalize Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII (0-9). */
export function normalizeDigitsInput(raw: string): string {
  return toAsciiDigits(raw);
}

/** Parse an ISO YYYY-MM-DD string into a CalendarDate in the target calendar. */
export function isoToCalendarDate(iso: string | null | undefined, calendar: 'persian' | 'gregorian'): CalendarDate | null {
  if (!iso) return null;
  const normalized = normalizeDigitsInput(iso).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return null;
  try {
    const greg = parseDate(normalized);
    return calendar === 'persian' ? toCalendar(greg, PERSIAN_CAL) : greg;
  } catch {
    return null;
  }
}

/** Convert any React Aria DateValue (Jalali or Gregorian) to ISO YYYY-MM-DD Gregorian. */
export function calendarDateToIso(date: DateValue | null | undefined): string {
  if (!date) return '';
  try {
    const greg = toCalendar(date, GREGORIAN_CAL);
    return `${String(greg.year).padStart(4, '0')}-${String(greg.month).padStart(2, '0')}-${String(greg.day).padStart(2, '0')}`;
  } catch {
    return '';
  }
}

/** Parse a 24-hour HH:MM string (accepting Persian/Arabic-Indic/Latin digits) into a React Aria Time. */
export function isoTimeToTime(hhmm: string | null | undefined): Time | null {
  if (!hhmm) return null;
  const normalized = normalizeDigitsInput(hhmm).trim();
  const m = normalized.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return new Time(hour, minute);
}

/** Convert a React Aria TimeValue to 24-hour HH:MM string. */
export function timeToIso(time: { hour: number; minute: number } | null | undefined): string {
  if (!time) return '';
  return `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
}

/** Split an ISO datetime-local string (`YYYY-MM-DDTHH:MM` or `YYYY-MM-DD HH:MM`) into date + time. */
export function splitDateTime(raw: string | null | undefined): { date: string; time: string } {
  if (!raw) return { date: '', time: '' };
  const s = normalizeDigitsInput(raw).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{1,2}:\d{2}))?/);
  if (!m) return { date: '', time: '' };
  const date = m[1] ?? '';
  const time = m[2] ? m[2].padStart(5, '0') : '00:00';
  return { date, time };
}

/** Join ISO date (`YYYY-MM-DD`) and 24h time (`HH:MM`) into `YYYY-MM-DDTHH:MM`. */
export function joinDateTime(dateIso: string, time24: string): string {
  if (!dateIso) return '';
  const t = isoTimeToTime(time24);
  return `${dateIso}T${t ? timeToIso(t) : '00:00'}`;
}

/** Days in Esfand (month 12) for a given Jalali year via @internationalized/date PersianCalendar. */
export function persianEsfandDays(jy: number): number {
  return PERSIAN_CAL.getDaysInMonth(new CalendarDate(PERSIAN_CAL, jy, 12, 1));
}
