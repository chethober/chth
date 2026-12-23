import type React from 'react';
import { formatDigits } from '../jalali.ts';

export type GymLocale = 'fa' | 'en';

export interface GymNavItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: boolean;
  href?: string;
}

export interface GymPublicLink {
  label: string;
  href: string;
  active?: boolean;
}

export interface GymToastItem {
  id: string;
  message: string;
  tone?: 'info' | 'success' | 'error';
}

export interface GymProgramExercise {
  id: string;
  name: string;
  targetSets: number;
  targetReps: number;
  restSeconds: number;
  notes?: string;
  gifUrl?: string;
}

export interface GymProgramSummary {
  id: string;
  title: string;
  description: string;
  levelLabel: string;
  durationMinutes: number;
  exerciseCount: number;
  goal?: string;
  href?: string;
  exercises?: GymProgramExercise[];
}

export interface GymWeeklyRoutine {
  id: string;
  title: string;
  meta?: string;
}

export interface GymWeeklySlot {
  id: string;
  dayIndex: number; // 0 = Saturday .. 6 = Friday
  routineId: string;
  title: string;
  timeLabel?: string;
  status?: 'scheduled' | 'done' | 'missed';
}

export interface GymProgressionSet {
  reps: number;
  weight_kg: number;
}

export interface GymProgressionSuggestion {
  weight_kg: number;
  reps: number;
  reason: 'increase' | 'repeat' | 'reps';
}

export type GymSyncState = 'online' | 'offline' | 'syncing' | 'error';

export interface GymShareMetrics {
  title: string;
  dateLabel: string;
  durationMinutes?: number;
  totalSets: number;
  totalVolumeKg: number;
  exercises: { name: string; sets: number }[];
  muscles: Record<string, number>;
}

/**
 * Double-progression helper ported from apps/gym/src/frontend/progressionUi.ts.
 * Hit target reps across every top working set -> add weight (2.5 kg at >= 20 kg, else 1 kg).
 * Bodyweight movements aim for +1 rep (capped at 100).
 */
export function suggestNextSet(
  lastSets: GymProgressionSet[],
  targetReps = 10,
): GymProgressionSuggestion | null {
  const working = (lastSets || []).filter((s) => Number(s.reps) > 0);
  if (working.length === 0) return null;

  const target = Number(targetReps) || 10;
  const topWeight = Math.max(...working.map((s) => Number(s.weight_kg) || 0));
  const topSets = working.filter((s) => (Number(s.weight_kg) || 0) === topWeight);
  const minReps = Math.min(...topSets.map((s) => Number(s.reps)));

  if (topWeight <= 0) {
    const bestReps = Math.max(...working.map((s) => Number(s.reps)));
    return { weight_kg: 0, reps: Math.min(100, bestReps + 1), reason: 'reps' };
  }
  if (minReps >= target) {
    const step = topWeight >= 20 ? 2.5 : 1;
    return {
      weight_kg: Math.round((topWeight + step) * 10) / 10,
      reps: target,
      reason: 'increase',
    };
  }
  return {
    weight_kg: topWeight,
    reps: Math.min(target, minReps + 1),
    reason: 'repeat',
  };
}

export function formatProgressionSuggestion(
  s: GymProgressionSuggestion,
  locale: GymLocale = 'fa',
): string {
  const arrow = s.reason === 'increase' ? ' ↑' : '';
  const weight = formatDigits(String(s.weight_kg), locale);
  const reps = formatDigits(String(s.reps), locale);
  if (locale === 'fa') {
    return s.weight_kg > 0
      ? `پیشنهاد امروز: ${weight} کیلو × ${reps}${arrow}`
      : `پیشنهاد امروز: ${reps} تکرار`;
  }
  return s.weight_kg > 0
    ? `Today's target: ${weight} kg × ${reps}${arrow}`
    : `Today's target: ${reps} reps`;
}

export const MUSCLE_LABELS: Record<string, { fa: string; en: string }> = {
  chest: { fa: 'سینه', en: 'Chest' },
  abs: { fa: 'شکم', en: 'Abs' },
  obliques: { fa: 'پهلو', en: 'Obliques' },
  biceps: { fa: 'جلوبازو', en: 'Biceps' },
  triceps: { fa: 'پشت‌بازو', en: 'Triceps' },
  deltoids: { fa: 'سرشانه', en: 'Shoulders' },
  forearm: { fa: 'ساعد', en: 'Forearms' },
  trapezius: { fa: 'کول', en: 'Traps' },
  'upper-back': { fa: 'بالای کمر', en: 'Upper Back' },
  'lower-back': { fa: 'گودی کمر', en: 'Lower Back' },
  gluteal: { fa: 'باسن', en: 'Glutes' },
  quadriceps: { fa: 'چهارسر ران', en: 'Quads' },
  hamstring: { fa: 'پشت ران', en: 'Hamstrings' },
  adductors: { fa: 'داخل ران', en: 'Adductors' },
  calves: { fa: 'ساق پا', en: 'Calves' },
  tibialis: { fa: 'جلو ساق', en: 'Tibialis' },
  serratus: { fa: 'دنده‌ای', en: 'Serratus' },
  'hip-flexors': { fa: 'خم‌کننده لگن', en: 'Hip Flexors' },
};
