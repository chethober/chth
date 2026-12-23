import { hasModulePermission, type ModuleRouter } from '@chth/module-sdk';
import {
  computeAttendanceStreak,
  computeBmiSuggestion,
  computeMemberBadges,
  evaluateCheckinPolicy,
  extendIsoDate,
  isExpiringWithinDays,
  normalizePhone,
  signMediaToken,
  verifyMediaToken,
} from './logic.ts';

async function sendTelegramAlert(
  token: string | undefined,
  chatId: string | undefined,
  text: string,
): Promise<void> {
  const t = String(token || '').trim();
  const ch = String(chatId || '').trim();
  if (!t || !ch) return;
  try {
    await fetch(`https://api.telegram.org/bot${t}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: ch, text }),
    });
  } catch {
    // Non-blocking best-effort alert
  }
}

export interface DbPreparedStatement {
  bind(...values: unknown[]): DbPreparedStatement;
  first<T = Record<string, any>>(colName?: string): Promise<T | null>;
  all<T = Record<string, any>>(): Promise<{ results?: T[]; success?: boolean }>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

export interface DbHandle {
  prepare(query: string): DbPreparedStatement;
  batch(statements: readonly DbPreparedStatement[]): Promise<unknown[]>;
}

export interface R2LikeBucket {
  put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
}

export interface GymRouteContext {
  env: {
    DB: DbHandle;
    MEDIA_R2?: R2LikeBucket;
    GYM_CDN_BASE_URL?: string;
    SESSION_SECRET?: string;
    TELEGRAM_BOT_TOKEN?: string;
    TELEGRAM_CHAT_ID?: string;
    [k: string]: unknown;
  };
  req: {
    url: string;
    raw: Request;
    query(name?: string): any;
    param(name?: string): any;
    json<T = any>(): Promise<T>;
    text(): Promise<string>;
  };
  get(key: string): any;
  json(data: unknown, status?: number, headers?: Record<string, string>): Response;
  body(data: ArrayBuffer | Uint8Array | string, status?: number, headers?: Record<string, string>): Response;
}

type Handler = (c: GymRouteContext, next?: () => Promise<void>) => Response | Promise<Response | void>;

function requirePermission(allowedSurfaces: readonly ('public' | 'desk' | 'admin')[], permission: string): Handler {
  return async (c, next) => {
    if (c.get('authed') !== true) {
      return c.json({ success: false, message: 'Please sign in.' }, 401);
    }
    const surface = c.get('surface') as 'public' | 'desk' | 'admin';
    if (!allowedSurfaces.includes(surface)) {
      return c.json({ success: false, message: `Requires one of: ${allowedSurfaces.join(', ')}` }, 403);
    }
    const perms = c.get('permissions') as string[] | undefined;
    if (!hasModulePermission(perms, permission)) {
      return c.json({ success: false, message: `Missing permission: ${permission}` }, 403);
    }
    if (next) await next();
  };
}

interface GymSettingsRow {
  id: string;
  max_capacity: number;
  anti_passback_minutes: number;
  nutrition_lite_enabled: number;
  leaderboard_enabled: number;
  updated_at: string;
}

async function getGymSettings(db: DbHandle): Promise<GymSettingsRow> {
  const row = await db.prepare("SELECT * FROM gym_settings WHERE id = 'default'").first<GymSettingsRow>();
  if (row) return row;
  const now = new Date().toISOString();
  await db
    .prepare(
      "INSERT OR IGNORE INTO gym_settings (id, max_capacity, anti_passback_minutes, nutrition_lite_enabled, leaderboard_enabled, updated_at) VALUES ('default', 60, 30, 0, 0, ?)",
    )
    .bind(now)
    .run();
  return {
    id: 'default',
    max_capacity: 60,
    anti_passback_minutes: 30,
    nutrition_lite_enabled: 0,
    leaderboard_enabled: 0,
    updated_at: now,
  };
}

function signingSecret(c: GymRouteContext): string {
  return String(c.env.SESSION_SECRET || 'chth-gym-media-dev-secret');
}

function cdnBase(c: GymRouteContext): string {
  return String(c.env.GYM_CDN_BASE_URL || 'https://cdn.chth.me/gym-gifs').replace(/\/$/, '');
}

async function resolveCustomerId(
  db: DbHandle,
  body: { customer_id?: string; phone?: string; qr?: string; pin?: string; identifier?: string },
): Promise<string | null> {
  if (body.customer_id) return String(body.customer_id).trim();
  const ident = String(body.identifier || body.qr || body.pin || body.phone || '').trim();
  if (!ident) return null;

  // Match direct customer ID
  const byId = await db.prepare('SELECT id FROM customers WHERE id = ?').bind(ident).first<{ id: string }>();
  if (byId) return byId.id;

  // Match QR/PIN stored on active membership
  const byCode = await db
    .prepare('SELECT customer_id FROM gym_memberships WHERE checkin_code = ? ORDER BY created_at DESC LIMIT 1')
    .bind(ident)
    .first<{ customer_id: string }>();
  if (byCode) return byCode.customer_id;

  // Match phone number (ASCII normalized, including +98 / 09 variants)
  const phone = normalizePhone(ident);
  if (phone) {
    const byPhone = await db
      .prepare("SELECT id FROM customers WHERE REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '(', '') = ? LIMIT 1")
      .bind(phone)
      .first<{ id: string }>();
    if (byPhone) return byPhone.id;
    const digitsOnly = phone.replace(/\D/g, '');
    if (digitsOnly.length >= 10) {
      const tail = digitsOnly.slice(-10);
      const all = (await db.prepare('SELECT id, phone FROM customers').all<{ id: string; phone: string }>()).results ?? [];
      const hit = all.find((row) => normalizePhone(row.phone || '').replace(/\D/g, '').endsWith(tail));
      if (hit) return hit.id;
    }
  }

  return null;
}

async function getMemberStreak(db: DbHandle, customerId: string): Promise<number> {
  const rows = (
    await db
      .prepare('SELECT checked_in_at FROM gym_attendance_events WHERE customer_id = ? ORDER BY checked_in_at DESC LIMIT 120')
      .bind(customerId)
      .all<{ checked_in_at: string }>()
  ).results ?? [];
  return computeAttendanceStreak(rows.map((r) => r.checked_in_at));
}

async function getCurrentCapacityCount(db: DbHandle): Promise<number> {
  const cutoffIso = new Date(Date.now() - 4 * 3600_000).toISOString();
  const row = await db
    .prepare('SELECT COUNT(DISTINCT customer_id) AS n FROM gym_attendance_events WHERE checked_out_at IS NULL AND checked_in_at >= ?')
    .bind(cutoffIso)
    .first<{ n: number }>();
  return Number(row?.n || 0);
}

async function resolveStaffId(db: DbHandle, actorId: unknown): Promise<string | null> {
  const id = String(actorId || '').trim();
  if (!id) return null;
  const row = await db.prepare('SELECT id FROM staff WHERE id = ? LIMIT 1').bind(id).first<{ id: string }>();
  return row?.id ?? null;
}

/**
 * Registers all Gym vertical routes under `/api/modules/gym`.
 * Preserves legacy `/exercises`, `/programs`, `/sessions`, `/checkins` endpoints
 * and adds B1-B7 business endpoints.
 */
export function registerGymRoutes(router: ModuleRouter): void {
  const r = router as unknown as {
    get(path: string, ...handlers: Handler[]): void;
    post(path: string, ...handlers: Handler[]): void;
    put(path: string, ...handlers: Handler[]): void;
    delete(path: string, ...handlers: Handler[]): void;
  };

  // --- Exercises (legacy + CRUD) ---
  r.get('/exercises', async (c) => {
    const muscle = c.req.query('muscle');
    const stmt = muscle
      ? c.env.DB.prepare('SELECT * FROM gym_exercises WHERE muscle_group = ? ORDER BY name').bind(muscle)
      : c.env.DB.prepare('SELECT * FROM gym_exercises ORDER BY name LIMIT 300');
    const rows = (await stmt.all<Record<string, any>>()).results ?? [];
    const base = cdnBase(c);
    return c.json({
      data: rows.map((row) => ({
        ...row,
        gif_url: row.gif_path ? `${base}/${String(row.gif_path).replace(/^\/+/, '')}` : null,
      })),
    });
  });

  r.post('/exercises', requirePermission(['admin'], 'gym.exercises.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Exercise name required.' }, 400);
    const id = String(body.id || `ex_${crypto.randomUUID()}`);
    await c.env.DB.prepare(
      'INSERT INTO gym_exercises (id, name, muscle_group, equipment, gif_path, instructions, translations) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        name,
        String(body.muscle_group || 'full_body'),
        String(body.equipment || 'bodyweight'),
        String(body.gif_path || ''),
        String(body.instructions || ''),
        JSON.stringify(body.translations ?? {}),
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.put('/exercises/:id', requirePermission(['admin'], 'gym.exercises.write'), async (c) => {
    const id = String(c.req.param('id'));
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Exercise name required.' }, 400);
    await c.env.DB.prepare(
      'UPDATE gym_exercises SET name = ?, muscle_group = ?, equipment = ?, gif_path = ?, instructions = ? WHERE id = ?',
    )
      .bind(
        name,
        String(body.muscle_group || 'full_body'),
        String(body.equipment || 'bodyweight'),
        String(body.gif_path || ''),
        String(body.instructions || ''),
        id,
      )
      .run();
    return c.json({ success: true, id });
  });

  r.delete('/exercises/:id', requirePermission(['admin'], 'gym.exercises.write'), async (c) => {
    const id = String(c.req.param('id'));
    await c.env.DB.prepare('DELETE FROM gym_exercises WHERE id = ?').bind(id).run();
    return c.json({ success: true, id });
  });

  // --- Programs ---
  r.get('/programs', async (c) => {
    const programs = (await c.env.DB.prepare('SELECT * FROM gym_programs ORDER BY created_at DESC').all()).results ?? [];
    const exercises = (await c.env.DB.prepare('SELECT * FROM gym_program_exercises ORDER BY day_index, order_index').all()).results ?? [];
    return c.json({ programs, exercises });
  });

  r.post('/programs', requirePermission(['desk', 'admin'], 'gym.programs.write'), async (c) => {
    const body = (await c.req.json()) as {
      title?: string;
      goal?: string;
      difficulty?: string;
      weeks?: number;
      is_public?: number | boolean;
      exercises?: { exercise_id: string; day_index?: number; target_sets?: number; target_reps?: number; rest_seconds?: number }[];
    };
    const title = String(body.title || '').trim();
    if (!title) return c.json({ success: false, message: 'Program title required.' }, 400);
    const programId = `prg_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const staffId = await resolveStaffId(c.env.DB, c.get('actorId'));
    const stmts: DbPreparedStatement[] = [
      c.env.DB.prepare(
        'INSERT INTO gym_programs (id, title, goal, difficulty, weeks, created_by_staff_id, is_public, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(
        programId,
        title,
        String(body.goal || 'general_fitness'),
        ['beginner', 'intermediate', 'advanced'].includes(String(body.difficulty)) ? body.difficulty : 'intermediate',
        Math.max(1, Number(body.weeks || 4)),
        staffId,
        body.is_public === false || body.is_public === 0 ? 0 : 1,
        now,
      ),
    ];
    for (const [idx, ex] of (body.exercises ?? []).entries()) {
      stmts.push(
        c.env.DB.prepare(
          'INSERT INTO gym_program_exercises (id, program_id, exercise_id, day_index, order_index, target_sets, target_reps, rest_seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(
          `pex_${crypto.randomUUID()}`,
          programId,
          ex.exercise_id,
          Number(ex.day_index || 0),
          idx,
          Math.max(1, Number(ex.target_sets || 3)),
          Math.max(1, Number(ex.target_reps || 10)),
          Math.max(0, Number(ex.rest_seconds || 60)),
        ),
      );
    }
    await c.env.DB.batch(stmts);
    return c.json({ success: true, id: programId }, 201);
  });

  // --- Workout Sessions ---
  r.post('/sessions', requirePermission(['desk', 'admin'], 'gym.programs.write'), async (c) => {
    const body = (await c.req.json()) as {
      customer_id?: string;
      program_id?: string | null;
      title?: string;
      sets?: { exercise_id: string; set_number?: number; reps: number; weight_kg: number; rpe?: number }[];
    };
    if (!body.customer_id || !body.title) {
      return c.json({ success: false, message: 'customer_id and title required.' }, 400);
    }
    const sessionId = `ws_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    let totalVolume = 0;
    const setStmts: DbPreparedStatement[] = [];

    for (const [idx, s] of (body.sets ?? []).entries()) {
      const reps = Math.max(0, Number(s.reps || 0));
      const weight = Math.max(0, Number(s.weight_kg || 0));
      totalVolume += reps * weight;
      const prevMax = await c.env.DB.prepare(
        'SELECT COALESCE(MAX(weight_kg), 0) AS max_w FROM gym_workout_sets ws JOIN gym_workout_sessions s ON s.id = ws.session_id WHERE s.customer_id = ? AND ws.exercise_id = ?',
      )
        .bind(body.customer_id, s.exercise_id)
        .first<{ max_w: number }>();
      const isPr = weight > 0 && weight > Number(prevMax?.max_w || 0) ? 1 : 0;

      setStmts.push(
        c.env.DB.prepare(
          'INSERT INTO gym_workout_sets (id, session_id, exercise_id, set_number, reps, weight_kg, rpe, is_pr, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(
          `set_${crypto.randomUUID()}`,
          sessionId,
          s.exercise_id,
          s.set_number ?? idx + 1,
          reps,
          weight,
          s.rpe ?? null,
          isPr,
          now,
        ),
      );
    }

    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO gym_workout_sessions (id, customer_id, program_id, title, started_at, ended_at, total_volume_kg, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'completed')",
      ).bind(sessionId, body.customer_id, body.program_id ?? null, body.title, now, now, Number(totalVolume.toFixed(2))),
      ...setStmts,
    ]);
    return c.json({ success: true, id: sessionId, total_volume_kg: totalVolume }, 201);
  });

  r.get('/sessions', requirePermission(['desk', 'admin'], 'gym.programs.read'), async (c) => {
    const customerId = c.req.query('customer_id');
    const stmt = customerId
      ? c.env.DB.prepare('SELECT * FROM gym_workout_sessions WHERE customer_id = ? ORDER BY started_at DESC LIMIT 50').bind(customerId)
      : c.env.DB.prepare('SELECT * FROM gym_workout_sessions ORDER BY started_at DESC LIMIT 100');
    const { results } = await stmt.all();
    return c.json({ data: results ?? [] });
  });

  // --- Legacy check-in alias ---
  r.post('/checkins', requirePermission(['desk', 'admin'], 'gym.checkins.write'), async (c) => {
    const body = (await c.req.json()) as { customer_id?: string; notes?: string };
    if (!body.customer_id) return c.json({ success: false, message: 'customer_id required.' }, 400);
    const id = `chk_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare('INSERT INTO gym_member_checkins (id, customer_id, checked_at, notes) VALUES (?, ?, ?, ?)')
      .bind(id, body.customer_id, now, String(body.notes || ''))
      .run();
    return c.json({ success: true, id }, 201);
  });

  // --- B1: Membership plans & memberships (non-monetary / external payment ref only) ---
  r.get('/plans', async (c) => {
    const includeInactive = c.req.query('all') === '1' && c.get('authed') === true;
    const stmt = includeInactive
      ? c.env.DB.prepare('SELECT * FROM gym_membership_plans ORDER BY sort_order ASC, created_at DESC')
      : c.env.DB.prepare('SELECT * FROM gym_membership_plans WHERE is_active = 1 ORDER BY sort_order ASC, created_at DESC');
    const { results } = await stmt.all();
    return c.json({ data: results ?? [], currency: 'IRT' });
  });

  r.post('/plans', requirePermission(['admin'], 'gym.memberships.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Plan name required.' }, 400);
    const id = `gplan_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const sessionLimitRaw = body.session_limit;
    const sessionLimit =
      sessionLimitRaw === null || sessionLimitRaw === undefined || sessionLimitRaw === ''
        ? null
        : Math.max(1, Number(sessionLimitRaw));
    await c.env.DB.prepare(
      'INSERT INTO gym_membership_plans (id, name, description, price_toman, duration_days, session_limit, is_active, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        name,
        String(body.description || ''),
        Math.max(0, Math.round(Number(body.price_toman || 0))),
        Math.max(1, Math.round(Number(body.duration_days || 30))),
        sessionLimit,
        body.is_active === false || body.is_active === 0 ? 0 : 1,
        Number(body.sort_order || 0),
        now,
        now,
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.put('/plans/:id', requirePermission(['admin'], 'gym.memberships.write'), async (c) => {
    const id = String(c.req.param('id'));
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Plan name required.' }, 400);
    const sessionLimitRaw = body.session_limit;
    const sessionLimit =
      sessionLimitRaw === null || sessionLimitRaw === undefined || sessionLimitRaw === ''
        ? null
        : Math.max(1, Number(sessionLimitRaw));
    await c.env.DB.prepare(
      'UPDATE gym_membership_plans SET name = ?, description = ?, price_toman = ?, duration_days = ?, session_limit = ?, is_active = ?, updated_at = ? WHERE id = ?',
    )
      .bind(
        name,
        String(body.description || ''),
        Math.max(0, Math.round(Number(body.price_toman || 0))),
        Math.max(1, Math.round(Number(body.duration_days || 30))),
        sessionLimit,
        body.is_active === false || body.is_active === 0 ? 0 : 1,
        new Date().toISOString(),
        id,
      )
      .run();
    return c.json({ success: true, id });
  });

  r.get('/memberships', requirePermission(['desk', 'admin'], 'gym.memberships.read'), async (c) => {
    const statusFilter = c.req.query('status');
    const q = `
      SELECT m.*, p.name AS plan_name, p.price_toman, p.duration_days,
             c.name AS customer_name, c.phone AS customer_phone
      FROM gym_memberships m
      LEFT JOIN gym_membership_plans p ON p.id = m.plan_id
      LEFT JOIN customers c ON c.id = m.customer_id
      ${statusFilter ? 'WHERE m.status = ?' : ''}
      ORDER BY m.created_at DESC LIMIT 200
    `;
    const stmt = statusFilter ? c.env.DB.prepare(q).bind(statusFilter) : c.env.DB.prepare(q);
    const { results } = await stmt.all();
    return c.json({ data: results ?? [], currency: 'IRT' });
  });

  r.post('/memberships', requirePermission(['desk', 'admin'], 'gym.memberships.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const customerId = String(body.customer_id || '').trim();
    const planId = String(body.plan_id || '').trim();
    if (!customerId || !planId) {
      return c.json({ success: false, message: 'customer_id and plan_id required.' }, 400);
    }
    const plan = await c.env.DB.prepare('SELECT * FROM gym_membership_plans WHERE id = ?').bind(planId).first<any>();
    if (!plan) return c.json({ success: false, message: 'Plan not found.' }, 404);
    const now = new Date().toISOString();
    const startAt = String(body.starts_at || now.slice(0, 10));
    const expiresAt = String(body.expires_at || extendIsoDate(startAt, Number(plan.duration_days || 30)));
    const remaining = plan.session_limit === null || plan.session_limit === undefined ? null : Number(plan.session_limit);
    const checkinCode = String(body.checkin_code || `GYM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`);
    const id = `gm_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      'INSERT INTO gym_memberships (id, customer_id, plan_id, status, starts_at, expires_at, remaining_sessions, checkin_code, external_payment_ref, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        customerId,
        planId,
        'active',
        startAt,
        expiresAt,
        remaining,
        checkinCode,
        String(body.external_payment_ref || ''),
        String(body.notes || ''),
        now,
        now,
      )
      .run();
    return c.json({ success: true, id, checkin_code: checkinCode, expires_at: expiresAt }, 201);
  });

  r.post('/memberships/:id/freeze', requirePermission(['desk', 'admin'], 'gym.memberships.write'), async (c) => {
    const id = String(c.req.param('id'));
    const body = (await c.req.json().catch(() => ({}))) as { reason?: string };
    const now = new Date().toISOString();
    await c.env.DB.prepare("UPDATE gym_memberships SET status = 'frozen', frozen_at = ?, notes = CASE WHEN ? != '' THEN ? ELSE notes END, updated_at = ? WHERE id = ?")
      .bind(now, String(body.reason || ''), String(body.reason || ''), now, id)
      .run();
    return c.json({ success: true, id, status: 'frozen' });
  });

  r.post('/memberships/:id/unfreeze', requirePermission(['desk', 'admin'], 'gym.memberships.write'), async (c) => {
    const id = String(c.req.param('id'));
    const row = await c.env.DB.prepare('SELECT * FROM gym_memberships WHERE id = ?').bind(id).first<any>();
    if (!row) return c.json({ success: false, message: 'Membership not found.' }, 404);
    const now = new Date().toISOString();
    let newExpires = String(row.expires_at || now.slice(0, 10));
    if (row.frozen_at) {
      const frozenDays = Math.max(0, Math.floor((Date.parse(now) - Date.parse(String(row.frozen_at))) / 86_400_000));
      if (frozenDays > 0) newExpires = extendIsoDate(newExpires, frozenDays);
    }
    await c.env.DB.prepare("UPDATE gym_memberships SET status = 'active', frozen_at = NULL, expires_at = ?, updated_at = ? WHERE id = ?")
      .bind(newExpires, now, id)
      .run();
    return c.json({ success: true, id, status: 'active', expires_at: newExpires });
  });

  r.post('/memberships/:id/extend', requirePermission(['desk', 'admin'], 'gym.memberships.write'), async (c) => {
    const id = String(c.req.param('id'));
    const body = (await c.req.json().catch(() => ({}))) as { days?: number; add_sessions?: number };
    const row = await c.env.DB.prepare('SELECT * FROM gym_memberships WHERE id = ?').bind(id).first<any>();
    if (!row) return c.json({ success: false, message: 'Membership not found.' }, 404);
    const days = Math.max(1, Math.round(Number(body.days || 30)));
    const newExpires = extendIsoDate(String(row.expires_at || new Date().toISOString().slice(0, 10)), days);
    const addSessions = Number(body.add_sessions || 0);
    const newRemaining =
      row.remaining_sessions === null || row.remaining_sessions === undefined
        ? null
        : Number(row.remaining_sessions) + Math.max(0, Math.round(addSessions));
    const now = new Date().toISOString();
    await c.env.DB.prepare("UPDATE gym_memberships SET status = 'active', expires_at = ?, remaining_sessions = ?, updated_at = ? WHERE id = ?")
      .bind(newExpires, newRemaining, now, id)
      .run();
    return c.json({ success: true, id, expires_at: newExpires, remaining_sessions: newRemaining });
  });

  r.post('/memberships/remind-expiring', requirePermission(['admin'], 'gym.memberships.write'), async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { days?: number };
    const days = Math.max(1, Math.min(30, Number(body.days || 7)));
    const rows = (
      await c.env.DB.prepare(
        "SELECT m.id, m.expires_at, c.name AS customer_name, c.phone AS customer_phone FROM gym_memberships m LEFT JOIN customers c ON c.id = m.customer_id WHERE m.status = 'active'",
      ).all<any>()
    ).results ?? [];
    const expiring = rows.filter((row) => isExpiringWithinDays(row.expires_at, days));
    if (expiring.length > 0) {
      const names = expiring.slice(0, 10).map((r) => `${r.customer_name || r.id} (${r.expires_at})`).join('\n');
      await sendTelegramAlert(
        c.env.TELEGRAM_BOT_TOKEN,
        c.env.TELEGRAM_CHAT_ID,
        `یادآوری انقضای عضویت (${expiring.length} نفر در ${days} روز آینده):\n${names}`,
      );
    }
    return c.json({ success: true, count: expiring.length, data: expiring });
  });

  // --- B2: Settings, anti-passback check-in/out, capacity, attendance ---
  r.get('/settings', async (c) => {
    const settings = await getGymSettings(c.env.DB);
    return c.json({ data: settings });
  });

  r.put('/settings', requirePermission(['admin'], 'gym.settings.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const current = await getGymSettings(c.env.DB);
    const maxCapacity = Math.max(1, Math.round(Number(body.max_capacity ?? current.max_capacity)));
    const antiPassback = Math.max(0, Math.round(Number(body.anti_passback_minutes ?? current.anti_passback_minutes)));
    const nutritionLite =
      body.nutrition_lite_enabled !== undefined ? (body.nutrition_lite_enabled ? 1 : 0) : current.nutrition_lite_enabled;
    const leaderboard =
      body.leaderboard_enabled !== undefined ? (body.leaderboard_enabled ? 1 : 0) : current.leaderboard_enabled;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      "INSERT INTO gym_settings (id, max_capacity, anti_passback_minutes, nutrition_lite_enabled, leaderboard_enabled, updated_at) VALUES ('default', ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET max_capacity = excluded.max_capacity, anti_passback_minutes = excluded.anti_passback_minutes, nutrition_lite_enabled = excluded.nutrition_lite_enabled, leaderboard_enabled = excluded.leaderboard_enabled, updated_at = excluded.updated_at",
    )
      .bind(maxCapacity, antiPassback, nutritionLite, leaderboard, now)
      .run();
    return c.json({
      success: true,
      data: {
        id: 'default',
        max_capacity: maxCapacity,
        anti_passback_minutes: antiPassback,
        nutrition_lite_enabled: nutritionLite,
        leaderboard_enabled: leaderboard,
        updated_at: now,
      },
    });
  });

  r.post('/checkin', requirePermission(['desk', 'admin'], 'gym.checkins.write'), async (c) => {
    const body = (await c.req.json()) as {
      customer_id?: string;
      phone?: string;
      qr?: string;
      pin?: string;
      identifier?: string;
      method?: string;
      notes?: string;
    };
    const customerId = await resolveCustomerId(c.env.DB, body);
    if (!customerId) {
      return c.json({ success: false, message: 'Member not found.' }, 404);
    }

    const settings = await getGymSettings(c.env.DB);
    const now = new Date().toISOString();
    const latestMembership = await c.env.DB.prepare(
      'SELECT * FROM gym_memberships WHERE customer_id = ? ORDER BY created_at DESC LIMIT 1',
    )
      .bind(customerId)
      .first<any>();

    const lastActive = await c.env.DB.prepare(
      'SELECT checked_in_at FROM gym_attendance_events WHERE customer_id = ? AND checked_out_at IS NULL ORDER BY checked_in_at DESC LIMIT 1',
    )
      .bind(customerId)
      .first<{ checked_in_at: string }>();

    const policy = evaluateCheckinPolicy({
      membership: latestMembership ?? null,
      activeCheckinAt: lastActive?.checked_in_at ?? null,
      nowIso: now,
      antiPassbackMinutes: Number(settings.anti_passback_minutes || 30),
      allowWalkin: true,
    });

    if (!policy.allowed) {
      return c.json({ success: false, reason: policy.reason, message: policy.reason }, policy.status ?? 409);
    }

    const id = `att_${crypto.randomUUID()}`;
    const method = String(body.method || (body.qr ? 'qr' : body.pin ? 'pin' : body.phone ? 'phone' : 'desk'));
    const stmts: DbPreparedStatement[] = [
      c.env.DB.prepare(
        'INSERT INTO gym_attendance_events (id, customer_id, membership_id, method, checked_in_at, notes) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(id, customerId, latestMembership?.id ?? null, method, now, String(body.notes || '')),
      c.env.DB.prepare(
        'INSERT INTO gym_member_checkins (id, customer_id, checked_at, notes) VALUES (?, ?, ?, ?)',
      ).bind(`chk_${crypto.randomUUID()}`, customerId, now, String(body.notes || method)),
    ];

    let remainingSessions: number | null = latestMembership?.remaining_sessions ?? null;
    if (latestMembership && remainingSessions !== null && remainingSessions !== undefined) {
      remainingSessions = Math.max(0, Number(remainingSessions) - 1);
      stmts.push(
        c.env.DB.prepare('UPDATE gym_memberships SET remaining_sessions = ?, updated_at = ? WHERE id = ?').bind(
          remainingSessions,
          now,
          latestMembership.id,
        ),
      );
    }

    await c.env.DB.batch(stmts);
    const streak = await getMemberStreak(c.env.DB, customerId);
    const activeCount = await getCurrentCapacityCount(c.env.DB);
    return c.json(
      {
        success: true,
        id,
        customer_id: customerId,
        streak,
        remaining_sessions: remainingSessions,
        capacity: { active: activeCount, max: settings.max_capacity },
      },
      201,
    );
  });

  r.post('/checkout', requirePermission(['desk', 'admin'], 'gym.checkins.write'), async (c) => {
    const body = (await c.req.json()) as { customer_id?: string; attendance_id?: string; identifier?: string };
    const now = new Date().toISOString();
    if (body.attendance_id) {
      await c.env.DB.prepare('UPDATE gym_attendance_events SET checked_out_at = ? WHERE id = ? AND checked_out_at IS NULL')
        .bind(now, body.attendance_id)
        .run();
      return c.json({ success: true, checked_out_at: now });
    }
    const customerId = await resolveCustomerId(c.env.DB, body);
    if (!customerId) return c.json({ success: false, message: 'Member not found.' }, 404);
    await c.env.DB.prepare(
      'UPDATE gym_attendance_events SET checked_out_at = ? WHERE id = (SELECT id FROM gym_attendance_events WHERE customer_id = ? AND checked_out_at IS NULL ORDER BY checked_in_at DESC LIMIT 1)',
    )
      .bind(now, customerId)
      .run();
    const activeCount = await getCurrentCapacityCount(c.env.DB);
    const settings = await getGymSettings(c.env.DB);
    return c.json({ success: true, customer_id: customerId, checked_out_at: now, capacity: { active: activeCount, max: settings.max_capacity } });
  });

  r.get('/attendance', requirePermission(['desk', 'admin'], 'gym.checkins.write'), async (c) => {
    const customerId = c.req.query('customer_id');
    const q = `
      SELECT a.*, c.name AS customer_name, c.phone AS customer_phone
      FROM gym_attendance_events a
      LEFT JOIN customers c ON c.id = a.customer_id
      ${customerId ? 'WHERE a.customer_id = ?' : ''}
      ORDER BY a.checked_in_at DESC LIMIT 100
    `;
    const stmt = customerId ? c.env.DB.prepare(q).bind(customerId) : c.env.DB.prepare(q);
    const rows = (await stmt.all<any>()).results ?? [];
    const settings = await getGymSettings(c.env.DB);
    const activeCount = await getCurrentCapacityCount(c.env.DB);
    const streak = customerId ? await getMemberStreak(c.env.DB, String(customerId)) : undefined;
    return c.json({
      data: rows,
      capacity: { active: activeCount, max: settings.max_capacity },
      ...(streak !== undefined ? { streak } : {}),
    });
  });

  // --- B3: Classes (reuses modules/service booking engine tables directly) ---
  r.get('/classes', async (c) => {
    const items = (
      await c.env.DB.prepare(
        "SELECT id, name, description, base_price, base_price AS price, duration_minutes, image_url FROM catalog_items WHERE item_type IN ('service', 'bookable') AND is_active = 1 ORDER BY name LIMIT 100",
      ).all<any>()
    ).results ?? [];
    const schedules = (
      await c.env.DB.prepare(
        'SELECT sc.*, s.name AS coach_name FROM staff_schedules sc LEFT JOIN staff s ON s.id = sc.staff_id WHERE sc.is_off = 0 ORDER BY sc.weekday, sc.start_time',
      ).all<any>()
    ).results ?? [];
    const upcomingBookings = (
      await c.env.DB.prepare(
        "SELECT catalog_item_id, COUNT(*) AS booked_count FROM bookings WHERE status IN ('pending', 'confirmed', 'checked_in') GROUP BY catalog_item_id",
      ).all<{ catalog_item_id: string; booked_count: number }>()
    ).results ?? [];
    const counts = new Map(upcomingBookings.map((b) => [b.catalog_item_id, Number(b.booked_count || 0)]));
    return c.json({
      classes: items.map((item) => ({ ...item, booked_count: counts.get(item.id) ?? 0 })),
      schedules,
      booking_path: '/book',
      currency: 'IRT',
    });
  });

  // --- B4: Coach assignments, shared routines, comments, private R2 progress photos ---
  r.get('/assignments', requirePermission(['desk', 'admin'], 'gym.programs.read'), async (c) => {
    const rows = (
      await c.env.DB.prepare(
        `SELECT a.*, p.title AS program_title, c.name AS customer_name, sr.share_token
         FROM gym_member_assignments a
         LEFT JOIN gym_programs p ON p.id = a.program_id
         LEFT JOIN customers c ON c.id = a.customer_id
         LEFT JOIN gym_shared_routines sr ON sr.assignment_id = a.id
         ORDER BY a.assigned_at DESC LIMIT 100`,
      ).all<any>()
    ).results ?? [];
    return c.json({ data: rows });
  });

  r.post('/assignments', requirePermission(['desk', 'admin'], 'gym.coach.write'), async (c) => {
    const body = (await c.req.json()) as { customer_id?: string; program_id?: string; notes?: string };
    if (!body.customer_id || !body.program_id) {
      return c.json({ success: false, message: 'customer_id and program_id required.' }, 400);
    }
    const id = `asg_${crypto.randomUUID()}`;
    const shareToken = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const now = new Date().toISOString();
    const coachId = await resolveStaffId(c.env.DB, c.get('actorId'));
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO gym_member_assignments (id, customer_id, program_id, coach_id, assigned_at, status) VALUES (?, ?, ?, ?, ?, 'active')",
      ).bind(id, body.customer_id, body.program_id, coachId, now),
      c.env.DB.prepare(
        'INSERT INTO gym_shared_routines (id, assignment_id, program_id, customer_id, share_token, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).bind(`shr_${crypto.randomUUID()}`, id, body.program_id, body.customer_id, shareToken, String(body.notes || ''), now),
    ]);
    return c.json({ success: true, id, share_token: shareToken, share_path: `/gym/shared/${shareToken}` }, 201);
  });

  r.get('/shared/:token', async (c) => {
    const token = String(c.req.param('token'));
    const shared = await c.env.DB.prepare(
      `SELECT sr.share_token, sr.notes, sr.created_at, p.id AS program_id, p.title, p.goal, p.difficulty, p.weeks
       FROM gym_shared_routines sr
       JOIN gym_programs p ON p.id = sr.program_id
       WHERE sr.share_token = ?`,
    )
      .bind(token)
      .first<any>();
    if (!shared) return c.json({ success: false, message: 'Shared routine not found.' }, 404);
    const exercises = (
      await c.env.DB.prepare(
        `SELECT pe.*, e.name, e.muscle_group, e.equipment, e.instructions
         FROM gym_program_exercises pe
         JOIN gym_exercises e ON e.id = pe.exercise_id
         WHERE pe.program_id = ?
         ORDER BY pe.day_index, pe.order_index`,
      )
        .bind(shared.program_id)
        .all<any>()
    ).results ?? [];
    return c.json({ data: { ...shared, exercises } });
  });

  r.get('/comments', requirePermission(['desk', 'admin'], 'gym.programs.read'), async (c) => {
    const customerId = c.req.query('customer_id');
    const stmt = customerId
      ? c.env.DB.prepare('SELECT * FROM gym_workout_comments WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100').bind(customerId)
      : c.env.DB.prepare('SELECT * FROM gym_workout_comments ORDER BY created_at DESC LIMIT 100');
    const { results } = await stmt.all();
    return c.json({ data: results ?? [] });
  });

  r.post('/comments', requirePermission(['desk', 'admin'], 'gym.coach.write'), async (c) => {
    const body = (await c.req.json()) as { customer_id?: string; session_id?: string; body?: string };
    const text = String(body.body || '').trim();
    if (!body.customer_id || !text) {
      return c.json({ success: false, message: 'customer_id and body required.' }, 400);
    }
    const id = `gcmt_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO gym_workout_comments (id, customer_id, session_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(id, body.customer_id, body.session_id ?? null, c.get('actorId') || 'coach', text, now)
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.get('/photos', requirePermission(['desk', 'admin'], 'gym.coach.write'), async (c) => {
    const customerId = c.req.query('customer_id');
    const stmt = customerId
      ? c.env.DB.prepare('SELECT id, customer_id, content_type, caption, taken_at, r2_key, created_at FROM gym_progress_photos WHERE customer_id = ? ORDER BY taken_at DESC LIMIT 50').bind(customerId)
      : c.env.DB.prepare('SELECT id, customer_id, content_type, caption, taken_at, r2_key, created_at FROM gym_progress_photos ORDER BY taken_at DESC LIMIT 50');
    const rows = (await stmt.all<any>()).results ?? [];
    const exp = Math.floor(Date.now() / 1000) + 900; // 15 min signed URL TTL
    const secret = signingSecret(c);
    const data = await Promise.all(
      rows.map(async (row) => {
        const sig = await signMediaToken(String(row.id), exp, secret);
        return {
          ...row,
          signed_url: `/api/modules/gym/photos/${encodeURIComponent(String(row.id))}/signed?exp=${exp}&sig=${sig}`,
        };
      }),
    );
    return c.json({ data });
  });

  r.post('/photos', requirePermission(['desk', 'admin'], 'gym.coach.write'), async (c) => {
    const contentTypeHeader = c.req.raw.headers.get('content-type') || '';
    const id = `gph_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    let customerId = '';
    let caption = '';
    let mime = 'image/jpeg';
    let r2Key = '';
    let dataUrl = '';

    if (contentTypeHeader.includes('multipart/form-data')) {
      const form = await c.req.raw.formData();
      customerId = String(form.get('customer_id') || '').trim();
      caption = String(form.get('caption') || '').trim();
      const file = form.get('file');
      if (file && typeof file !== 'string') {
        mime = file.type || 'image/jpeg';
        const buf = await file.arrayBuffer();
        if (c.env.MEDIA_R2) {
          r2Key = `gym/progress/${customerId}/${id}`;
          await c.env.MEDIA_R2.put(r2Key, buf, { httpMetadata: { contentType: mime } });
        }
      }
    } else {
      const body = (await c.req.json()) as { customer_id?: string; caption?: string; content_type?: string; data_url?: string };
      customerId = String(body.customer_id || '').trim();
      caption = String(body.caption || '').trim();
      mime = String(body.content_type || 'image/jpeg');
      dataUrl = String(body.data_url || '');
      if (dataUrl && c.env.MEDIA_R2) {
        r2Key = `gym/progress/${customerId}/${id}`;
        await c.env.MEDIA_R2.put(r2Key, dataUrl, { httpMetadata: { contentType: mime } });
      }
    }

    if (!customerId) return c.json({ success: false, message: 'customer_id required.' }, 400);
    await c.env.DB.prepare(
      'INSERT INTO gym_progress_photos (id, customer_id, r2_key, content_type, data_url, caption, taken_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, customerId, r2Key, mime, r2Key ? '' : dataUrl, caption, now, now)
      .run();

    const exp = Math.floor(Date.now() / 1000) + 900;
    const sig = await signMediaToken(id, exp, signingSecret(c));
    return c.json(
      {
        success: true,
        id,
        signed_url: `/api/modules/gym/photos/${encodeURIComponent(id)}/signed?exp=${exp}&sig=${sig}`,
      },
      201,
    );
  });

  r.get('/photos/:id/signed', async (c) => {
    const id = String(c.req.param('id'));
    const exp = Number(c.req.query('exp'));
    const sig = String(c.req.query('sig') || '');
    const valid = await verifyMediaToken(id, exp, sig, signingSecret(c));
    if (!valid) {
      return c.json({ success: false, message: 'Invalid or expired signed media URL.' }, 403, {
        'Cache-Control': 'private, no-store',
      });
    }
    const row = await c.env.DB.prepare('SELECT * FROM gym_progress_photos WHERE id = ?').bind(id).first<any>();
    if (!row) return c.json({ success: false, message: 'Photo not found.' }, 404, { 'Cache-Control': 'private, no-store' });

    if (row.r2_key && c.env.MEDIA_R2) {
      const obj = await c.env.MEDIA_R2.get(String(row.r2_key));
      if (obj) {
        const bytes = await obj.arrayBuffer();
        return c.body(bytes, 200, {
          'Content-Type': obj.httpMetadata?.contentType || String(row.content_type || 'application/octet-stream'),
          'Cache-Control': 'private, no-store',
        });
      }
    }

    return c.json(
      { id: row.id, customer_id: row.customer_id, caption: row.caption, content_type: row.content_type, data_url: row.data_url || null },
      200,
      { 'Cache-Control': 'private, no-store' },
    );
  });

  // --- B5: Progress metrics, goals, badges, recap, opt-in leaderboard ---
  r.get('/metrics', requirePermission(['desk', 'admin'], 'gym.programs.read'), async (c) => {
    const customerId = c.req.query('customer_id');
    const stmt = customerId
      ? c.env.DB.prepare('SELECT * FROM gym_member_metrics WHERE customer_id = ? ORDER BY recorded_at DESC LIMIT 100').bind(customerId)
      : c.env.DB.prepare('SELECT * FROM gym_member_metrics ORDER BY recorded_at DESC LIMIT 100');
    const { results } = await stmt.all();
    return c.json({ data: results ?? [] });
  });

  r.post('/metrics', requirePermission(['desk', 'admin'], 'gym.coach.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const customerId = String(body.customer_id || '').trim();
    if (!customerId) return c.json({ success: false, message: 'customer_id required.' }, 400);
    const id = `gmtr_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO gym_member_metrics (id, customer_id, weight_kg, body_fat_pct, waist_cm, chest_cm, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        customerId,
        body.weight_kg !== undefined && body.weight_kg !== '' ? Number(body.weight_kg) : null,
        body.body_fat_pct !== undefined && body.body_fat_pct !== '' ? Number(body.body_fat_pct) : null,
        body.waist_cm !== undefined && body.waist_cm !== '' ? Number(body.waist_cm) : null,
        body.chest_cm !== undefined && body.chest_cm !== '' ? Number(body.chest_cm) : null,
        String(body.recorded_at || now),
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.get('/goals', requirePermission(['desk', 'admin'], 'gym.programs.read'), async (c) => {
    const customerId = c.req.query('customer_id');
    const stmt = customerId
      ? c.env.DB.prepare('SELECT * FROM gym_member_goals WHERE customer_id = ? ORDER BY created_at DESC').bind(customerId)
      : c.env.DB.prepare('SELECT * FROM gym_member_goals ORDER BY created_at DESC LIMIT 100');
    const { results } = await stmt.all();
    return c.json({ data: results ?? [] });
  });

  r.post('/goals', requirePermission(['desk', 'admin'], 'gym.coach.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const customerId = String(body.customer_id || '').trim();
    const title = String(body.title || '').trim();
    if (!customerId || !title) return c.json({ success: false, message: 'customer_id and title required.' }, 400);
    const id = `ggl_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO gym_member_goals (id, customer_id, title, target_value, current_value, unit, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        customerId,
        title,
        Number(body.target_value || 0),
        Number(body.current_value || 0),
        String(body.unit || ''),
        String(body.status || 'active'),
        now,
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.get('/progress/:customerId', requirePermission(['desk', 'admin'], 'gym.programs.read'), async (c) => {
    const customerId = String(c.req.param('customerId'));
    const customer = await c.env.DB.prepare('SELECT id, name, phone FROM customers WHERE id = ?').bind(customerId).first<any>();
    const metrics = (
      await c.env.DB.prepare('SELECT * FROM gym_member_metrics WHERE customer_id = ? ORDER BY recorded_at DESC LIMIT 20').bind(customerId).all()
    ).results ?? [];
    const goals = (
      await c.env.DB.prepare('SELECT * FROM gym_member_goals WHERE customer_id = ? ORDER BY created_at DESC').bind(customerId).all()
    ).results ?? [];
    const sessions = (
      await c.env.DB.prepare('SELECT * FROM gym_workout_sessions WHERE customer_id = ? ORDER BY started_at DESC LIMIT 30').bind(customerId).all<any>()
    ).results ?? [];
    const totalCheckinsRow = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM gym_attendance_events WHERE customer_id = ?')
      .bind(customerId)
      .first<{ n: number }>();
    const prRow = await c.env.DB.prepare(
      'SELECT COUNT(*) AS n FROM gym_workout_sets ws JOIN gym_workout_sessions s ON s.id = ws.session_id WHERE s.customer_id = ? AND ws.is_pr = 1',
    )
      .bind(customerId)
      .first<{ n: number }>();

    const streak = await getMemberStreak(c.env.DB, customerId);
    const totalCheckins = Number(totalCheckinsRow?.n || 0);
    const totalWorkouts = sessions.length;
    const totalVolumeKg = sessions.reduce((acc, s) => acc + Number(s.total_volume_kg || 0), 0);
    const prCount = Number(prRow?.n || 0);

    const badges = computeMemberBadges({ totalCheckins, streak, totalWorkouts, prCount });
    const recap = {
      title: customer?.name ? `${customer.name}` : 'Member',
      dateLabel: new Date().toISOString().slice(0, 10),
      totalSets: totalWorkouts * 10,
      totalVolumeKg: Math.round(totalVolumeKg),
      exercises: sessions.slice(0, 4).map((s) => ({ name: String(s.title || 'Workout'), sets: 3 })),
      muscles: { chest: 0.7, 'upper-back': 0.6, quadriceps: 0.8 },
    };

    return c.json({
      customer,
      streak,
      total_checkins: totalCheckins,
      total_workouts: totalWorkouts,
      pr_count: prCount,
      metrics,
      goals,
      badges,
      recap,
    });
  });

  r.get('/leaderboard', async (c) => {
    const settings = await getGymSettings(c.env.DB);
    if (!settings.leaderboard_enabled) {
      return c.json({ enabled: false, data: [] });
    }
    const rows = (
      await c.env.DB.prepare(
        `SELECT a.customer_id, COALESCE(c.name, 'Member') AS name, COUNT(*) AS checkins
         FROM gym_attendance_events a
         LEFT JOIN customers c ON c.id = a.customer_id
         GROUP BY a.customer_id
         ORDER BY checkins DESC LIMIT 10`,
      ).all<any>()
    ).results ?? [];
    return c.json({ enabled: true, data: rows });
  });

  // --- B6: Nutrition lite (flag-gated) ---
  r.get('/nutrition', requirePermission(['desk', 'admin'], 'gym.programs.read'), async (c) => {
    const settings = await getGymSettings(c.env.DB);
    if (!settings.nutrition_lite_enabled) {
      return c.json({ success: false, reason: 'nutrition_disabled', message: 'Nutrition lite is disabled.' }, 403);
    }
    const customerId = c.req.query('customer_id');
    const stmt = customerId
      ? c.env.DB.prepare('SELECT * FROM gym_nutrition_logs WHERE customer_id = ? ORDER BY log_date DESC LIMIT 50').bind(customerId)
      : c.env.DB.prepare('SELECT * FROM gym_nutrition_logs ORDER BY log_date DESC LIMIT 50');
    const { results } = await stmt.all();
    return c.json({ data: results ?? [] });
  });

  r.post('/nutrition', requirePermission(['desk', 'admin'], 'gym.coach.write'), async (c) => {
    const settings = await getGymSettings(c.env.DB);
    if (!settings.nutrition_lite_enabled) {
      return c.json({ success: false, reason: 'nutrition_disabled', message: 'Nutrition lite is disabled.' }, 403);
    }
    const body = (await c.req.json()) as Record<string, unknown>;
    const customerId = String(body.customer_id || '').trim();
    if (!customerId) return c.json({ success: false, message: 'customer_id required.' }, 400);
    const id = `gnut_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO gym_nutrition_logs (id, customer_id, log_date, water_liters, protein_g, calories, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        customerId,
        String(body.log_date || now.slice(0, 10)),
        Number(body.water_liters || 0),
        Number(body.protein_g || 0),
        Number(body.calories || 0),
        String(body.notes || ''),
        now,
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  // --- B7: Equipment & maintenance ---
  r.get('/equipment', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM gym_equipment ORDER BY status DESC, name ASC').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/equipment', requirePermission(['admin'], 'gym.equipment.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Equipment name required.' }, 400);
    const id = `geq_${crypto.randomUUID()}`;
    const status = ['ok', 'maintenance', 'out_of_service'].includes(String(body.status)) ? String(body.status) : 'ok';
    await c.env.DB.prepare(
      'INSERT INTO gym_equipment (id, name, zone, status, last_service_at, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, name, String(body.zone || 'main'), status, body.last_service_at ?? null, String(body.notes || ''), new Date().toISOString())
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.put('/equipment/:id', requirePermission(['desk', 'admin'], 'gym.equipment.write'), async (c) => {
    const id = String(c.req.param('id'));
    const body = (await c.req.json()) as Record<string, unknown>;
    const status = ['ok', 'maintenance', 'out_of_service'].includes(String(body.status)) ? String(body.status) : 'ok';
    await c.env.DB.prepare('UPDATE gym_equipment SET status = ?, notes = COALESCE(?, notes), updated_at = ? WHERE id = ?')
      .bind(status, body.notes !== undefined ? String(body.notes) : null, new Date().toISOString(), id)
      .run();
    return c.json({ success: true, id, status });
  });

  r.get('/maintenance', requirePermission(['desk', 'admin'], 'gym.equipment.read'), async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT l.*, e.name AS equipment_name FROM gym_maintenance_logs l
       LEFT JOIN gym_equipment e ON e.id = l.equipment_id
       ORDER BY l.created_at DESC LIMIT 100`,
    ).all();
    return c.json({ data: results ?? [] });
  });

  r.post('/maintenance', requirePermission(['desk', 'admin'], 'gym.equipment.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const equipmentId = String(body.equipment_id || '').trim();
    const issue = String(body.issue || '').trim();
    if (!equipmentId || !issue) return c.json({ success: false, message: 'equipment_id and issue required.' }, 400);
    const id = `gmnt_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO gym_maintenance_logs (id, equipment_id, issue, status, created_by, created_at) VALUES (?, ?, ?, 'open', ?, ?)",
      ).bind(id, equipmentId, issue, c.get('actorId') || 'staff', now),
      c.env.DB.prepare("UPDATE gym_equipment SET status = 'maintenance', updated_at = ? WHERE id = ?").bind(now, equipmentId),
    ]);
    return c.json({ success: true, id }, 201);
  });

  r.put('/maintenance/:id', requirePermission(['desk', 'admin'], 'gym.equipment.write'), async (c) => {
    const id = String(c.req.param('id'));
    const body = (await c.req.json()) as { status?: string };
    const status = ['open', 'in_progress', 'resolved'].includes(String(body.status)) ? String(body.status) : 'open';
    const now = new Date().toISOString();
    const resolvedAt = status === 'resolved' ? now : null;
    const row = await c.env.DB.prepare('SELECT equipment_id FROM gym_maintenance_logs WHERE id = ?')
      .bind(id)
      .first<{ equipment_id: string }>();
    const stmts: DbPreparedStatement[] = [
      c.env.DB.prepare('UPDATE gym_maintenance_logs SET status = ?, resolved_at = ? WHERE id = ?').bind(status, resolvedAt, id),
    ];
    if (status === 'resolved' && row?.equipment_id) {
      stmts.push(
        c.env.DB.prepare("UPDATE gym_equipment SET status = 'ok', last_service_at = ?, updated_at = ? WHERE id = ?").bind(
          now,
          now,
          row.equipment_id,
        ),
      );
    }
    await c.env.DB.batch(stmts);
    return c.json({ success: true, id, status, resolved_at: resolvedAt });
  });

  // --- Public helper: BMI smart suggestion ---
  r.get('/bmi-suggestion', async (c) => {
    const h = Number(c.req.query('height_cm'));
    const w = Number(c.req.query('weight_kg'));
    const res = computeBmiSuggestion(h, w);
    if (!res) return c.json({ success: false, message: 'Valid height_cm and weight_kg required.' }, 400);
    return c.json({ data: res });
  });
}
