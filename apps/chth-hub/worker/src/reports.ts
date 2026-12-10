// The admin bot's screens: numbers from the events table and the latest site snapshots.

import { PRODUCTS } from '../../kit/src/products.js';
import type { Env } from './env';
import { dayStart, offsetMinutes, sourceSecrets } from './env';
import { newUsersByDay, sparkline } from './charts';
import { lastPullError, latestSnapshot } from './sites';
import { esc } from './telegram';

type Row = Record<string, any>;
const all = async (env: Env, sql: string, ...args: unknown[]) => (await env.DB.prepare(sql).bind(...args).all<Row>()).results ?? [];

const ico = (source: string) => PRODUCTS.find((p) => p.id === source)?.ico ?? '•';
const label = (source: string) => {
  const p = PRODUCTS.find((x) => x.id === source);
  return p ? `${p.ico} ${p.name.en}` : `• ${source}`;
};
const n = (v: unknown) => Number(v ?? 0).toLocaleString('en-US');

export function ago(at: number | null | undefined, now = Date.now()) {
  if (!at) return 'never';
  const s = Math.max(0, Math.floor(now / 1000) - at);
  if (s < 90) return 'just now';
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

const tz = (env: Env) => {
  const m = offsetMinutes(env);
  if (!m) return 'UTC';
  const sign = m < 0 ? '−' : '+';
  const a = Math.abs(m);
  return `UTC${sign}${Math.floor(a / 60)}${a % 60 ? `:${String(a % 60).padStart(2, '0')}` : ''}`;
};

/** 📊 Today / 📅 Week / 🗓 Month: totals, then one line per product. */
export async function summary(env: Env, days: 1 | 7 | 30, now = Date.now(), title?: string, until?: number) {
  const since = dayStart(env, now, days - 1);
  const end = until ?? Math.floor(now / 1000) + 1;
  const [fresh, active, counts, tips, orders] = await Promise.all([
    all(env, 'SELECT source, COUNT(*) AS n FROM users WHERE first_at >= ? AND first_at < ? GROUP BY source', since, end),
    all(env, 'SELECT source, COUNT(DISTINCT uid) AS n FROM events WHERE uid IS NOT NULL AND at >= ? AND at < ? GROUP BY source', since, end),
    all(env, 'SELECT source, type, COUNT(*) AS n FROM events WHERE at >= ? AND at < ? GROUP BY source, type', since, end),
    all(env, "SELECT COALESCE(SUM(json_extract(data, '$.stars')), 0) AS stars, COUNT(*) AS n FROM events WHERE type = 'tip' AND at >= ? AND at < ?", since, end),
    all(env, "SELECT json_extract(data, '$.currency') AS currency, COUNT(*) AS n, SUM(json_extract(data, '$.total')) AS total FROM events WHERE type = 'order.created' AND at >= ? AND at < ? GROUP BY currency", since, end),
  ]);
  const count = (type: string, source?: string) => counts.filter((r) => r.type === type && (!source || r.source === source)).reduce((s, r) => s + r.n, 0);
  const sum = (rows: Row[]) => rows.reduce((s, r) => s + Number(r.n ?? 0), 0);

  const head = title ?? (days === 1 ? `📊 <b>Today</b> (since 00:00 ${tz(env)})` : days === 30 ? `🗓 <b>Last 30 days</b> (${tz(env)})` : `📅 <b>Last 7 days</b> (${tz(env)})`);
  const lines = [head, ''];
  lines.push(`👥 New users: <b>${n(sum(fresh))}</b> · active: <b>${n(sum(active))}</b>`);
  lines.push(`⭐ Tips: <b>${n(tips[0]?.stars)}</b> Stars (${n(tips[0]?.n)})`);
  const orderLine = orders.length ? orders.map((o) => `${n(o.n)} · ${Number(o.total ?? 0).toFixed(2)} ${esc(o.currency ?? '')}`.trim()).join(', ') : '0';
  lines.push(`🛍 Orders: <b>${orderLine}</b>`);
  lines.push(`🏋️ Workouts logged: <b>${n(count('workout'))}</b>`);
  const deploys = counts.filter((r) => r.type === 'deploy').reduce((s, r) => s + r.n, 0);
  if (deploys) lines.push(`☁️ Café deploys: <b>${n(deploys)}</b>`);
  lines.push(`🌐 Landing visits: <b>${n(count('visit'))}</b>`);
  lines.push(`🚨 Errors: <b>${n(count('error'))}</b>`);

  if (days === 7) {
    const series = await newUsersByDay(env, 14, now);
    lines.push(`👥 New users, 14d: <code>${sparkline(series.counts)}</code>`);
  }

  const sources = [...new Set([...fresh, ...active, ...counts].map((r) => r.source as string))];
  const activeOf = (s: string) => active.find((r) => r.source === s)?.n ?? 0;
  sources.sort((a, b) => activeOf(b) - activeOf(a));
  if (sources.length) {
    lines.push('');
    for (const s of sources) {
      const parts = [`${n(fresh.find((r) => r.source === s)?.n)} new`, `${n(activeOf(s))} active`];
      const added = count('chat.added', s) - count('chat.removed', s);
      if (added) parts.push(`${added > 0 ? '+' : ''}${added} chats`);
      const errs = count('error', s);
      if (errs) parts.push(`${errs} errors`);
      lines.push(`${label(s)}: ${parts.join(' · ')}`);
    }
  } else {
    lines.push('', '<i>No events yet in this period.</i>');
  }
  return lines.join('\n');
}

/** 🤖 Bots: one block per bot, all-time users plus recent activity. */
export async function bots(env: Env, now = Date.now()) {
  const nowS = Math.floor(now / 1000);
  const ids = [...new Set([...PRODUCTS.filter((p) => p.kind === 'bot').map((p) => p.id),
    ...Object.keys(sourceSecrets(env)).filter((s) => !PRODUCTS.some((p) => p.id === s) && s !== 'hub')])];
  const [users, fresh, active, chats, tips, errors, last] = await Promise.all([
    all(env, 'SELECT source, COUNT(*) AS n FROM users GROUP BY source'),
    all(env, 'SELECT source, COUNT(*) AS n FROM users WHERE first_at >= ? GROUP BY source', nowS - 86400),
    all(env, 'SELECT source, COUNT(*) AS n FROM users WHERE last_at >= ? GROUP BY source', nowS - 7 * 86400),
    all(env, "SELECT source, SUM(CASE type WHEN 'chat.added' THEN 1 ELSE -1 END) AS n FROM events WHERE type IN ('chat.added', 'chat.removed') GROUP BY source"),
    all(env, "SELECT source, COALESCE(SUM(json_extract(data, '$.stars')), 0) AS n FROM events WHERE type = 'tip' AND at >= ? GROUP BY source", nowS - 30 * 86400),
    all(env, "SELECT source, COUNT(*) AS n FROM events WHERE type = 'error' AND at >= ? GROUP BY source", nowS - 86400),
    all(env, 'SELECT source, MAX(at) AS at FROM events GROUP BY source'),
  ]);
  const get = (rows: Row[], s: string) => rows.find((r) => r.source === s)?.n ?? 0;
  const lines = ['🤖 <b>Bots</b>', '<i>users all-time · new 24h · active 7d</i>', ''];
  for (const id of ids) {
    if (!sourceSecrets(env)[id] && !get(users, id)) {
      lines.push(`${label(id)}: <i>not reporting yet</i>`);
      continue;
    }
    const extra = [`groups ${n(get(chats, id))}`, `⭐ ${n(get(tips, id))} (30d)`];
    if (get(errors, id)) extra.push(`🚨 ${n(get(errors, id))} (24h)`);
    lines.push(`${label(id)}: <b>${n(get(users, id))}</b> · +${n(get(fresh, id))} · ${n(get(active, id))}`);
    lines.push(`   ${extra.join(' · ')} · last event ${ago(last.find((r) => r.source === id)?.at, now)}`);
  }
  return lines.join('\n');
}

const statLine = (k: string, v: unknown) => `${esc(k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()))}: <b>${esc(typeof v === 'number' ? n(v) : v)}</b>`;

/** A site's screen: its latest pulled stats plus recent events. */
export async function site(env: Env, id: string, now = Date.now()) {
  const [snap, failure] = await Promise.all([latestSnapshot(env, id), lastPullError(env, id)]);
  const nowS = Math.floor(now / 1000);
  const recent = await all(env, 'SELECT type, COUNT(*) AS n FROM events WHERE source = ? AND at >= ? GROUP BY type ORDER BY n DESC', id, nowS - 7 * 86400);
  const lines = [`${ico(id)} <b>${esc(label(id).replace(/^\S+ /, ''))}</b>`];
  if (snap) {
    lines.push(`<i>stats from ${ago(snap.at, now)}</i>`, '');
    const d = snap.data;
    for (const [k, v] of Object.entries(d)) {
      if (k === 'marketing') continue; // shown on the 📣 Marketing screen
      if (typeof v === 'number' || typeof v === 'string') lines.push(statLine(k, v));
      else if (v && typeof v === 'object' && !Array.isArray(v)) {
        lines.push(`${esc(k)}: ${Object.entries(v).map(([a, b]) => `${esc(a)} <b>${esc(typeof b === 'number' ? n(b) : b)}</b>`).join(' · ') || '—'}`);
      } else if (Array.isArray(v) && k !== 'openOrders' && v.length) {
        lines.push(`${esc(k)}:`, ...v.slice(0, 5).map((x: any) => `  · ${esc(x?.name ?? x?.label ?? JSON.stringify(x))}${x?.count != null ? ` (${n(x.count)})` : ''}`));
      }
    }
  } else if (!failure) {
    lines.push('', '<i>No stats pulled yet. Tap ⬇️ Pull stats now.</i>');
  }
  if (failure) {
    lines.push('', `⚠️ <b>Last pull failed</b> ${ago(failure.at, now)}: <code>${esc(failure.message.slice(0, 160))}</code>`, `💡 ${esc(failure.hint)}`);
  }
  if (recent.length) {
    lines.push('', '<b>Events, last 7 days</b>', recent.map((r) => `${esc(r.type)} ${n(r.n)}`).join(' · '));
  }
  return { text: lines.join('\n'), openOrders: Array.isArray(snap?.data?.openOrders) ? (snap!.data.openOrders as Row[]) : [] };
}

/** 🔗 Funnel: which CHTH links bring people in (bots' src_ tags, sites' ?ref=), last 30 days. */
export async function funnel(env: Env, now = Date.now()) {
  const since = Math.floor(now / 1000) - 30 * 86400;
  const rows = await all(env, `SELECT source, COALESCE(json_extract(data, '$.src'), json_extract(data, '$.ref')) AS src, COUNT(*) AS n
    FROM events WHERE type IN ('start', 'visit', 'signup') AND at >= ? AND COALESCE(json_extract(data, '$.src'), json_extract(data, '$.ref')) IS NOT NULL
    GROUP BY source, src ORDER BY n DESC LIMIT 30`, since);
  if (!rows.length) return '🔗 <b>Funnel</b> (30 days)\n\n<i>No tagged visits yet. Links from the bots\' ✨ More from CHTH and the site footers are tagged automatically.</i>';
  return ['🔗 <b>Funnel</b> (30 days)', '<i>from → to: visits or starts</i>', '',
    ...rows.map((r) => `${ico(r.src)} ${esc(r.src)} → ${label(r.source)}: <b>${n(r.n)}</b>`)].join('\n');
}

/** 🚨 Errors: the latest 15. */
export async function errors(env: Env, now = Date.now()) {
  const rows = await all(env, "SELECT source, at, data FROM events WHERE type = 'error' ORDER BY at DESC, id DESC LIMIT 15");
  if (!rows.length) return '🚨 <b>Errors</b>\n\n<i>None reported. 🎉</i>';
  return ['🚨 <b>Errors</b> (latest 15)', '', ...rows.map((r) => {
    const d = JSON.parse(r.data);
    return `${ico(r.source)} <b>${esc(r.source)}</b> · ${ago(r.at, now)}\n<code>${esc(d.where ?? '?')}</code> ${esc(String(d.message ?? '').slice(0, 160))}`;
  })].join('\n');
}
