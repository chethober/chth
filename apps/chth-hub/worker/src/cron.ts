// Every 15 minutes: pull site stats and post new releases. Once an hour: pull bot metrics.
// Once a day (at DIGEST_HOUR local time): yesterday's digest, the quiet-bot check, and pruning.

import { PRODUCTS } from '../../kit/src/products.js';
import { BOT_ADMIN, sendCommand } from './commands';
import type { Env } from './env';
import { dayStart, localClock, sourceSecrets } from './env';
import { pollReleases } from './releases';
import { summary } from './reports';
import { pullAll } from './sites';
import { alertOn, deleteState, getState, setState } from './state';
import { esc, notifyAdmins } from './telegram';

const QUIET_HOURS = 48;
const METRICS_STALE_HOURS = 3;

export async function quietBots(env: Env, now = Date.now()) {
  const nowS = Math.floor(now / 1000);
  // Bots that reported in the week before the quiet window but nothing since.
  const rows = (await env.DB.prepare(`SELECT source, MAX(at) AS last FROM events WHERE at >= ? GROUP BY source HAVING MAX(at) < ?`)
    .bind(nowS - 9 * 86400, nowS - QUIET_HOURS * 3600).all<{ source: string; last: number }>()).results ?? [];
  const botIds = new Set(PRODUCTS.filter((p) => p.kind === 'bot').map((p) => p.id));
  return rows.filter((r) => botIds.has(r.source));
}

export async function daily(env: Env, now = Date.now()) {
  const { date, hour } = localClock(env, now);
  const digestHour = Number(env.DIGEST_HOUR ?? 9);
  if (hour < digestHour || (await getState(env, 'daily:last')) === date) return false;
  await setState(env, 'daily:last', date);

  if (await alertOn(env, 'digest')) {
    const start = dayStart(env, now, 1);
    const end = dayStart(env, now, 0);
    const text = await summary(env, 1, (start + 3600) * 1000, `📰 <b>Yesterday</b> (${new Date((start + 43200) * 1000).toISOString().slice(0, 10)})`, end);
    await notifyAdmins(env, text, { inline_keyboard: [[{ text: '🧭 Menu', callback_data: 'm|menu' }]] });
  }
  if (await alertOn(env, 'silence')) {
    const quiet = await quietBots(env, now);
    if (quiet.length) {
      await notifyAdmins(env, `💤 <b>No events for ${QUIET_HOURS}h+</b>\n${quiet.map((r) => `• ${esc(r.source)}`).join('\n')}\nIs the bot still deployed? Its hub secret still valid?`);
    }
  }
  const nowS = Math.floor(now / 1000);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM seen WHERE at < ?').bind(nowS - 86400),
    env.DB.prepare('DELETE FROM snapshots WHERE at < ?').bind(nowS - 90 * 86400),
    env.DB.prepare("DELETE FROM events WHERE type = 'error' AND at < ?").bind(nowS - 90 * 86400),
    // Keep the message ids of the latest 500 order alerts.
    env.DB.prepare("DELETE FROM state WHERE key LIKE 'order:%' AND rowid NOT IN (SELECT rowid FROM state WHERE key LIKE 'order:%' ORDER BY rowid DESC LIMIT 500)"),
  ]);
  return true;
}

/** Once an hour: ask every wired bot for metrics (stored as snapshots when the result arrives). */
export async function pullBotMetrics(env: Env, now = Date.now()) {
  const hour = new Date(now).toISOString().slice(0, 13);
  if ((await getState(env, 'metrics:hour')) === hour) return false;
  await setState(env, 'metrics:hour', hour);
  const secrets = sourceSecrets(env);
  for (const bot of Object.keys(BOT_ADMIN)) {
    if (!secrets[bot]) continue;
    await sendCommand(env, bot, 'metrics').catch((e) => console.warn(`metrics ${bot}`, e));
  }
  return true;
}

/** Alert when a bot that has answered metrics before goes quiet for METRICS_STALE_HOURS. */
export async function quietMetrics(env: Env, now = Date.now()) {
  if (!(await alertOn(env, 'metrics'))) return;
  const nowS = Math.floor(now / 1000);
  const staleBefore = nowS - METRICS_STALE_HOURS * 3600;
  for (const bot of Object.keys(BOT_ADMIN)) {
    const last = Number(await getState(env, `metrics:${bot}`) ?? 0);
    if (!last || last >= staleBefore) {
      if (last && await getState(env, `mdown:${bot}`)) {
        await deleteState(env, `mdown:${bot}`);
        await notifyAdmins(env, `✅ <b>${esc(bot)}</b> answers metrics again.`);
      }
      continue;
    }
    if (await getState(env, `mdown:${bot}`)) continue;
    await setState(env, `mdown:${bot}`, String(nowS));
    await notifyAdmins(env, `📡 <b>${esc(bot)}</b> hasn't answered metrics for ${METRICS_STALE_HOURS}h+.\nIs Bot-to-Bot Mode on? Is the bot deployed?`);
  }
}

export async function scheduled(env: Env, now = Date.now()) {
  await pullAll(env, now);
  await pollReleases(env);
  await pullBotMetrics(env, now);
  await quietMetrics(env, now);
  await daily(env, now);
}
