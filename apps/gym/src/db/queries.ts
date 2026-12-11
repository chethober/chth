// ============================================================================
// D1 SQLite Query Helpers for جسم و اندیشه
// ============================================================================

import {
  User,
  UserProfile,
  DailyLog,
  Exercise,
  Routine,
  RoutineExerciseInput,
  RoutineExerciseDetail,
  WorkoutSession,
  WorkoutSetLogDetail,
  PersonalRecord,
  DashboardSummary
} from '../types';
import type { ChthAccount } from '../auth/chth';
import { placeholderEmail } from '../lib/identity';
import { E1RM_SQL, estimate1RM } from '../lib/strength';
import { MuscleSetRow } from '../lib/recovery';

export class Database {
  private db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  // --- Users ---
  async getUserById(id: string): Promise<User | null> {
    const res = await this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .bind(id)
      .first<User>();
    return res || null;
  }

  /**
   * The gym user for a CHTH ID account. A person already bound to it (or to an id it absorbed in a
   * merge) is found by `chth_user_id`; an older Google user is claimed once by the verified email
   * CHTH ID vouches for; anyone else gets a new user. Telegram-only accounts have no email, so
   * their `email` column (still NOT NULL and UNIQUE) holds a placeholder that is never shown.
   */
  async upsertChthUser(account: ChthAccount): Promise<{ user: User; created: boolean }> {
    const now = new Date().toISOString();
    const name = account.name?.trim() || 'ورزشکار گرامی';
    const avatar = account.picture || null;
    const email = account.email_verified && account.email ? account.email.trim().toLowerCase() : null;
    const ids = [account.account_id, ...(account.aliases ?? [])];

    let existing = await this.db
      .prepare(`SELECT * FROM users WHERE chth_user_id IN (${ids.map(() => '?').join(',')}) ORDER BY chth_user_id = ? DESC LIMIT 1`)
      .bind(...ids, account.account_id)
      .first<User>();
    if (!existing && email) {
      existing = await this.db
        .prepare('SELECT * FROM users WHERE lower(email) = ? AND chth_user_id IS NULL LIMIT 1')
        .bind(email)
        .first<User>();
    }

    if (existing) {
      await this.db
        .prepare('UPDATE users SET chth_user_id = ?, name = ?, avatar_url = ?, updated_at = ? WHERE id = ?')
        .bind(account.account_id, name, avatar || existing.avatar_url || null, now, existing.id)
        .run();
      return {
        user: { ...existing, chth_user_id: account.account_id, name, avatar_url: avatar || existing.avatar_url || null, updated_at: now },
        created: false
      };
    }

    const taken = email
      ? await this.db.prepare('SELECT 1 AS n FROM users WHERE lower(email) = ?').bind(email).first()
      : null;
    const newId = `usr_${crypto.randomUUID()}`;
    const stored = email && !taken ? email : placeholderEmail(account.account_id);
    await this.db
      .prepare('INSERT INTO users (id, chth_user_id, email, name, avatar_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(newId, account.account_id, stored, name, avatar, now, now)
      .run();

    return {
      user: { id: newId, google_id: null, chth_user_id: account.account_id, email: stored, name, avatar_url: avatar, created_at: now, updated_at: now },
      created: true
    };
  }

  // --- User Profiles & Goals ---
  async getUserProfile(userId: string): Promise<UserProfile> {
    const profile = await this.db
      .prepare('SELECT * FROM user_profiles WHERE user_id = ?')
      .bind(userId)
      .first<UserProfile>();

    if (profile) return profile;

    // Create default profile if not exists
    const now = new Date().toISOString();
    await this.db
      .prepare(`
        INSERT INTO user_profiles (
          user_id, gender, age, height_cm, current_weight_kg, target_weight_kg,
          fitness_level, fitness_goal, target_weekly_workouts, daily_water_target_liters,
          daily_reminder_enabled, daily_reminder_time, updated_at
        ) VALUES (?, 'male', 25, 175, 75, 80, 'intermediate', 'hypertrophy', 4, 2.5, 1, '20:00', ?)
      `)
      .bind(userId, now)
      .run();

    return {
      user_id: userId,
      gender: 'male',
      age: 25,
      height_cm: 175,
      current_weight_kg: 75,
      target_weight_kg: 80,
      fitness_level: 'intermediate',
      fitness_goal: 'hypertrophy',
      target_weekly_workouts: 4,
      daily_water_target_liters: 2.5,
      daily_reminder_enabled: 1,
      daily_reminder_time: '20:00',
      updated_at: now
    };
  }

  async upsertUserProfile(userId: string, data: Partial<UserProfile>): Promise<UserProfile> {
    const current = await this.getUserProfile(userId);
    const now = new Date().toISOString();

    const updated: UserProfile = {
      ...current,
      ...data,
      user_id: userId,
      updated_at: now
    };

    await this.db
      .prepare(`
        INSERT INTO user_profiles (
          user_id, gender, age, height_cm, current_weight_kg, target_weight_kg,
          fitness_level, fitness_goal, target_weekly_workouts, daily_water_target_liters,
          daily_reminder_enabled, daily_reminder_time, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          gender = excluded.gender,
          age = excluded.age,
          height_cm = excluded.height_cm,
          current_weight_kg = excluded.current_weight_kg,
          target_weight_kg = excluded.target_weight_kg,
          fitness_level = excluded.fitness_level,
          fitness_goal = excluded.fitness_goal,
          target_weekly_workouts = excluded.target_weekly_workouts,
          daily_water_target_liters = excluded.daily_water_target_liters,
          daily_reminder_enabled = excluded.daily_reminder_enabled,
          daily_reminder_time = excluded.daily_reminder_time,
          updated_at = excluded.updated_at
      `)
      .bind(
        userId,
        updated.gender || 'male',
        Number(updated.age) || 25,
        Number(updated.height_cm) || 175,
        Number(updated.current_weight_kg) || 75,
        Number(updated.target_weight_kg) || 80,
        updated.fitness_level || 'intermediate',
        updated.fitness_goal || 'hypertrophy',
        Number(updated.target_weekly_workouts) || 4,
        Number(updated.daily_water_target_liters) || 2.5,
        updated.daily_reminder_enabled !== undefined ? (updated.daily_reminder_enabled ? 1 : 0) : 1,
        updated.daily_reminder_time || '20:00',
        now
      )
      .run();

    return updated;
  }

  // --- Daily Check-in Logs ---
  async logDailyMetric(
    userId: string,
    weightKg?: number,
    waterLiters?: number,
    notes?: string,
    logDate?: string
  ): Promise<DailyLog> {
    const today = logDate || new Date().toISOString().split('T')[0];
    const logId = `dlog_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    await this.db
      .prepare(`
        INSERT INTO daily_logs (id, user_id, log_date, weight_kg, water_liters, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, log_date) DO UPDATE SET
          weight_kg = COALESCE(excluded.weight_kg, daily_logs.weight_kg),
          water_liters = COALESCE(excluded.water_liters, daily_logs.water_liters),
          notes = COALESCE(excluded.notes, daily_logs.notes),
          created_at = excluded.created_at
      `)
      .bind(
        logId,
        userId,
        today,
        weightKg !== undefined ? Number(weightKg) : null,
        waterLiters !== undefined ? Number(waterLiters) : null,
        notes || null,
        now
      )
      .run();

    // If weight was provided, also update current_weight_kg in user_profiles
    if (weightKg && weightKg > 0) {
      await this.db
        .prepare('UPDATE user_profiles SET current_weight_kg = ?, updated_at = ? WHERE user_id = ?')
        .bind(Number(weightKg), now, userId)
        .run();
    }

    return (await this.db
      .prepare('SELECT * FROM daily_logs WHERE user_id = ? AND log_date = ?')
      .bind(userId, today)
      .first<DailyLog>())!;
  }

  async getWeeklyPlan(userId: string): Promise<Record<string, string[]>> {
    const row = await this.db
      .prepare('SELECT plan_json FROM weekly_plans WHERE user_id = ?')
      .bind(userId)
      .first<{ plan_json: string }>();
    if (!row) return {};
    try {
      return JSON.parse(row.plan_json) || {};
    } catch {
      return {};
    }
  }

  async saveWeeklyPlan(userId: string, plan: Record<string, string[]>): Promise<void> {
    await this.db
      .prepare(`
        INSERT INTO weekly_plans (user_id, plan_json, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET plan_json = excluded.plan_json, updated_at = excluded.updated_at
      `)
      .bind(userId, JSON.stringify(plan), new Date().toISOString())
      .run();
  }

  async getDailyLogs(userId: string, limit: number = 30): Promise<DailyLog[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM daily_logs WHERE user_id = ? ORDER BY log_date DESC LIMIT ?')
      .bind(userId, limit)
      .all<DailyLog>();
    return results || [];
  }

  // --- Exercises ---
  async getAllExercises(query?: string, category?: string, equipment?: string): Promise<Exercise[]> {
    let sql = 'SELECT * FROM exercises WHERE 1=1';
    const params: any[] = [];

    if (category && category !== 'all') {
      sql += ' AND category = ?';
      params.push(category);
    }

    if (equipment && equipment !== 'all') {
      sql += ' AND equipment = ?';
      params.push(equipment);
    }

    if (query && query.trim() !== '') {
      sql += ' AND (name_fa LIKE ? OR name_en LIKE ? OR target_muscles LIKE ? OR secondary_muscles LIKE ?)';
      const term = `%${query.trim()}%`;
      params.push(term, term, term, term);
    }

    // Curated exercises (with media) first, then the extended library
    sql += " ORDER BY category, gif_url = '', name_fa ASC";

    const { results } = await this.db.prepare(sql).bind(...params).all<Exercise>();
    return results || [];
  }

  async getExerciseById(id: string): Promise<Exercise | null> {
    const res = await this.db
      .prepare('SELECT * FROM exercises WHERE id = ?')
      .bind(id)
      .first<Exercise>();
    return res || null;
  }

  // --- Routines ---
  async getRoutinesByUser(userId: string): Promise<Routine[]> {
    const { results: routines } = await this.db
      .prepare('SELECT * FROM routines WHERE user_id = ? ORDER BY created_at DESC')
      .bind(userId)
      .all<Routine>();

    if (!routines || routines.length === 0) return [];

    // Fetch routine exercises for each routine
    const fullRoutines: Routine[] = [];
    for (const routine of routines) {
      const { results: exercises } = await this.db
        .prepare(`
          SELECT re.*, e.name_fa, e.name_en, e.category, e.category_fa, e.equipment, e.equipment_fa, e.gif_url
          FROM routine_exercises re
          JOIN exercises e ON re.exercise_id = e.id
          WHERE re.routine_id = ?
          ORDER BY re.order_index ASC
        `)
        .bind(routine.id)
        .all<RoutineExerciseDetail>();

      fullRoutines.push({
        ...routine,
        exercises: exercises || []
      });
    }

    return fullRoutines;
  }

  async getRoutineById(routineId: string, userId: string): Promise<Routine | null> {
    const routine = await this.db
      .prepare('SELECT * FROM routines WHERE id = ? AND user_id = ?')
      .bind(routineId, userId)
      .first<Routine>();

    if (!routine) return null;

    const { results: exercises } = await this.db
      .prepare(`
        SELECT re.*, e.name_fa, e.name_en, e.category, e.category_fa, e.equipment, e.equipment_fa, e.gif_url
        FROM routine_exercises re
        JOIN exercises e ON re.exercise_id = e.id
        WHERE re.routine_id = ?
        ORDER BY re.order_index ASC
      `)
      .bind(routine.id)
      .all<RoutineExerciseDetail>();

    return {
      ...routine,
      exercises: exercises || []
    };
  }

  async getPublicRoutineById(routineId: string): Promise<Routine | null> {
    const routine = await this.db
      .prepare('SELECT * FROM routines WHERE id = ?')
      .bind(routineId)
      .first<Routine>();

    if (!routine) return null;

    const { results: exercises } = await this.db
      .prepare(`
        SELECT re.*, e.name_fa, e.name_en, e.category, e.category_fa, e.equipment, e.equipment_fa, e.gif_url
        FROM routine_exercises re
        JOIN exercises e ON re.exercise_id = e.id
        WHERE re.routine_id = ?
        ORDER BY re.order_index ASC
      `)
      .bind(routine.id)
      .all<RoutineExerciseDetail>();

    return {
      ...routine,
      exercises: exercises || []
    };
  }

  async cloneRoutineForUser(targetUserId: string, sourceRoutineId: string): Promise<Routine | null> {
    const source = await this.getPublicRoutineById(sourceRoutineId);
    if (!source) return null;

    const exercises = (source.exercises || []).map(ex => ({
      exercise_id: ex.exercise_id,
      target_sets: ex.target_sets,
      target_reps: ex.target_reps,
      rest_seconds: ex.rest_seconds,
      superset_next: ex.superset_next
    }));

    return await this.createRoutine(
      targetUserId,
      source.title,
      source.description || '',
      exercises
    );
  }

  async createRoutine(
    userId: string,
    title: string,
    description: string,
    exercises: RoutineExerciseInput[],
    clientRoutineId?: string
  ): Promise<Routine> {
    // A routine made offline arrives with its own id; a resend returns the routine already saved
    if (clientRoutineId) {
      const existing = await this.db.prepare('SELECT user_id FROM routines WHERE id = ?').bind(clientRoutineId).first<{ user_id: string }>();
      if (existing && existing.user_id === userId) return (await this.getRoutineById(clientRoutineId, userId))!;
      if (existing) clientRoutineId = undefined;
    }
    const routineId = clientRoutineId || `rtn_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    // Ensure the user exists in users table to satisfy foreign key constraint
    const existingUser = await this.getUserById(userId);
    if (!existingUser) {
      const email = userId.startsWith('guest') ? `${userId}@guest.local` : `user_${userId}@local.app`;
      const name = userId.startsWith('guest') ? 'کاربر مهمان' : 'کاربر';
      await this.db
        .prepare("INSERT OR IGNORE INTO users (id, name, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
        .bind(userId, name, email, now, now)
        .run();
    }

    await this.db
      .prepare('INSERT INTO routines (id, user_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(routineId, userId, title, description || null, now, now)
      .run();

    let orderIndex = 0;
    for (const item of exercises) {
      const exId = item.exercise_id;
      if (!exId) continue;
      // Ensure exercise exists in exercises table to avoid foreign key failure
      const exExists = await this.db.prepare('SELECT id FROM exercises WHERE id = ?').bind(exId).first();
      if (!exExists) continue;

      const itemKey = `re_${crypto.randomUUID()}`;
      await this.db
        .prepare('INSERT INTO routine_exercises (id, routine_id, exercise_id, order_index, target_sets, target_reps, rest_seconds, superset_next) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(itemKey, routineId, exId, orderIndex++, item.target_sets || 3, item.target_reps || 10, item.rest_seconds || 60, item.superset_next ? 1 : 0)
        .run();
    }

    return (await this.getRoutineById(routineId, userId)) || (await this.getPublicRoutineById(routineId))!;
  }

  // Replaces title, description and the full exercise list in one batch, so a failed
  // write never leaves a routine half-edited. Returns null if the user doesn't own it.
  async updateRoutine(
    routineId: string,
    userId: string,
    title: string,
    description: string,
    exercises: RoutineExerciseInput[]
  ): Promise<Routine | null> {
    const owned = await this.db
      .prepare('SELECT id FROM routines WHERE id = ? AND user_id = ?')
      .bind(routineId, userId)
      .first();
    if (!owned) return null;

    const ids = [...new Set(exercises.map(e => e.exercise_id).filter(Boolean))];
    const known = new Set<string>();
    if (ids.length > 0) {
      const { results } = await this.db
        .prepare(`SELECT id FROM exercises WHERE id IN (${ids.map(() => '?').join(',')})`)
        .bind(...ids)
        .all<{ id: string }>();
      (results || []).forEach(r => known.add(r.id));
    }

    const now = new Date().toISOString();
    const statements = [
      this.db
        .prepare('UPDATE routines SET title = ?, description = ?, updated_at = ? WHERE id = ? AND user_id = ?')
        .bind(title, description || null, now, routineId, userId),
      this.db.prepare('DELETE FROM routine_exercises WHERE routine_id = ?').bind(routineId)
    ];

    let orderIndex = 0;
    for (const item of exercises) {
      if (!known.has(item.exercise_id)) continue;
      statements.push(
        this.db
          .prepare('INSERT INTO routine_exercises (id, routine_id, exercise_id, order_index, target_sets, target_reps, rest_seconds, superset_next) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(`re_${crypto.randomUUID()}`, routineId, item.exercise_id, orderIndex++, item.target_sets || 3, item.target_reps || 10, item.rest_seconds || 60, item.superset_next ? 1 : 0)
      );
    }

    await this.db.batch(statements);
    return this.getRoutineById(routineId, userId);
  }

  async deleteRoutine(routineId: string, userId: string): Promise<boolean> {
    const res = await this.db
      .prepare('DELETE FROM routines WHERE id = ? AND user_id = ?')
      .bind(routineId, userId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  // --- Active Workout & Tracking ---
  async getActiveWorkoutSession(userId: string): Promise<WorkoutSession | null> {
    const session = await this.db
      .prepare(`
        SELECT ws.*, r.title as routine_title
        FROM workout_sessions ws
        LEFT JOIN routines r ON ws.routine_id = r.id
        WHERE ws.user_id = ? AND ws.status = 'active'
        ORDER BY ws.start_time DESC
        LIMIT 1
      `)
      .bind(userId)
      .first<WorkoutSession>();

    if (!session) return null;
    return this.withSessionDetail(session);
  }

  // Set logs and the routine's planned exercises, as the active-workout screen shows them
  private async withSessionDetail(session: WorkoutSession): Promise<WorkoutSession> {

    const { results: logs } = await this.db
      .prepare(`
        SELECT wsl.*, e.name_fa as exercise_name_fa, e.name_en as exercise_name_en,
               e.category as exercise_category, e.category_fa as exercise_category_fa,
               e.gif_url as exercise_gif_url
        FROM workout_set_logs wsl
        JOIN exercises e ON wsl.exercise_id = e.id
        WHERE wsl.session_id = ?
        ORDER BY wsl.completed_at ASC
      `)
      .bind(session.id)
      .all<WorkoutSetLogDetail>();

    let plannedExercises: RoutineExerciseDetail[] = [];
    if (session.routine_id) {
      const { results } = await this.db
        .prepare(`
          SELECT re.*, e.name_fa, e.name_en, e.category, e.category_fa, e.equipment, e.equipment_fa, e.gif_url
          FROM routine_exercises re
          JOIN exercises e ON re.exercise_id = e.id
          WHERE re.routine_id = ?
          ORDER BY re.order_index ASC
        `)
        .bind(session.routine_id)
        .all<RoutineExerciseDetail>();
      plannedExercises = results || [];
    }

    return {
      ...session,
      set_logs: logs || [],
      planned_exercises: plannedExercises
    };
  }

  async startWorkoutSession(
    userId: string,
    title?: string,
    routineId?: string,
    opts: { id?: string; startTime?: string } = {}
  ): Promise<WorkoutSession> {
    if (opts.id) {
      // Started offline: a resend returns the same session. It is created even when another
      // device has a workout open, so the sets queued for it are never lost.
      const existing = await this.db
        .prepare('SELECT ws.*, r.title as routine_title FROM workout_sessions ws LEFT JOIN routines r ON ws.routine_id = r.id WHERE ws.id = ?')
        .bind(opts.id)
        .first<WorkoutSession>();
      if (existing && existing.user_id === userId) return this.withSessionDetail(existing);
      if (existing) opts = { ...opts, id: undefined };
    }
    if (!opts.id) {
      // If there is an active session, return it
      const active = await this.getActiveWorkoutSession(userId);
      if (active) return active;
    }

    const now = new Date().toISOString();

    // Ensure the user exists in users table
    const existingUser = await this.getUserById(userId);
    if (!existingUser) {
      const email = userId.startsWith('guest') ? `${userId}@guest.local` : `user_${userId}@local.app`;
      const name = userId.startsWith('guest') ? 'کاربر مهمان' : 'کاربر';
      await this.db
        .prepare("INSERT OR IGNORE INTO users (id, name, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
        .bind(userId, name, email, now, now)
        .run();
    }

    let sessionTitle = title || 'تمرین آزاد و اختصاصی';
    let validRoutineId: string | null = null;
    if (routineId) {
      const routineExists = await this.db.prepare('SELECT id, title FROM routines WHERE id = ?').bind(routineId).first<{ id: string; title: string }>();
      if (routineExists) {
        validRoutineId = routineExists.id;
        if (!title) sessionTitle = routineExists.title;
      }
    }

    const sessionId = opts.id || `ses_${crypto.randomUUID()}`;

    await this.db
      .prepare('INSERT INTO workout_sessions (id, user_id, routine_id, title, start_time, total_volume_kg, status) VALUES (?, ?, ?, ?, ?, 0, "active")')
      .bind(sessionId, userId, validRoutineId, sessionTitle, opts.startTime || now)
      .run();

    const created = await this.db
      .prepare('SELECT ws.*, r.title as routine_title FROM workout_sessions ws LEFT JOIN routines r ON ws.routine_id = r.id WHERE ws.id = ?')
      .bind(sessionId)
      .first<WorkoutSession>();
    return this.withSessionDetail(created!);
  }

  async logWorkoutSet(
    userId: string,
    sessionId: string,
    exerciseId: string,
    setNumber: number,
    reps: number,
    weightKg: number,
    rpe?: number,
    opts: { id?: string; completedAt?: string } = {}
  ): Promise<{ log: WorkoutSetLogDetail; isPr: boolean; isE1rmPr: boolean } | null> {
    const ownsSession = await this.db
      .prepare('SELECT id FROM workout_sessions WHERE id = ? AND user_id = ?')
      .bind(sessionId, userId)
      .first();
    if (!ownsSession) return null;

    const logId = opts.id || `set_${crypto.randomUUID()}`;
    const now = opts.completedAt || new Date().toISOString();

    // One row per set: a resent request (e.g. an offline retry) replaces the set instead of
    // duplicating it. Removed before the PR check so a retry is judged like the original.
    await this.db
      .prepare('DELETE FROM workout_set_logs WHERE user_id = ? AND (id = ? OR (session_id = ? AND exercise_id = ? AND set_number = ?))')
      .bind(userId, logId, sessionId, exerciseId, setNumber)
      .run();

    // Check if this is a PR (Personal Record for this exercise and user)
    const currentMax = await this.db
      .prepare(`
        SELECT MAX(weight_kg) as max_w, MAX(${E1RM_SQL}) as max_e1rm
        FROM workout_set_logs
        WHERE user_id = ? AND exercise_id = ?
      `)
      .bind(userId, exerciseId)
      .first<{ max_w: number | null; max_e1rm: number | null }>();

    const previousMax = currentMax?.max_w || 0;
    const isPr = weightKg > previousMax && reps >= 1;
    // Only a PR in its own right when it isn't already a weight PR, and there was a previous best to beat
    const e1rm = estimate1RM(weightKg, reps);
    const isE1rmPr = !isPr && e1rm !== null && currentMax?.max_e1rm != null && e1rm > currentMax.max_e1rm + 1e-9;

    await this.db
      .prepare(`
        INSERT INTO workout_set_logs (id, session_id, user_id, exercise_id, set_number, reps, weight_kg, is_pr, rpe, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(logId, sessionId, userId, exerciseId, setNumber, reps, weightKg, isPr ? 1 : 0, rpe || null, now)
      .run();

    // Update session total volume
    await this.recalculateSessionVolume(sessionId);

    // Fetch the inserted record detail
    const log = await this.db
      .prepare(`
        SELECT wsl.*, e.name_fa as exercise_name_fa, e.name_en as exercise_name_en,
               e.category as exercise_category, e.category_fa as exercise_category_fa,
               e.gif_url as exercise_gif_url
        FROM workout_set_logs wsl
        JOIN exercises e ON wsl.exercise_id = e.id
        WHERE wsl.id = ?
      `)
      .bind(logId)
      .first<WorkoutSetLogDetail>();

    return {
      log: log!,
      isPr,
      isE1rmPr
    };
  }

  async deleteWorkoutSet(setId: string, userId: string): Promise<boolean> {
    const setLog = await this.db
      .prepare('SELECT session_id FROM workout_set_logs WHERE id = ? AND user_id = ?')
      .bind(setId, userId)
      .first<{ session_id: string }>();

    if (!setLog) return false;

    await this.db
      .prepare('DELETE FROM workout_set_logs WHERE id = ? AND user_id = ?')
      .bind(setId, userId)
      .run();

    await this.recalculateSessionVolume(setLog.session_id);
    return true;
  }

  private async recalculateSessionVolume(sessionId: string): Promise<number> {
    const res = await this.db
      .prepare(`
        SELECT SUM(weight_kg * reps) as total_vol
        FROM workout_set_logs
        WHERE session_id = ?
      `)
      .bind(sessionId)
      .first<{ total_vol: number | null }>();

    const totalVolume = res?.total_vol || 0;
    await this.db
      .prepare('UPDATE workout_sessions SET total_volume_kg = ? WHERE id = ?')
      .bind(totalVolume, sessionId)
      .run();

    return totalVolume;
  }

  async finishWorkoutSession(sessionId: string, userId: string, notes?: string, endTimeIso?: string): Promise<WorkoutSession | null> {
    const session = await this.db
      .prepare('SELECT * FROM workout_sessions WHERE id = ? AND user_id = ?')
      .bind(sessionId, userId)
      .first<WorkoutSession>();

    if (!session) return null;
    // A resent finish (offline replay) keeps the first end time
    if (session.status === 'completed') return this.getWorkoutSessionById(sessionId, userId);

    const endTime = new Date(Math.max(Date.parse(endTimeIso || '') || Date.now(), Date.parse(session.start_time) || 0));
    const startTime = new Date(session.start_time);
    const durationSeconds = Math.max(0, Math.floor((endTime.getTime() - startTime.getTime()) / 1000));

    await this.recalculateSessionVolume(sessionId);

    await this.db
      .prepare(`
        UPDATE workout_sessions
        SET status = 'completed', end_time = ?, duration_seconds = ?, notes = ?
        WHERE id = ?
      `)
      .bind(endTime.toISOString(), durationSeconds, notes || null, sessionId)
      .run();

    return this.getWorkoutSessionById(sessionId, userId);
  }

  async discardWorkoutSession(sessionId: string, userId: string): Promise<boolean> {
    await this.db
      .prepare('DELETE FROM workout_set_logs WHERE session_id = ? AND user_id = ?')
      .bind(sessionId, userId)
      .run();

    const res = await this.db
      .prepare('DELETE FROM workout_sessions WHERE id = ? AND user_id = ?')
      .bind(sessionId, userId)
      .run();

    return (res.meta?.changes ?? 0) > 0;
  }

  async getWorkoutSessionById(sessionId: string, userId: string): Promise<WorkoutSession | null> {
    const session = await this.db
      .prepare(`
        SELECT ws.*, r.title as routine_title
        FROM workout_sessions ws
        LEFT JOIN routines r ON ws.routine_id = r.id
        WHERE ws.id = ? AND ws.user_id = ?
      `)
      .bind(sessionId, userId)
      .first<WorkoutSession>();

    if (!session) return null;

    const { results: logs } = await this.db
      .prepare(`
        SELECT wsl.*, e.name_fa as exercise_name_fa, e.name_en as exercise_name_en,
               e.category as exercise_category, e.category_fa as exercise_category_fa,
               e.gif_url as exercise_gif_url
        FROM workout_set_logs wsl
        JOIN exercises e ON wsl.exercise_id = e.id
        WHERE wsl.session_id = ?
        ORDER BY wsl.completed_at ASC
      `)
      .bind(sessionId)
      .all<WorkoutSetLogDetail>();

    return {
      ...session,
      set_logs: logs || []
    };
  }

  // For each exercise, the sets from the most recent completed session that included it.
  async getLastSessionSets(
    userId: string,
    exerciseIds: string[]
  ): Promise<Record<string, { set_number: number; reps: number; weight_kg: number }[]>> {
    const ids = [...new Set(exerciseIds.filter(Boolean))];
    if (ids.length === 0) return {};

    const { results } = await this.db
      .prepare(`
        SELECT wsl.exercise_id, wsl.set_number, wsl.reps, wsl.weight_kg
        FROM workout_set_logs wsl
        JOIN workout_sessions ws ON ws.id = wsl.session_id
        WHERE wsl.user_id = ? AND ws.status = 'completed'
          AND wsl.exercise_id IN (${ids.map(() => '?').join(',')})
          AND ws.start_time = (
            SELECT MAX(ws2.start_time)
            FROM workout_sessions ws2
            JOIN workout_set_logs l2 ON l2.session_id = ws2.id
            WHERE ws2.user_id = wsl.user_id AND ws2.status = 'completed' AND l2.exercise_id = wsl.exercise_id
          )
        ORDER BY wsl.exercise_id, wsl.set_number
      `)
      .bind(userId, ...ids)
      .all<{ exercise_id: string; set_number: number; reps: number; weight_kg: number }>();

    const byExercise: Record<string, { set_number: number; reps: number; weight_kg: number }[]> = {};
    for (const row of results || []) {
      (byExercise[row.exercise_id] ||= []).push({ set_number: row.set_number, reps: row.reps, weight_kg: row.weight_kg });
    }
    return byExercise;
  }

  async getWorkoutHistory(userId: string, limit: number = 20): Promise<WorkoutSession[]> {
    const { results: sessions } = await this.db
      .prepare(`
        SELECT ws.*, r.title as routine_title
        FROM workout_sessions ws
        LEFT JOIN routines r ON ws.routine_id = r.id
        WHERE ws.user_id = ? AND ws.status = 'completed'
        ORDER BY ws.start_time DESC
        LIMIT ?
      `)
      .bind(userId, limit)
      .all<WorkoutSession>();

    if (!sessions || sessions.length === 0) return [];

    // One query for every session's set logs instead of one query per session
    const { results: logs } = await this.db
      .prepare(`
        SELECT wsl.*, e.name_fa as exercise_name_fa, e.name_en as exercise_name_en,
               e.category as exercise_category, e.category_fa as exercise_category_fa,
               e.gif_url as exercise_gif_url
        FROM workout_set_logs wsl
        JOIN exercises e ON wsl.exercise_id = e.id
        WHERE wsl.session_id IN (
          SELECT id FROM workout_sessions
          WHERE user_id = ? AND status = 'completed'
          ORDER BY start_time DESC
          LIMIT ?
        )
        ORDER BY wsl.completed_at ASC
      `)
      .bind(userId, limit)
      .all<WorkoutSetLogDetail>();

    const logsBySession = new Map<string, WorkoutSetLogDetail[]>();
    for (const log of logs || []) {
      const list = logsBySession.get(log.session_id);
      if (list) list.push(log);
      else logsBySession.set(log.session_id, [log]);
    }

    const detailedSessions: WorkoutSession[] = sessions.map((session) => ({
      ...session,
      set_logs: logsBySession.get(session.id) || []
    }));

    return detailedSessions;
  }

  // --- Analytics & Dashboard ---
  async getDashboardSummary(user: User): Promise<DashboardSummary> {
    const userId = user.id;

    // Total workouts
    const totalWorkoutsRes = await this.db
      .prepare('SELECT COUNT(*) as cnt, SUM(total_volume_kg) as total_vol FROM workout_sessions WHERE user_id = ? AND status = "completed"')
      .bind(userId)
      .first<{ cnt: number; total_vol: number | null }>();

    const totalWorkouts = totalWorkoutsRes?.cnt || 0;
    const totalVolumeKg = totalWorkoutsRes?.total_vol || 0;

    // Top trained muscle categories
    const { results: topMuscles } = await this.db
      .prepare(`
        SELECT e.category_fa, COUNT(wsl.id) as count
        FROM workout_set_logs wsl
        JOIN exercises e ON wsl.exercise_id = e.id
        WHERE wsl.user_id = ?
        GROUP BY e.category_fa
        ORDER BY count DESC
        LIMIT 5
      `)
      .bind(userId)
      .all<{ category_fa: string; count: number }>();

    // Calculate Workout Streak
    const { results: workoutDates } = await this.db
      .prepare(`
        SELECT DISTINCT strftime('%Y-%m-%d', start_time) as w_date
        FROM workout_sessions
        WHERE user_id = ? AND status = 'completed'
        ORDER BY w_date DESC
      `)
      .bind(userId)
      .all<{ w_date: string }>();

    let streak = 0;
    if (workoutDates && workoutDates.length > 0) {
      const dates = workoutDates.map(d => d.w_date);
      const today = new Date().toISOString().split('T')[0];
      const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

      let currentDate = dates.includes(today) ? new Date(today) : (dates.includes(yesterday) ? new Date(yesterday) : null);

      if (currentDate) {
        let checkDate = new Date(currentDate);
        for (const dateStr of dates) {
          const expected = checkDate.toISOString().split('T')[0];
          if (dateStr === expected) {
            streak++;
            checkDate.setDate(checkDate.getDate() - 1);
          } else if (new Date(dateStr) < checkDate) {
            break;
          }
        }
      }
    }

    // Latest PRs
    const latestPRs = await this.getUserPRs(userId, 5);

    // Recent Workouts
    const recentWorkouts = await this.getWorkoutHistory(userId, 5);

    // Active session
    const activeSession = await this.getActiveWorkoutSession(userId);

    return {
      user,
      streakDays: streak,
      totalWorkouts,
      totalVolumeKg,
      topMuscles: topMuscles || [],
      recentWorkouts,
      latestPRs,
      activeSession
    };
  }

  async getUserPRs(userId: string, limit: number = 20): Promise<PersonalRecord[]> {
    const { results } = await this.db
      .prepare(`
        WITH best AS (
          SELECT exercise_id, MAX(weight_kg) as max_weight_kg, MAX(${E1RM_SQL}) as est_1rm
          FROM workout_set_logs
          WHERE user_id = ? AND weight_kg > 0
          GROUP BY exercise_id
        )
        SELECT
          best.exercise_id,
          e.name_fa as exercise_name_fa,
          e.name_en as exercise_name_en,
          e.category_fa,
          best.max_weight_kg,
          best.est_1rm,
          -- the set that reached the max weight: most reps, then most recent
          (SELECT reps FROM workout_set_logs w
            WHERE w.user_id = ? AND w.exercise_id = best.exercise_id AND w.weight_kg = best.max_weight_kg
            ORDER BY reps DESC, completed_at DESC LIMIT 1) as reps_at_max,
          (SELECT completed_at FROM workout_set_logs w
            WHERE w.user_id = ? AND w.exercise_id = best.exercise_id AND w.weight_kg = best.max_weight_kg
            ORDER BY completed_at ASC LIMIT 1) as achieved_at
        FROM best
        JOIN exercises e ON best.exercise_id = e.id
        ORDER BY best.max_weight_kg DESC
        LIMIT ?
      `)
      .bind(userId, userId, userId, limit)
      .all<PersonalRecord>();

    return results || [];
  }

  async getVolumeProgression(userId: string, days: number = 30): Promise<{ date: string; volume: number }[]> {
    const { results } = await this.db
      .prepare(`
        SELECT 
          strftime('%Y-%m-%d', start_time) as date,
          SUM(total_volume_kg) as volume
        FROM workout_sessions
        WHERE user_id = ? AND status = 'completed' AND start_time >= datetime('now', '-' || ? || ' days')
        GROUP BY date
        ORDER BY date ASC
      `)
      .bind(userId, days)
      .all<{ date: string; volume: number }>();

    return results || [];
  }

  // Set logs from completed sessions with each exercise's body-map muscle tags
  async getMuscleSetHistory(userId: string, days: number = 28): Promise<MuscleSetRow[]> {
    const { results } = await this.db
      .prepare(`
        SELECT wsl.session_id, wsl.completed_at, e.muscles_primary, e.muscles_secondary
        FROM workout_set_logs wsl
        JOIN workout_sessions ws ON wsl.session_id = ws.id
        JOIN exercises e ON wsl.exercise_id = e.id
        WHERE wsl.user_id = ? AND ws.status = 'completed'
          AND wsl.completed_at >= datetime('now', '-' || ? || ' days')
        ORDER BY wsl.completed_at ASC
      `)
      .bind(userId, days)
      .all<MuscleSetRow>();

    return results || [];
  }
}
