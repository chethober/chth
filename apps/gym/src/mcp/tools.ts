// The gym's MCP tools. Every tool calls the same /api route the app itself uses (through `call`,
// as the grant's owner), so validation, ownership checks, personal-record detection and every
// other rule live in one place: src/routes and src/db. A tool only maps arguments to a request and
// trims the answer for a model. Tools that change data are marked `write` and need a read and
// write grant.

import { TEXT_LIMITS } from '../lib/limits';
import { publicUser } from '../lib/identity';
import type { Schema } from './schema';

export interface ApiResult { status: number; body: any }
export type Call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => Promise<ApiResult>;
export interface ToolOutput { ok: boolean; data: unknown }

export interface Tool {
  name: string;
  title: string;
  description: string;
  write: boolean;
  destructive?: boolean;
  idempotent?: boolean;
  inputSchema: Schema & { type: 'object' };
  run(args: any, call: Call): Promise<ToolOutput>;
}

const enc = encodeURIComponent;
const ID = { type: 'string', maxLength: 80 } as const;
const idArg = (description: string): Schema => ({ ...ID, description });
const query = (params: Record<string, unknown>) => {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== '') q.set(key, String(value));
  const s = q.toString();
  return s ? '?' + s : '';
};
const noArgs = { type: 'object', properties: {} } as const;

// Animation links are noise to a model and make histories several times larger.
const slim = (_key: string, value: unknown) => (_key === 'gif_url' || _key === 'exercise_gif_url' ? undefined : value);
const lean = (data: unknown) => (data && typeof data === 'object' ? JSON.parse(JSON.stringify(data, slim)) : data);

const finish = (res: ApiResult, shape?: (body: any) => unknown): ToolOutput =>
  res.status < 400
    ? { ok: true, data: lean(shape ? shape(res.body) : res.body) }
    : { ok: false, data: { status: res.status, error: res.body?.error ?? res.body?.message ?? res.body } };

/** An error naming the first exercise id that is not in the library, or null when all exist. */
async function missingExercise(call: Call, ids: string[]): Promise<ToolOutput | null> {
  for (const id of [...new Set(ids)]) {
    const res = await call('GET', `/api/exercises/${enc(id)}`);
    if (res.status === 404) return { ok: false, data: { error: `Unknown exercise_id "${id}". Find ids with search_exercises.` } };
    if (res.status >= 400) return finish(res);
  }
  return null;
}

/** A tool that is one app request. */
function simple(
  def: Omit<Tool, 'run'>,
  request: (args: any) => { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; path: string; body?: unknown },
  shape?: (body: any) => unknown,
  exerciseIds?: (args: any) => string[],
): Tool {
  return {
    ...def,
    async run(args, call) {
      const unknown = exerciseIds && (await missingExercise(call, exerciseIds(args)));
      if (unknown) return unknown;
      const r = request(args);
      return finish(await call(r.method, r.path, r.body), shape);
    },
  };
}

const ROUTINE_EXERCISES: Schema = {
  type: 'array',
  minItems: 1,
  maxItems: 40,
  description: 'Exercises in order. Use search_exercises to find exercise ids.',
  items: {
    type: 'object',
    required: ['exercise_id', 'target_sets', 'target_reps', 'rest_seconds'],
    properties: {
      exercise_id: idArg('Exercise id from search_exercises.'),
      target_sets: { type: 'integer', minimum: 1, maximum: 20 },
      target_reps: { type: 'integer', minimum: 1, maximum: 100 },
      rest_seconds: { type: 'integer', minimum: 0, maximum: 600, description: 'Rest after each set.' },
      superset_next: { type: 'boolean', description: 'Do this exercise back to back with the next one.' },
    },
  },
};

const routineProps = {
  title: { type: 'string', maxLength: TEXT_LIMITS.title, description: 'Routine name.' },
  description: { type: 'string', maxLength: TEXT_LIMITS.description },
  exercises: ROUTINE_EXERCISES,
} as const;

const routineBody = (a: any) => ({
  title: a.title,
  description: a.description,
  exercises: a.exercises.map((e: any) => ({
    exercise_id: e.exercise_id,
    target_sets: e.target_sets,
    target_reps: e.target_reps,
    rest_seconds: e.rest_seconds,
    superset_next: e.superset_next ? 1 : 0,
  })),
});

const SET_FIELDS = {
  exercise_id: idArg('Exercise id from search_exercises.'),
  reps: { type: 'integer', minimum: 0, maximum: 1000 },
  weight_kg: { type: 'number', minimum: 0, maximum: 2000, description: 'Weight in kilograms (0 for bodyweight).' },
  rpe: { type: 'number', minimum: 1, maximum: 10, description: 'Rate of perceived exertion, optional.' },
} as const;

const brief = (e: any) => ({
  id: e.id, name_en: e.name_en, name_fa: e.name_fa, category: e.category, equipment: e.equipment, target_muscles: e.target_muscles,
});
const briefPreset = (p: any) => ({
  id: p.id, title: p.title, title_en: p.title_en, goal: p.target_goal, level: p.fitness_level, minutes: p.estimated_duration_min, exercises: p.exercises?.length ?? 0,
});

const PROFILE_FIELDS: Record<string, Schema> = {
  gender: { type: 'string', enum: ['male', 'female', 'other'] },
  age: { type: 'integer', minimum: 10, maximum: 100 },
  height_cm: { type: 'number', minimum: 100, maximum: 250 },
  current_weight_kg: { type: 'number', minimum: 20, maximum: 400 },
  target_weight_kg: { type: 'number', minimum: 20, maximum: 400 },
  fitness_level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
  fitness_goal: { type: 'string', enum: ['hypertrophy', 'fat_loss', 'strength', 'endurance', 'general_health'] },
  target_weekly_workouts: { type: 'integer', minimum: 1, maximum: 14 },
  daily_water_target_liters: { type: 'number', minimum: 0.5, maximum: 10 },
};

const MAX_LOGGED_SETS = 60;

/** Logs a whole finished workout: start, every set, finish. Each step is the app's own route. */
const logWorkout: Tool = {
  name: 'log_workout',
  title: 'Log a finished workout',
  description:
    'Record a completed workout in one call: it starts a session, logs every set and finishes it, exactly like doing it in the app (volume and personal records are computed by the gym). ' +
    'Use this for workouts that are already done. For a live workout use start_workout, log_set and finish_workout instead. ' +
    'started_at and ended_at (ISO 8601) may backdate it by up to 14 days; leave them out to log it as just now. Returns the session and which sets were personal records.',
  write: true,
  inputSchema: {
    type: 'object',
    required: ['sets'],
    properties: {
      title: { type: 'string', maxLength: TEXT_LIMITS.title, description: 'Workout name. Defaults to the routine name, or a generic title.' },
      routine_id: idArg('Saved routine this workout followed (from list_routines), optional.'),
      started_at: { type: 'string', maxLength: 40, description: 'ISO 8601 start time, within the last 14 days.' },
      ended_at: { type: 'string', maxLength: 40, description: 'ISO 8601 end time, after started_at.' },
      notes: { type: 'string', maxLength: TEXT_LIMITS.notes },
      sets: {
        type: 'array',
        minItems: 1,
        maxItems: MAX_LOGGED_SETS,
        description: 'Completed sets in the order they were done. set_number counts per exercise from 1 and is filled in when left out.',
        items: {
          type: 'object',
          required: ['exercise_id', 'reps', 'weight_kg'],
          properties: { ...SET_FIELDS, set_number: { type: 'integer', minimum: 1, maximum: 100 } },
        },
      },
    },
  },
  async run(args, call) {
    const sessionId = `ses_${crypto.randomUUID()}`;
    const started = Date.parse(args.started_at ?? '');
    const ended = Date.parse(args.ended_at ?? '');
    if (args.started_at && !Number.isFinite(started)) return { ok: false, data: { error: 'started_at is not a valid ISO 8601 time' } };
    if (args.ended_at && !Number.isFinite(ended)) return { ok: false, data: { error: 'ended_at is not a valid ISO 8601 time' } };
    if (Number.isFinite(started) && Number.isFinite(ended) && ended < started) return { ok: false, data: { error: 'ended_at is before started_at' } };

    const unknown = await missingExercise(call, args.sets.map((s: any) => s.exercise_id));
    if (unknown) return unknown;

    const begun = finish(await call('POST', '/api/workouts/start', {
      id: sessionId,
      title: args.title,
      routine_id: args.routine_id,
      start_time: Number.isFinite(started) ? new Date(started).toISOString() : undefined,
    }));
    if (!begun.ok) return begun;

    const abandon = async (data: unknown): Promise<ToolOutput> => {
      await call('DELETE', `/api/workouts/${sessionId}`);
      return { ok: false, data: { ...(data as object), note: 'Nothing was saved: the partly logged workout was discarded.' } };
    };

    const perExercise = new Map<string, number>();
    const prs: { exercise_id: string; set_number: number; weight_kg: number; reps: number; e1rm_pr: boolean }[] = [];
    const n = args.sets.length;
    for (let i = 0; i < n; i++) {
      const s = args.sets[i];
      const setNumber = s.set_number ?? (perExercise.get(s.exercise_id) ?? 0) + 1;
      perExercise.set(s.exercise_id, setNumber);
      const at = Number.isFinite(started) && Number.isFinite(ended)
        ? new Date(started + ((ended - started) * (i + 1)) / (n + 1)).toISOString()
        : undefined;
      const res = await call('POST', `/api/workouts/${sessionId}/sets`, {
        id: `set_${crypto.randomUUID()}`,
        exercise_id: s.exercise_id,
        set_number: setNumber,
        reps: s.reps,
        weight_kg: s.weight_kg,
        rpe: s.rpe,
        completed_at: at,
      });
      if (res.status >= 400) {
        const out = finish(res);
        return abandon({ ...(out.data as object), failed_set_index: i });
      }
      if (res.body?.is_pr || res.body?.is_e1rm_pr) {
        prs.push({ exercise_id: s.exercise_id, set_number: setNumber, weight_kg: s.weight_kg, reps: s.reps, e1rm_pr: !res.body.is_pr });
      }
    }

    const done = finish(await call('POST', `/api/workouts/${sessionId}/finish`, {
      notes: args.notes,
      end_time: Number.isFinite(ended) ? new Date(ended).toISOString() : undefined,
    }));
    if (!done.ok) return abandon(done.data as object);
    return { ok: true, data: { session: (done.data as any).session, personal_records: prs } };
  },
};

export const TOOLS: Tool[] = [
  // ---- Reads ----------------------------------------------------------------------------------
  simple({
    name: 'get_profile', title: 'Get profile and goals', write: false, inputSchema: noArgs,
    description: 'The person\'s account name, body metrics, fitness level and goal, weekly workout target, water target, reminder time, and their last 30 daily check-ins (weight, water, notes). Weights are kilograms, heights centimetres.',
  }, () => ({ method: 'GET', path: '/api/profile' })),

  simple({
    name: 'get_dashboard', title: 'Get training dashboard', write: false, inputSchema: noArgs,
    description: 'Overview of training: current streak, total workouts and volume, most trained muscle groups, recent workouts, latest personal records and any workout in progress.',
  }, () => ({ method: 'GET', path: '/api/analytics/dashboard' }), (body) => ({ ...body, user: publicUser(body.user) })),

  simple({
    name: 'get_workout_history', title: 'List past workouts', write: false,
    inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 200, description: 'How many recent workouts (default 20).' } } },
    description: 'Completed workouts, newest first, each with its sets (exercise, set number, reps, weight, personal-record flag), duration and total volume in kg.',
  }, (a) => ({ method: 'GET', path: '/api/workouts/history' + query({ limit: a.limit }) })),

  simple({
    name: 'get_workout', title: 'Get one workout', write: false,
    inputSchema: { type: 'object', required: ['session_id'], properties: { session_id: idArg('Workout session id from get_workout_history.') } },
    description: 'One workout by session id, with all of its logged sets, duration and total volume.',
  }, (a) => ({ method: 'GET', path: `/api/workouts/${enc(a.session_id)}` })),

  simple({
    name: 'get_active_workout', title: 'Get the workout in progress', write: false, inputSchema: noArgs,
    description: 'The workout the person has started but not finished, with its logged sets and planned exercises, or null when there is none.',
  }, () => ({ method: 'GET', path: '/api/workouts/active' })),

  simple({
    name: 'get_last_sets', title: 'Get last sets per exercise', write: false,
    inputSchema: { type: 'object', required: ['exercise_ids'], properties: { exercise_ids: { type: 'array', minItems: 1, maxItems: 50, items: ID, description: 'Exercise ids.' } } },
    description: 'For each exercise, the sets (reps and weight) from its most recent completed workout. Useful to suggest today\'s weights (progressive overload).',
  }, (a) => ({ method: 'GET', path: '/api/workouts/last-sets' + query({ ids: a.exercise_ids.join(',') }) })),

  simple({
    name: 'get_personal_records', title: 'List personal records', write: false,
    inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 200, description: 'Default 50.' } } },
    description: 'Personal records per exercise: heaviest weight, reps at that weight, estimated one-rep max and when it was set.',
  }, (a) => ({ method: 'GET', path: '/api/analytics/prs' + query({ limit: a.limit }) })),

  simple({
    name: 'get_volume_progression', title: 'Get training volume over time', write: false,
    inputSchema: { type: 'object', properties: { days: { type: 'integer', minimum: 1, maximum: 365, description: 'Look-back window in days (default 30).' } } },
    description: 'Total lifted volume (kg x reps) per day over the last N days, for trends.',
  }, (a) => ({ method: 'GET', path: '/api/analytics/volume-progression' + query({ days: a.days }) })),

  simple({
    name: 'get_muscle_recovery', title: 'Get muscle recovery', write: false, inputSchema: noArgs,
    description: 'Per muscle: how recovered it is and how many sets it got this week, from the last 28 days of training. Use it to pick what to train today.',
  }, () => ({ method: 'GET', path: '/api/analytics/muscles' })),

  simple({
    name: 'list_routines', title: 'List saved routines', write: false, inputSchema: noArgs,
    description: 'The person\'s saved routines with their exercises, target sets, reps and rest.',
  }, () => ({ method: 'GET', path: '/api/routines' })),

  simple({
    name: 'get_routine', title: 'Get one routine', write: false,
    inputSchema: { type: 'object', required: ['routine_id'], properties: { routine_id: idArg('Routine id from list_routines.') } },
    description: 'One saved routine by id, with each exercise\'s target sets, reps, rest time and superset flag.',
  }, (a) => ({ method: 'GET', path: `/api/routines/${enc(a.routine_id)}` })),

  simple({
    name: 'get_weekly_plan', title: 'Get the weekly plan', write: false, inputSchema: noArgs,
    description: 'Which saved routines are scheduled on each weekday. Keys are "0" to "6" where 0 is Saturday (the Persian week), 1 Sunday, ... 6 Friday; values are routine ids.',
  }, () => ({ method: 'GET', path: '/api/profile/weekly-plan' })),

  simple({
    name: 'get_daily_logs', title: 'List daily check-ins', write: false,
    inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 365, description: 'Default 30.' } } },
    description: 'Daily check-ins, newest first: body weight, water intake and notes per date.',
  }, (a) => ({ method: 'GET', path: '/api/profile/daily-logs' + query({ limit: a.limit }) })),

  simple({
    name: 'search_exercises', title: 'Search the exercise library', write: false,
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', maxLength: 80, description: 'Name search, English or Persian.' },
        category: { type: 'string', enum: ['all', 'chest', 'back', 'legs', 'shoulders', 'arms', 'core'] },
        equipment: { type: 'string', enum: ['all', 'barbell', 'dumbbell', 'cable', 'bodyweight', 'machine', 'other'] },
      },
    },
    description: 'Search the exercise library (1,200+ movements) and get exercise ids to use in other tools. Returns at most 40 matches (name, category, equipment, target muscles); use get_exercise for instructions.',
  }, (a) => ({ method: 'GET', path: '/api/exercises' + query({ q: a.q, category: a.category, equipment: a.equipment }) }),
  (body) => ({ total_matches: body.count, shown: Math.min(body.count ?? 0, 40), exercises: (body.exercises ?? []).slice(0, 40).map(brief) })),

  simple({
    name: 'get_exercise', title: 'Get one exercise', write: false,
    inputSchema: { type: 'object', required: ['exercise_id'], properties: { exercise_id: idArg('Exercise id from search_exercises.') } },
    description: 'One exercise by id: equipment, muscles worked and step-by-step written instructions.',
  }, (a) => ({ method: 'GET', path: `/api/exercises/${enc(a.exercise_id)}` })),

  simple({
    name: 'get_workout_suggestions', title: 'Get suggested programs', write: false,
    inputSchema: {
      type: 'object',
      properties: {
        bmi: { type: 'number', minimum: 10, maximum: 70, description: 'Defaults to the one computed from the profile.' },
        goal: { type: 'string', enum: ['hypertrophy', 'fat_loss', 'strength', 'endurance', 'general_health'], description: 'Defaults to the profile goal.' },
        level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'], description: 'Defaults to the profile level.' },
      },
    },
    description: 'Ready-made programs that fit the person\'s BMI, goal and level (defaults come from their profile), plus training tips. Programs can be saved with import_program.',
  }, (a) => ({ method: 'GET', path: '/api/routines/suggestions' + query({ bmi: a.bmi, goal: a.goal, level: a.level }) }),
  (body) => ({
    user_metrics: body.user_metrics,
    best_matches: (body.primary_matches ?? []).map(briefPreset),
    other_matches: (body.secondary_matches ?? []).map(briefPreset),
    tips: body.scientific_tips,
  })),

  {
    name: 'get_reminder_settings', title: 'Get workout reminder settings', write: false, inputSchema: noArgs,
    description: 'Whether the daily Telegram workout reminder is on, the reminder time (Tehran time) and whether Telegram is linked to the CHTH account. Reminders are opt-in and are turned on in CHTH ID.',
    async run(_args, call) {
      const res = await call('GET', '/api/profile/notifications');
      if (res.status >= 400) return finish(res);
      const { html: _html, ...rest } = res.body ?? {};
      const profile = await call('GET', '/api/profile');
      return { ok: true, data: { ...rest, time: rest.time ?? profile.body?.profile?.daily_reminder_time } };
    },
  },

  // ---- Writes ---------------------------------------------------------------------------------
  logWorkout,

  simple({
    name: 'start_workout', title: 'Start a live workout', write: true,
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', maxLength: TEXT_LIMITS.title },
        routine_id: idArg('A saved routine to follow (from list_routines).'),
        preset_id: idArg('A suggested program id (from get_workout_suggestions); it is saved as a routine first.'),
      },
    },
    description: 'Start a workout now. If one is already in progress, that one is returned instead of starting a second. Then log sets with log_set and end it with finish_workout.',
  }, (a) => ({ method: 'POST', path: '/api/workouts/start', body: { title: a.title, routine_id: a.routine_id, preset_id: a.preset_id } })),

  simple({
    name: 'log_set', title: 'Log a set in a workout', write: true,
    inputSchema: {
      type: 'object',
      required: ['session_id', 'exercise_id', 'set_number', 'reps', 'weight_kg'],
      properties: { session_id: idArg('Workout session id (from start_workout or get_active_workout).'), ...SET_FIELDS, set_number: { type: 'integer', minimum: 1, maximum: 100, description: 'Counts per exercise from 1. Logging the same exercise and set number again replaces that set.' } },
    },
    description: 'Log one completed set in a workout in progress. The answer says whether it is a new personal record (is_pr for weight, is_e1rm_pr for estimated one-rep max).',
  }, (a) => ({
    method: 'POST', path: `/api/workouts/${enc(a.session_id)}/sets`,
    body: { exercise_id: a.exercise_id, set_number: a.set_number, reps: a.reps, weight_kg: a.weight_kg, rpe: a.rpe },
  }), undefined, (a) => [a.exercise_id]),

  simple({
    name: 'delete_set', title: 'Delete a logged set', write: true, destructive: true,
    inputSchema: { type: 'object', required: ['session_id', 'set_id'], properties: { session_id: idArg('Workout session id.'), set_id: idArg('Set id from get_workout.') } },
    description: 'Delete one logged set from a workout. Cannot be undone.',
  }, (a) => ({ method: 'DELETE', path: `/api/workouts/${enc(a.session_id)}/sets/${enc(a.set_id)}` })),

  simple({
    name: 'finish_workout', title: 'Finish a workout', write: true,
    inputSchema: { type: 'object', required: ['session_id'], properties: { session_id: idArg('Workout session id.'), notes: { type: 'string', maxLength: TEXT_LIMITS.notes } } },
    description: 'Complete a workout in progress: it moves to the history with its duration and total volume.',
  }, (a) => ({ method: 'POST', path: `/api/workouts/${enc(a.session_id)}/finish`, body: { notes: a.notes } })),

  simple({
    name: 'discard_workout', title: 'Discard a workout', write: true, destructive: true,
    inputSchema: { type: 'object', required: ['session_id'], properties: { session_id: idArg('Workout session id.') } },
    description: 'Throw away a workout and all of its sets. Cannot be undone. Only use it when the person asked to cancel.',
  }, (a) => ({ method: 'DELETE', path: `/api/workouts/${enc(a.session_id)}` })),

  simple({
    name: 'create_routine', title: 'Create a routine', write: true,
    inputSchema: { type: 'object', required: ['title', 'exercises'], properties: routineProps },
    description: 'Save a new workout routine (a named list of exercises with target sets, reps and rest).',
  }, (a) => ({ method: 'POST', path: '/api/routines', body: routineBody(a) }), undefined, (a) => a.exercises.map((e: any) => e.exercise_id)),

  simple({
    name: 'update_routine', title: 'Replace a routine', write: true, idempotent: true,
    inputSchema: { type: 'object', required: ['routine_id', 'title', 'exercises'], properties: { routine_id: idArg('Routine id from list_routines.'), ...routineProps } },
    description: 'Replace a saved routine\'s title, description and whole exercise list. Send the complete new list: exercises left out are removed. Read it first with get_routine.',
  }, (a) => ({ method: 'PUT', path: `/api/routines/${enc(a.routine_id)}`, body: routineBody(a) }), undefined, (a) => a.exercises.map((e: any) => e.exercise_id)),

  simple({
    name: 'delete_routine', title: 'Delete a routine', write: true, destructive: true,
    inputSchema: { type: 'object', required: ['routine_id'], properties: { routine_id: idArg('Routine id from list_routines.') } },
    description: 'Delete a saved routine. Past workouts done with it stay in the history. Cannot be undone.',
  }, (a) => ({ method: 'DELETE', path: `/api/routines/${enc(a.routine_id)}` })),

  simple({
    name: 'import_program', title: 'Save a suggested program as a routine', write: true,
    inputSchema: { type: 'object', required: ['preset_id'], properties: { preset_id: idArg('Program id from get_workout_suggestions.') } },
    description: 'Copy a suggested program into the person\'s saved routines.',
  }, (a) => ({ method: 'POST', path: `/api/routines/suggestions/import/${enc(a.preset_id)}` })),

  simple({
    name: 'set_weekly_plan', title: 'Set the weekly plan', write: true, idempotent: true,
    inputSchema: {
      type: 'object',
      required: ['plan'],
      properties: {
        plan: {
          type: 'object',
          description: 'Replaces the whole plan. Keys "0" to "6" (0 = Saturday, 1 = Sunday, ... 6 = Friday); each value is up to 6 saved routine ids. Days left out are rest days. Read it first with get_weekly_plan.',
          properties: Object.fromEntries(['0', '1', '2', '3', '4', '5', '6'].map((d) => [d, { type: 'array', maxItems: 6, items: ID } as Schema])),
        },
      },
    },
    description: 'Replace the weekly plan: which saved routines are done on which weekday.',
  }, (a) => ({ method: 'PUT', path: '/api/profile/weekly-plan', body: { plan: a.plan } })),

  simple({
    name: 'update_profile', title: 'Update profile and goals', write: true, idempotent: true,
    inputSchema: { type: 'object', properties: PROFILE_FIELDS },
    description: 'Change body metrics, fitness level, goal and weekly targets. Send only the fields to change; the rest stay as they are. Weights are kilograms, heights centimetres. Reminders are changed with set_reminders.',
  }, (a) => ({
    method: 'PUT', path: '/api/profile',
    body: Object.fromEntries(Object.keys(PROFILE_FIELDS).filter((k) => a[k] !== undefined).map((k) => [k, a[k]])),
  })),

  simple({
    name: 'log_daily_checkin', title: 'Log a daily check-in', write: true, idempotent: true,
    inputSchema: {
      type: 'object',
      properties: {
        weight_kg: { type: 'number', minimum: 20, maximum: 400 },
        water_liters: { type: 'number', minimum: 0, maximum: 20 },
        notes: { type: 'string', maxLength: TEXT_LIMITS.notes },
        log_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'YYYY-MM-DD, default today (UTC).' },
      },
    },
    description: 'Record body weight, water intake and/or a note for a day. Fields left out keep their value for that day; a weight also updates the profile\'s current weight.',
  }, (a) => ({ method: 'POST', path: '/api/profile/daily-log', body: { weight_kg: a.weight_kg, water_liters: a.water_liters, notes: a.notes, log_date: a.log_date } })),

  simple({
    name: 'set_reminders', title: 'Change workout reminders', write: true, idempotent: true,
    inputSchema: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean', description: 'Turn the daily Telegram reminder on or off. Turning it on needs Telegram linked in CHTH ID.' },
        time: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', description: 'Reminder time, HH:MM in Tehran time.' },
      },
    },
    description: 'Turn the daily workout reminder (Telegram, through CHTH ID) on or off and/or set its time. Only change reminders when the person asked: they are messages sent to their phone.',
  }, (a) => ({ method: 'PUT', path: '/api/profile/notifications', body: { enabled: a.enabled, time: a.time } }),
  (body) => {
    const { html: _html, ...rest } = body ?? {};
    return rest;
  }),
];

export const TOOLS_BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));
