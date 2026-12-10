// Chart payloads for hub widgets: daily new-user / error bars, and the fleet sparkline board.

import { PRODUCTS } from '../../kit/src/products.js';
import type { Env } from './env';
import { dayStart, sourceSecrets } from './env';
import { fit, pack } from './widgets/index';

type Row = Record<string, any>;
const all = async (env: Env, sql: string, ...args: unknown[]) =>
  (await env.DB.prepare(sql).bind(...args).all<Row>()).results ?? [];

const BARS = '▁▂▃▄▅▆▇█';
/** Text sparkline for digests and screens when widgets aren't available. */
export const sparkline = (values: number[]) => {
  const max = Math.max(0, ...values);
  return values.map((v) => (max ? BARS[Math.min(7, Math.round((v / max) * 7))] : BARS[0])).join('');
};

const botIds = (env: Env) => {
  const fromKit = PRODUCTS.filter((p) => p.kind === 'bot').map((p) => p.id);
  const fromSecrets = Object.keys(sourceSecrets(env)).filter((s) => !PRODUCTS.some((p) => p.id === s) && s !== 'hub' && s !== 'ideas');
  return [...new Set([...fromKit, ...fromSecrets])];
};

const label = (id: string) => {
  const p = PRODUCTS.find((x) => x.id === id);
  return p ? { ico: p.ico, name: p.name.en } : { ico: '•', name: id };
};

/** UTC day number (days since epoch) for a unix-seconds timestamp. */
const utcDay = (at: number) => Math.floor(at / 86400);

/** Counts of new users per local day for the last `days` days (oldest → today). */
export async function newUsersByDay(env: Env, days = 14, now = Date.now()): Promise<{ counts: number[]; startDay: number; total: number }> {
  const since = dayStart(env, now, days - 1);
  const rows = await all(env,
    'SELECT CAST((first_at - ?) / 86400 AS INTEGER) AS d, COUNT(*) AS n FROM users WHERE first_at >= ? GROUP BY d ORDER BY d',
    since, since);
  const counts = Array(days).fill(0);
  for (const r of rows) {
    const i = Number(r.d);
    if (i >= 0 && i < days) counts[i] = Number(r.n);
  }
  const total = counts.reduce((a, b) => a + b, 0);
  return { counts, startDay: utcDay(since), total };
}

export async function errorsByDay(env: Env, days = 14, now = Date.now()) {
  const since = dayStart(env, now, days - 1);
  const rows = await all(env,
    "SELECT CAST((at - ?) / 86400 AS INTEGER) AS d, COUNT(*) AS n FROM events WHERE type = 'error' AND at >= ? GROUP BY d ORDER BY d",
    since, since);
  const counts = Array(days).fill(0);
  for (const r of rows) {
    const i = Number(r.d);
    if (i >= 0 && i < days) counts[i] = Number(r.n);
  }
  return { counts, startDay: utcDay(since), total: counts.reduce((a, b) => a + b, 0) };
}

export async function tipsByDay(env: Env, days = 14, now = Date.now()) {
  const since = dayStart(env, now, days - 1);
  const rows = await all(env,
    "SELECT CAST((at - ?) / 86400 AS INTEGER) AS d, COALESCE(SUM(json_extract(data, '$.stars')), 0) AS n FROM events WHERE type = 'tip' AND at >= ? GROUP BY d ORDER BY d",
    since, since);
  const counts = Array(days).fill(0);
  for (const r of rows) {
    const i = Number(r.d);
    if (i >= 0 && i < days) counts[i] = Number(r.n);
  }
  return { counts, startDay: utcDay(since), total: counts.reduce((a, b) => a + b, 0) };
}

export function barsPayload(kind: 'users' | 'errors' | 'tips', series: { counts: number[]; startDay: number; total: number }, extra: [string, string][] = []) {
  const titles = {
    users: { t: 'New users', a: 'Last 7 days', b: 'Period', empty: 'No new users yet' },
    errors: { t: 'Errors', a: 'Last 7 days', b: 'Period', empty: 'No errors 🎉' },
    tips: { t: 'Stars tipped', a: 'Last 7 days', b: 'Period', empty: 'No tips yet' },
  }[kind];
  return fit((level) => {
    const days = level === 0 ? series.counts.length : Math.max(7, series.counts.length - level * 2);
    const c = series.counts.slice(-days);
    const keys = level < 2 ? extra : extra.slice(0, 3);
    return {
      t: titles.t, a: titles.a, b: titles.b, av: 'avg', empty: titles.empty,
      c, s: series.startDay + (series.counts.length - c.length), n: series.total, k: keys,
    };
  });
}

/** Fleet board: one row per bot with all-time users and a 14-day new-user sparkline. */
export async function fleetPayload(env: Env, now = Date.now()) {
  const days = 14;
  const since = dayStart(env, now, days - 1);
  const nowS = Math.floor(now / 1000);
  const [users, fresh, last, byDay] = await Promise.all([
    all(env, 'SELECT source, COUNT(*) AS n FROM users GROUP BY source'),
    all(env, 'SELECT source, COUNT(*) AS n FROM users WHERE first_at >= ? GROUP BY source', nowS - 86400),
    all(env, 'SELECT source, MAX(at) AS at FROM events GROUP BY source'),
    all(env, 'SELECT source, CAST((first_at - ?) / 86400 AS INTEGER) AS d, COUNT(*) AS n FROM users WHERE first_at >= ? GROUP BY source, d', since, since),
  ]);
  const ids = botIds(env);
  return fit((level) => {
    const take = level === 0 ? ids : ids.slice(0, Math.max(3, ids.length - level));
    const rows = take.map((id) => {
      const { ico, name } = label(id);
      const counts = Array(days).fill(0);
      for (const r of byDay.filter((x) => x.source === id)) {
        const i = Number(r.d);
        if (i >= 0 && i < days) counts[i] = Number(r.n);
      }
      const spark = pack(counts, level === 0 ? 14 : 10) ?? '';
      const n = Number(users.find((u) => u.source === id)?.n ?? 0);
      const neu = Number(fresh.find((u) => u.source === id)?.n ?? 0);
      const lastAt = last.find((u) => u.source === id)?.at as number | undefined;
      const ago = !lastAt ? 'never' : nowS - lastAt < 3600 ? `${Math.round((nowS - lastAt) / 60)}m` : `${Math.round((nowS - lastAt) / 3600)}h`;
      return [id, ico, name, n, `+${neu} · ${ago}`, spark];
    });
    return { t: 'Bots', u: nowS, r: rows };
  });
}
