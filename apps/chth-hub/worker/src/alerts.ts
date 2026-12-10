// Alerts that fire as events arrive: new shop orders (with buttons), error spikes, failed café
// deploys, and optionally tips and sign-ups. Each can be switched off in 🔔 Alerts.

import type { Env } from './env';
import type { HubEvent } from './ingest';
import { alertOn, getState, setState } from './state';
import { esc, notifyAdmins, type Keyboard } from './telegram';

export const ERROR_SPIKE = 10; // errors from one source within an hour

const money = (value: unknown, currency: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? `${n.toFixed(2)} ${esc(currency ?? '')}`.trim() : '?';
};
const shortId = (id: string) => (id.length > 12 ? `${id.slice(0, 8)}…` : id);

export function orderText(source: string, order: Record<string, unknown>, note?: string) {
  const id = String(order.id ?? '');
  const lines = [
    `🛍 <b>Order</b> <code>${esc(shortId(id))}</code> · ${esc(source)}`,
    `${esc(order.items ?? '?')} item(s) · <b>${money(order.total, order.currency)}</b>`,
    `Status: <b>${esc(order.status ?? 'PENDING')}</b>`,
  ];
  if (order.customer) lines.push(`Customer: ${esc(order.customer)}`);
  if (note) lines.push('', note);
  return lines.join('\n');
}

export function orderKeyboard(source: string, id: string, status: string): Keyboard {
  const b = (text: string, next: string) => ({ text, callback_data: `o|${source}|${id}|${next}` });
  const rows: Keyboard['inline_keyboard'] = [];
  if (status === 'PENDING') rows.push([b('✅ Confirm', 'CONFIRMED')]);
  if (status === 'PENDING' || status === 'CONFIRMED') rows.push([b('📦 Shipped', 'SHIPPED')]);
  if (status === 'SHIPPED') rows.push([b('📬 Delivered', 'DELIVERED')]);
  if (status !== 'CANCELLED' && status !== 'DELIVERED') rows.push([{ text: '❌ Cancel…', callback_data: `oc|${source}|${id}` }]);
  return { inline_keyboard: rows };
}

export async function onEvents(env: Env, events: HubEvent[]) {
  for (const e of events) {
    if (e.type === 'order.created' && typeof e.data.id === 'string' && await alertOn(env, 'orders')) {
      const status = String(e.data.status ?? 'PENDING');
      const sent = await notifyAdmins(env, orderText(e.source, e.data), orderKeyboard(e.source, e.data.id, status));
      // Remember the messages so a button tapped in one admin's chat updates them all.
      await setState(env, `order:${e.source}:${e.data.id}`, JSON.stringify(sent));
    } else if (e.type === 'tip' && await alertOn(env, 'tips')) {
      await notifyAdmins(env, `⭐ <b>Tip</b> in ${esc(e.source)}: ${esc(e.data.stars ?? '?')} Stars`);
    } else if (e.type === 'alert') {
      // A bot asking for attention: an API failing, a payment not credited. Never contents.
      await notifyAdmins(env, `🔔 <b>${esc(e.source)}</b>: ${esc(String(e.data.text ?? '').slice(0, 1500))}`);
    } else if (e.type === 'signup' && await alertOn(env, 'signups')) {
      await notifyAdmins(env, `👋 New sign-up on <b>${esc(e.source)}</b>`);
    } else if (e.type === 'deploy' && e.data.ok === false && await alertOn(env, 'deploys')) {
      await notifyAdmins(env, `☁️ <b>Café deploy failed</b> (${esc(e.data.kind ?? 'deploy')})\n<code>${esc(String(e.data.error ?? '').slice(0, 300))}</code>`);
    }
  }
  const errorSources = [...new Set(events.filter((e) => e.type === 'error').map((e) => e.source))];
  for (const source of errorSources) await checkErrorSpike(env, source);
}

async function checkErrorSpike(env: Env, source: string, now = Date.now()) {
  if (!(await alertOn(env, 'errors'))) return;
  const since = Math.floor(now / 1000) - 3600;
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM events WHERE source = ? AND type = 'error' AND at >= ?")
    .bind(source, since).first<{ n: number }>();
  if ((row?.n ?? 0) < ERROR_SPIKE) return;
  // One alert per source per hour.
  const last = Number(await getState(env, `spike:${source}`) ?? 0);
  if (last > since) return;
  await setState(env, `spike:${source}`, String(Math.floor(now / 1000)));
  const latest = await env.DB.prepare("SELECT data FROM events WHERE source = ? AND type = 'error' ORDER BY at DESC, id DESC LIMIT 1")
    .bind(source).first<{ data: string }>();
  const d = latest ? JSON.parse(latest.data) : {};
  await notifyAdmins(env, `🚨 <b>${esc(source)}</b>: ${row!.n} errors in the last hour.\nLatest: <code>${esc(d.where ?? '')}</code> ${esc(String(d.message ?? '').slice(0, 200))}`,
    { inline_keyboard: [[{ text: '🚨 Errors', callback_data: 'm|errors' }]] });
}
