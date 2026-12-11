// The daily workout reminder, sent through CHTH ID (@chththcbot). A cron trigger runs every 15
// minutes; each run looks at the people whose reminder time falls in that quarter hour (Tehran
// time, which has no daylight saving) and who have not finished a workout today. Consent is CHTH
// ID's: it sends only to people who linked Telegram and turned the gym reminder on, so
// everyone else is skipped there without being messaged.

import { idConfigured, sendWorkoutReminder } from './auth/chth';
import type { Env } from './types';

const TEHRAN_OFFSET_MS = (3 * 60 + 30) * 60_000;
const SLOT_MINUTES = 15;
/** Calls to CHTH ID per run, so a run stays inside the Worker's subrequest limit. */
const MAX_PER_RUN = 40;

export interface ReminderSlot { date: string; time: string; dayStartUtc: string }

/** The quarter hour `now` falls in, in Tehran, and when that Tehran day began in UTC. */
export function reminderSlot(now: number): ReminderSlot {
  const local = new Date(now + TEHRAN_OFFSET_MS);
  const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  const slot = minutes - (minutes % SLOT_MINUTES);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = local.toISOString().slice(0, 10);
  const dayStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - TEHRAN_OFFSET_MS;
  return { date, time: `${pad(Math.floor(slot / 60))}:${pad(slot % 60)}`, dayStartUtc: new Date(dayStart).toISOString() };
}

export async function sendDueReminders(env: Env, now = Date.now()): Promise<{ due: number; sent: number }> {
  if (!idConfigured(env)) return { due: 0, sent: 0 };
  const slot = reminderSlot(now);
  const end = `${slot.time.slice(0, 2)}:${String(Number(slot.time.slice(3)) + SLOT_MINUTES - 1).padStart(2, '0')}`;
  const rows = await env.DB.prepare(`
    SELECT u.chth_user_id AS account_id
    FROM user_profiles p
    JOIN users u ON u.id = p.user_id
    WHERE u.chth_user_id IS NOT NULL
      AND p.daily_reminder_enabled = 1
      AND p.daily_reminder_time >= ?1 AND p.daily_reminder_time <= ?2
      AND NOT EXISTS (
        SELECT 1 FROM workout_sessions w
        WHERE w.user_id = u.id AND w.status = 'completed' AND replace(w.end_time, ' ', 'T') >= ?3
      )
    LIMIT ?4
  `).bind(slot.time, end, slot.dayStartUtc.slice(0, 19), MAX_PER_RUN).all<{ account_id: string }>();

  let sent = 0;
  for (const row of rows.results ?? []) {
    try {
      const result = await sendWorkoutReminder(env, row.account_id, `reminder:${slot.date}`);
      if (result.ok) sent++;
    } catch (err) {
      console.error('Workout reminder failed:', (err as Error)?.message);
    }
  }
  return { due: rows.results?.length ?? 0, sent };
}
