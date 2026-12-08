import { Hono } from 'hono';
import { requireModule } from '@chth/auth-sdk';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from '../core/auth.ts';

export function createGymRouter(): Hono<TenantEnv> {
  const router = new Hono<TenantEnv>();
  router.use('*', requireModule('gym'));

  const cdnBase = (c: { env: TenantEnv['Bindings'] }) =>
    (c.env.GYM_CDN_BASE_URL || 'https://cdn.chth.me/gym-gifs').replace(/\/$/, '');

  router.get('/exercises', async (c) => {
    const muscle = c.req.query('muscle');
    const stmt = muscle
      ? c.env.DB.prepare('SELECT * FROM gym_exercises WHERE muscle_group = ? ORDER BY name').bind(muscle)
      : c.env.DB.prepare('SELECT * FROM gym_exercises ORDER BY name LIMIT 300');
    const rows = (await stmt.all<Record<string, any>>()).results ?? [];
    const base = cdnBase(c);
    return c.json({
      data: rows.map((r) => ({
        ...r,
        gif_url: r.gif_path ? `${base}/${String(r.gif_path).replace(/^\/+/, '')}` : null,
      })),
    });
  });

  router.post('/exercises', requireAuth(['admin']), async (c) => {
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

  router.get('/programs', async (c) => {
    const programs = (await c.env.DB.prepare('SELECT * FROM gym_programs ORDER BY created_at DESC').all()).results ?? [];
    const exercises = (await c.env.DB.prepare('SELECT * FROM gym_program_exercises ORDER BY day_index, order_index').all()).results ?? [];
    return c.json({ programs, exercises });
  });

  router.post('/programs', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as {
      title?: string;
      goal?: string;
      difficulty?: string;
      weeks?: number;
      exercises?: { exercise_id: string; day_index?: number; target_sets?: number; target_reps?: number; rest_seconds?: number }[];
    };
    const title = String(body.title || '').trim();
    if (!title) return c.json({ success: false, message: 'Program title required.' }, 400);
    const programId = `prg_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const stmts: D1PreparedStatement[] = [
      c.env.DB.prepare(
        'INSERT INTO gym_programs (id, title, goal, difficulty, weeks, created_by_staff_id, is_public, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
      ).bind(
        programId,
        title,
        String(body.goal || 'general_fitness'),
        ['beginner', 'intermediate', 'advanced'].includes(String(body.difficulty)) ? body.difficulty : 'intermediate',
        Math.max(1, Number(body.weeks || 4)),
        c.get('actorId') || null,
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

  router.post('/sessions', requireAuth(['admin', 'desk']), async (c) => {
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
    const setStmts: D1PreparedStatement[] = [];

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

  router.get('/sessions', requireAuth(['admin', 'desk']), async (c) => {
    const customerId = c.req.query('customer_id');
    const stmt = customerId
      ? c.env.DB.prepare('SELECT * FROM gym_workout_sessions WHERE customer_id = ? ORDER BY started_at DESC LIMIT 50').bind(customerId)
      : c.env.DB.prepare('SELECT * FROM gym_workout_sessions ORDER BY started_at DESC LIMIT 100');
    const { results } = await stmt.all();
    return c.json({ data: results ?? [] });
  });

  router.post('/checkins', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as { customer_id?: string; notes?: string };
    if (!body.customer_id) return c.json({ success: false, message: 'customer_id required.' }, 400);
    const id = `chk_${crypto.randomUUID()}`;
    await c.env.DB.prepare('INSERT INTO gym_member_checkins (id, customer_id, checked_at, notes) VALUES (?, ?, ?, ?)')
      .bind(id, body.customer_id, new Date().toISOString(), String(body.notes || ''))
      .run();
    return c.json({ success: true, id }, 201);
  });

  return router;
}
