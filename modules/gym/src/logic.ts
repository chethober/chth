import { formatMoney } from '@chth/ui/money';

export type GymLang = 'fa' | 'en';

export function formatToman(amount: number, locale: GymLang = 'fa'): string {
  return formatMoney(amount, { currency: 'IRT', locale });
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toAsciiDigits(input: string): string {
  return String(input || '')
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

export function normalizePhone(raw: string): string {
  return toAsciiDigits(raw).replace(/[\s\-()]/g, '').trim();
}

export function toIsoDay(iso: string): string {
  const s = String(iso || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function extendIsoDate(baseIso: string, addDays: number): string {
  const day = toIsoDay(baseIso) || new Date().toISOString().slice(0, 10);
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + Math.trunc(addDays));
  return dt.toISOString().slice(0, 10);
}

export function isExpiringWithinDays(
  expiresAt: string | null | undefined,
  days: number,
  nowIso: string = new Date().toISOString(),
): boolean {
  const expDay = toIsoDay(expiresAt || '');
  if (!expDay) return false;
  const today = toIsoDay(nowIso);
  if (!today) return false;
  const cutoff = extendIsoDate(today, Math.max(0, Math.trunc(days)));
  return expDay >= today && expDay <= cutoff;
}

export function computeAttendanceStreak(
  isoTimestamps: readonly string[],
  todayIso: string = new Date().toISOString(),
): number {
  const days = new Set<string>();
  for (const ts of isoTimestamps) {
    const d = toIsoDay(ts);
    if (d) days.add(d);
  }
  if (days.size === 0) return 0;

  const today = toIsoDay(todayIso);
  if (!today) return 0;
  let cursor = days.has(today) ? today : extendIsoDate(today, -1);
  if (!days.has(cursor)) return 0;

  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = extendIsoDate(cursor, -1);
  }
  return streak;
}

export interface CheckinPolicyMembership {
  status: string;
  expires_at?: string | null;
  remaining_sessions?: number | null;
}

export interface CheckinPolicyInput {
  membership: CheckinPolicyMembership | null;
  activeCheckinAt?: string | null;
  nowIso?: string;
  antiPassbackMinutes?: number;
  allowWalkin?: boolean;
}

export interface CheckinPolicyResult {
  allowed: boolean;
  reason?:
    | 'anti_passback'
    | 'no_membership'
    | 'membership_frozen'
    | 'membership_expired'
    | 'membership_cancelled'
    | 'no_sessions_left';
  status?: number;
}

export function evaluateCheckinPolicy(input: CheckinPolicyInput): CheckinPolicyResult {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const windowMin = Math.max(0, Number(input.antiPassbackMinutes ?? 30));

  if (input.activeCheckinAt && windowMin > 0) {
    const lastMs = Date.parse(input.activeCheckinAt);
    if (!Number.isNaN(lastMs) && !Number.isNaN(nowMs)) {
      const diffMin = (nowMs - lastMs) / 60_000;
      if (diffMin >= 0 && diffMin < windowMin) {
        return { allowed: false, reason: 'anti_passback', status: 409 };
      }
    }
  }

  const m = input.membership;
  if (!m) {
    if (input.allowWalkin === false) {
      return { allowed: false, reason: 'no_membership', status: 403 };
    }
    return { allowed: true };
  }

  const st = String(m.status || '').toLowerCase();
  if (st === 'frozen') return { allowed: false, reason: 'membership_frozen', status: 409 };
  if (st === 'cancelled') return { allowed: false, reason: 'membership_cancelled', status: 409 };
  if (st === 'expired') return { allowed: false, reason: 'membership_expired', status: 409 };

  const today = toIsoDay(nowIso);
  const expDay = toIsoDay(m.expires_at || '');
  if (expDay && today && expDay < today) {
    return { allowed: false, reason: 'membership_expired', status: 409 };
  }

  if (m.remaining_sessions !== null && m.remaining_sessions !== undefined && Number(m.remaining_sessions) <= 0) {
    return { allowed: false, reason: 'no_sessions_left', status: 409 };
  }

  return { allowed: true };
}

function bytesToHex(buf: ArrayBuffer): string {
  const arr = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < arr.length; i += 1) {
    out += (arr[i] ?? 0).toString(16).padStart(2, '0');
  }
  return out;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function signMediaToken(
  photoId: string,
  expUnixSec: number,
  secret: string,
): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret || 'gym-media-fallback-key'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const payload = enc.encode(`${photoId}:${Math.trunc(expUnixSec)}`);
  const sig = await crypto.subtle.sign('HMAC', key, payload);
  return bytesToHex(sig);
}

export async function verifyMediaToken(
  photoId: string,
  expUnixSec: number,
  sig: string,
  secret: string,
  nowUnixSec: number = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!photoId || !sig || !Number.isFinite(expUnixSec)) return false;
  if (Math.trunc(expUnixSec) < Math.trunc(nowUnixSec)) return false;
  const expected = await signMediaToken(photoId, expUnixSec, secret);
  return timingSafeHexEqual(expected.toLowerCase(), String(sig).toLowerCase());
}

export interface MemberBadge {
  id: string;
  label: { fa: string; en: string };
  earned: boolean;
}

export function computeMemberBadges(stats: {
  totalCheckins: number;
  streak: number;
  totalWorkouts: number;
  prCount: number;
}): MemberBadge[] {
  return [
    {
      id: 'first_checkin',
      label: { fa: 'اولین ورود', en: 'First check-in' },
      earned: stats.totalCheckins >= 1,
    },
    {
      id: 'streak_3',
      label: { fa: 'پیوستگی ۳ روزه', en: '3-day streak' },
      earned: stats.streak >= 3,
    },
    {
      id: 'streak_7',
      label: { fa: 'پیوستگی ۷ روزه', en: '7-day streak' },
      earned: stats.streak >= 7,
    },
    {
      id: 'workouts_10',
      label: { fa: '۱۰ جلسه تمرین', en: '10 workouts' },
      earned: stats.totalWorkouts >= 10,
    },
    {
      id: 'first_pr',
      label: { fa: 'اولین رکورد شخصی', en: 'First PR' },
      earned: stats.prCount >= 1,
    },
  ];
}

export interface BmiSuggestion {
  bmi: number;
  category: 'underweight' | 'normal' | 'overweight' | 'obese';
  goal: string;
  recommendedFocus: { fa: string; en: string };
}

export function computeBmiSuggestion(heightCm: number, weightKg: number): BmiSuggestion | null {
  const h = Number(heightCm) / 100;
  const w = Number(weightKg);
  if (!Number.isFinite(h) || !Number.isFinite(w) || h <= 0.5 || w <= 15) return null;
  const bmi = Math.round((w / (h * h)) * 10) / 10;
  if (bmi < 18.5) {
    return {
      bmi,
      category: 'underweight',
      goal: 'muscle_gain',
      recommendedFocus: { fa: 'تمرین مقاومتی و افزایش عضله', en: 'Resistance training & muscle gain' },
    };
  }
  if (bmi < 25) {
    return {
      bmi,
      category: 'normal',
      goal: 'general_fitness',
      recommendedFocus: { fa: 'تعادل قدرت، استقامت و تحرک', en: 'Balanced strength, cardio & mobility' },
    };
  }
  if (bmi < 30) {
    return {
      bmi,
      category: 'overweight',
      goal: 'fat_loss',
      recommendedFocus: { fa: 'تمرین ترکیبی و چربی‌سوزی', en: 'Hybrid strength & conditioning' },
    };
  }
  return {
    bmi,
    category: 'obese',
    goal: 'low_impact_conditioning',
    recommendedFocus: { fa: 'هوازی کم‌فشار و تقویت مفاصل', en: 'Low-impact cardio & joint strength' },
  };
}
