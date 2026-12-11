// ============================================================================
// User Profile, Goals & Daily Check-in Routes for جسم و اندیشه
// ============================================================================

import { Hono } from 'hono';
import { TEXT_LIMITS, clampText } from '../lib/limits';
import { Env, User, UserProfile } from '../types';
import { Database } from '../db/queries';
import { requireAuth } from '../auth/session';
import { gymReminderSwitch, idConfigured } from '../auth/chth';
import { notifyOptInCardHtml, notifyRows } from '../chth-kit/auth.js';
import { publicUser } from '../lib/identity';
import { resolveLocale } from '../i18n';

const profileRouter = new Hono<{ Bindings: Env; Variables: { user: User } }>();

// All profile endpoints require authentication
profileRouter.use('*', requireAuth);

// GET /api/profile -> Get user profile, goals, and today's check-in status
profileRouter.get('/', async (c) => {
  const user = c.get('user');
  const db = new Database(c.env.DB);

  const profile = await db.getUserProfile(user.id);
  const dailyLogs = await db.getDailyLogs(user.id, 30);
  const todayStr = new Date().toISOString().split('T')[0];
  const todayLog = dailyLogs.find(l => l.log_date === todayStr) || null;

  return c.json({
    user: publicUser(user),
    profile,
    dailyLogs,
    todayLog,
    hasLoggedToday: !!todayLog
  });
});

// PUT /api/profile -> Update user profile and fitness goals
profileRouter.put('/', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<Partial<UserProfile>>();
  const db = new Database(c.env.DB);

  const updatedProfile = await db.upsertUserProfile(user.id, body);

  return c.json({
    success: true,
    message: 'اطلاعات و اهداف با موفقیت ذخیره شدند',
    profile: updatedProfile
  });
});

// POST /api/profile/daily-log -> Log daily weight, water intake, notes
profileRouter.post('/daily-log', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<{
    weight_kg?: number;
    water_liters?: number;
    notes?: string;
    log_date?: string;
  }>();

  const db = new Database(c.env.DB);
  const log = await db.logDailyMetric(
    user.id,
    body.weight_kg,
    body.water_liters,
    clampText(body.notes, TEXT_LIMITS.notes),
    body.log_date
  );

  return c.json({
    success: true,
    message: 'ثبت روزانه شما با موفقیت ذخیره شد!',
    log
  });
});

// GET /api/profile/daily-logs -> Get history of daily logs
profileRouter.get('/daily-logs', async (c) => {
  const user = c.get('user');
  const limit = Number(c.req.query('limit')) || 30;
  const db = new Database(c.env.DB);
  const logs = await db.getDailyLogs(user.id, limit);

  return c.json({ logs });
});

// GET /api/profile/weekly-plan -> Saved routines scheduled per weekday (0 = Saturday)
profileRouter.get('/weekly-plan', async (c) => {
  const user = c.get('user');
  const db = new Database(c.env.DB);
  const plan = await db.getWeeklyPlan(user.id);

  return c.json({ plan });
});

// PUT /api/profile/weekly-plan -> Replace the weekly plan
profileRouter.put('/weekly-plan', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<{ plan?: Record<string, unknown> }>().catch(() => ({} as { plan?: Record<string, unknown> }));
  const input = body.plan && typeof body.plan === 'object' ? body.plan : {};

  const plan: Record<string, string[]> = {};
  for (let day = 0; day < 7; day++) {
    const ids = input[String(day)];
    if (!Array.isArray(ids)) continue;
    const clean = [...new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64))].slice(0, 6);
    if (clean.length > 0) plan[String(day)] = clean;
  }

  const db = new Database(c.env.DB);
  await db.saveWeeklyPlan(user.id, plan);

  return c.json({ success: true, plan });
});

const REMINDER_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The "Telegram reminder" card in the visitor's language, from CHTH ID's own switch. */
async function reminderCard(c: any, user: User) {
  const { locale } = resolveLocale(c.req.raw);
  const db = new Database(c.env.DB);
  const profile = await db.getUserProfile(user.id);
  const state = await gymReminderSwitch(c.env, user.chth_user_id!);
  const [row] = notifyRows('gym', locale, 'CHTH Gym');
  const time = profile.daily_reminder_time || '20:00';
  const card = notifyOptInCardHtml(locale, {
    org: 'CHTH Gym',
    caller: { host: 'chth.space', name: 'CHTH Gym', org: 'CHTH Gym', product: 'gym', kind: 'first-party', verified: true },
    linked: state.telegramLinked,
    rows: [{ ...row, checked: state.enabled }],
    linkHref: 'https://id.chth.wtf/link',
  });
  return { html: card, linked: state.telegramLinked, enabled: state.enabled, time };
}

// GET /api/profile/notifications -> Telegram reminder switch (kept at CHTH ID) and its card
profileRouter.get('/notifications', async (c) => {
  const user = c.get('user');
  if (!user.chth_user_id || !idConfigured(c.env)) return c.json({ available: false });
  try {
    return c.json({ available: true, ...(await reminderCard(c, user)) });
  } catch (err) {
    console.error('CHTH ID prefs read failed:', (err as Error)?.message);
    return c.json({ available: false });
  }
});

// PUT /api/profile/notifications { enabled?, time? } -> Opt in or out of Telegram reminders
profileRouter.put('/notifications', async (c) => {
  const user = c.get('user');
  if (!user.chth_user_id || !idConfigured(c.env)) return c.json({ error: 'unavailable' }, 503);
  const body = await c.req.json<{ enabled?: unknown; time?: unknown }>().catch(() => ({} as { enabled?: unknown; time?: unknown }));
  const db = new Database(c.env.DB);
  try {
    if (typeof body.time === 'string') {
      if (!REMINDER_TIME.test(body.time)) return c.json({ error: 'invalid_time' }, 400);
      await db.upsertUserProfile(user.id, { daily_reminder_time: body.time });
    }
    if (typeof body.enabled === 'boolean') {
      await gymReminderSwitch(c.env, user.chth_user_id, body.enabled);
      if (body.enabled) await db.upsertUserProfile(user.id, { daily_reminder_enabled: 1 });
    }
    return c.json({ success: true, ...(await reminderCard(c, user)) });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 409) return c.json({ error: 'telegram_not_linked' }, 409);
    console.error('CHTH ID prefs write failed:', (err as Error)?.message);
    return c.json({ error: 'unavailable' }, 502);
  }
});

export { profileRouter };
