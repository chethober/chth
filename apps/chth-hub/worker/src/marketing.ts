// 📣 Marketing for a site (the gym first): growth, activation and retention from the site's
// signed stats, campaign links tagged ?ref= with their visits and sign-ups from the hub's own
// events, and the site banner, set and cleared from here through POST /internal/announcement.

import type { Env } from './env';
import { sites } from './env';
import { ask } from './cafe';
import { sparkline } from './charts';
import { ago } from './reports';
import { fetchStats, latestSnapshot, siteFetch } from './sites';
import { deleteState, getState } from './state';
import { edit, esc, send, tg, type Keyboard } from './telegram';
import { parseBanner, setBanners } from './banners';

export { sparkline };

type Btn = Keyboard['inline_keyboard'][number][number];
const cb = (text: string, data: string): Btn => ({ text, callback_data: data });
const n = (v: unknown) => Number(v ?? 0).toLocaleString('en-US');
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
export const REF_RE = /^[a-zA-Z0-9_]{1,40}$/;

export type Marketing = {
  signupsByDay?: { date: string; n: number }[];
  activation?: { signedUp30d: number; trained30d: number };
  retention?: { cohort: number; returned: number };
  dormant?: number;
  remindersOn?: number;
  announcement?: { text: string; url: string | null } | null;
};

/** Fresh stats when the site answers, else the latest snapshot. */
async function stats(env: Env, siteId: string): Promise<{ at: number; data: Record<string, any>; live: boolean; error?: string } | null> {
  const site = sites(env).find((s) => s.id === siteId);
  if (site) {
    try {
      const data = await fetchStats(env, site);
      const at = Math.floor(Date.now() / 1000);
      await env.DB.prepare('INSERT OR REPLACE INTO snapshots (source, at, data) VALUES (?, ?, ?)').bind(siteId, at, JSON.stringify(data)).run();
      return { at, data, live: true };
    } catch (e) {
      const snap = await latestSnapshot(env, siteId);
      return snap ? { ...snap, live: false, error: (e as Error).message } : { at: 0, data: {}, live: false, error: (e as Error).message };
    }
  }
  const snap = await latestSnapshot(env, siteId);
  return snap ? { ...snap, live: false } : null;
}

/** Visits and sign-ups per ?ref= tag for a site, last 30 days, from the hub's events. */
async function campaigns(env: Env, siteId: string, now = Date.now()) {
  const since = Math.floor(now / 1000) - 30 * 86400;
  const rows = (await env.DB.prepare(`SELECT json_extract(data, '$.ref') AS ref,
      SUM(CASE type WHEN 'visit' THEN 1 ELSE 0 END) AS visits, SUM(CASE type WHEN 'signup' THEN 1 ELSE 0 END) AS signups
    FROM events WHERE source = ? AND type IN ('visit', 'signup') AND at >= ? AND json_extract(data, '$.ref') IS NOT NULL
    GROUP BY ref ORDER BY visits DESC, signups DESC LIMIT 12`).bind(siteId, since).all<{ ref: string; visits: number; signups: number }>()).results ?? [];
  return rows;
}

export async function call(env: Env, siteId: string, method: 'GET' | 'POST', path: string, payload?: unknown) {
  const site = sites(env).find((s) => s.id === siteId);
  if (!site) return { ok: false, data: { error: `${siteId} is not in SITES` } as any };
  try {
    const res = await siteFetch(env, site, method, path, payload);
    const data = await res.json().catch(() => ({})) as any;
    return { ok: res.ok && data.ok !== false, data: res.ok ? data : { error: data.error ?? `HTTP ${res.status}` } };
  } catch (e) {
    return { ok: false, data: { error: (e as Error).message } };
  }
}

const siteUrl = (env: Env, siteId: string) => sites(env).find((s) => s.id === siteId)?.url ?? '';

export async function marketingScreen(env: Env, siteId: string, note?: string, now = Date.now()) {
  const [s, refs] = await Promise.all([stats(env, siteId), campaigns(env, siteId, now)]);
  const m = (s?.data?.marketing ?? {}) as Marketing;
  const lines = [`📣 <b>${esc(siteId)} marketing</b>`];
  if (s?.at) lines.push(`<i>stats ${s.live ? 'live' : `from ${ago(s.at, now)}`}</i>`);
  if (s?.error) lines.push(`⚠️ <code>${esc(s.error.slice(0, 120))}</code>`);
  lines.push('');

  if (m.signupsByDay?.length) {
    const days = m.signupsByDay;
    lines.push(`👋 Sign-ups, ${days.length} days: <b>${n(days.reduce((a, d) => a + d.n, 0))}</b>`, `<code>${sparkline(days.map((d) => d.n))}</code> ${esc(days[0].date.slice(5))} → ${esc(days.at(-1)!.date.slice(5))}`);
  }
  if (m.activation) lines.push(`🏁 Activation: <b>${n(m.activation.trained30d)}</b> of ${n(m.activation.signedUp30d)} new users (30 days) logged a workout · ${pct(m.activation.trained30d, m.activation.signedUp30d)}`);
  if (m.retention) lines.push(`🔁 Retention: <b>${n(m.retention.returned)}</b> of ${n(m.retention.cohort)} who joined 1–5 weeks ago trained this week · ${pct(m.retention.returned, m.retention.cohort)}`);
  if (m.dormant != null) lines.push(`💤 Dormant: <b>${n(m.dormant)}</b> users trained before but not in the last 14 days`);
  if (m.remindersOn != null) lines.push(`⏰ Daily reminders on: <b>${n(m.remindersOn)}</b>`);
  if (!s?.data?.marketing) lines.push('<i>No marketing numbers from the site yet: deploy its latest version.</i>');

  lines.push('', '🔗 <b>Campaigns</b> (30 days, visits → sign-ups)');
  if (refs.length) for (const r of refs) lines.push(`· <code>${esc(r.ref)}</code>: ${n(r.visits)} → <b>${n(r.signups)}</b>${r.visits ? ` (${pct(r.signups, r.visits)})` : ''}`);
  else lines.push('<i>No tagged visits yet. Make a campaign link and share it.</i>');

  const banner = m.announcement;
  lines.push('', `📢 <b>Site banner</b>: ${banner ? `“${esc(banner.text)}”${banner.url ? `\n${esc(banner.url)}` : ''}` : '<i>none</i>'}`);
  if (note) lines.push('', note);

  const rows: Btn[][] = [[cb('🔗 New campaign link', `mk|ref|${siteId}`)], [cb('📢 Set banner', `mk|bn|${siteId}`)]];
  if (banner) rows[1].push(cb('🧹 Clear banner', `mk|bc|${siteId}`));
  rows.push([cb('🔄 Refresh', `mk|v|${siteId}`), cb('« Back', `m|site:${siteId}`)]);
  return { text: lines.join('\n'), keyboard: { inline_keyboard: rows } };
}


/** Handles an mk|… button. */
export async function onMarketingCallback(env: Env, q: any, parts: string[]) {
  const [, action, siteId] = parts;
  const chat = q.message.chat.id;
  const message = q.message.message_id;
  const answer = (text?: string, alert = false) => tg(env, 'answerCallbackQuery', { callback_query_id: q.id, ...(text ? { text, show_alert: alert } : {}) });
  const show = async (note?: string) => { const s = await marketingScreen(env, siteId, note); await edit(env, chat, message, s.text, s.keyboard); };
  switch (action) {
    case 'v': await answer(); return show();
    case 'ref': await answer(); return ask(env, chat, 'mk:ref', siteId, '🔗 Send a name for the campaign: letters, digits and _ only, e.g. <code>instagram_nov</code>.\nVisits and sign-ups from its link show up under 🔗 Campaigns.');
    case 'bn': await answer(); return ask(env, chat, 'mk:banner', siteId, '📢 Send the banner text, up to 200 characters. Add a link after a bar:\n<code>New: 12-week strength program | https://chth.space/programs</code>');
    case 'bc': {
      const [line] = await setBanners(env, [siteId], { text: '', url: '' });
      await answer(line.startsWith('✅') ? 'Banner cleared' : 'Failed', !line.startsWith('✅'));
      return show();
    }
    default: return answer();
  }
}

/** Typed input for a pending marketing prompt. Returns true when the message was used. */
export async function onMarketingInput(env: Env, msg: any): Promise<boolean> {
  const key = `await:${msg.chat.id}`;
  const raw = await getState(env, key);
  if (!raw) return false;
  const pending = JSON.parse(raw) as { kind: string; id: string; at: number };
  if (!pending.kind.startsWith('mk:')) return false;
  await deleteState(env, key);
  const text = String(msg.text ?? '').trim();
  if (text.startsWith('/') || Date.now() - pending.at > 3600_000) return false;
  const reply = async (note: string) => { const s = await marketingScreen(env, pending.id, note); await send(env, msg.chat.id, s.text, s.keyboard); };

  if (pending.kind === 'mk:ref') {
    if (!REF_RE.test(text)) {
      await send(env, msg.chat.id, '⚠️ Use letters, digits and _ only (up to 40). Tap 🔗 New campaign link to try again.');
      return true;
    }
    const base = siteUrl(env, pending.id);
    await send(env, msg.chat.id, `🔗 <b>Campaign <code>${esc(text)}</code></b>\n\nHome: ${esc(`${base}/?ref=${text}`)}\nPrograms: ${esc(`${base}/programs?ref=${text}`)}\n\nVisits are counted on arrival, and a sign-up within 30 days counts for this campaign.`);
    return true;
  }
  if (pending.kind === 'mk:banner') {
    const [line] = await setBanners(env, [pending.id], parseBanner(text));
    await reply(line.startsWith('✅') ? '✅ Banner saved. It shows on the site within about a minute.' : line);
    return true;
  }
  return false;
}
