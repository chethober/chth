// The admin bot: buttons first, like the public CHTH bots. Every screen replaces the menu
// message in place. Only ADMIN_IDS can use it; anyone else is told it's private (with their
// id, so the owner can find theirs).

import type { Env } from './env';
import { adminIds, sites } from './env';
import { orderKeyboard, orderText } from './alerts';
import { bots, errors, funnel, site, summary } from './reports';
import { barsPayload, errorsByDay, fleetPayload, newUsersByDay, tipsByDay } from './charts';
import { ORDER_STATUSES, latestSnapshot, pullAll, setOrderStatus, type OrderStatus } from './sites';
import { ALERTS, alertOn, getState, setState, toggleAlert, type AlertName } from './state';
import { edit, esc, send, tg, type Keyboard } from './telegram';
import { cafeAdminRows, onCafeCallback, onCafeInput } from './cafe';
import { marketingScreen, onMarketingCallback, onMarketingInput } from './marketing';
import { botAdminScreen, botScreen, onBotCallback, onBotInput } from './commands';
import { bannersScreen, onBannerCallback, onBannerInput } from './banners';
import { onIdeaCallback } from './ideas';
import { editWidgetData, sendWidget } from './widgets/index';

type Btn = Keyboard['inline_keyboard'][number][number];
const cb = (text: string, data: string): Btn => ({ text, callback_data: data });

const SITE_ICONS: Record<string, string> = { shop: '🛍 Shop', gym: '🏋️ Gym', cafe: '☕ Café' };

function siteIds(env: Env) {
  const configured = sites(env).map((s) => s.id);
  return [...new Set([...configured, 'shop', 'gym', 'cafe'])];
}

export function menuKeyboard(_env: Env): Keyboard {
  return {
    inline_keyboard: [
      [cb('📊 Today', 'm|today'), cb('📅 Week', 'm|week'), cb('🗓 Month', 'm|month')],
      [cb('🚀 App', 'm|site:app'), cb('📣 Ad', 'm|site:ad'), cb('🤖 Bots', 'm|bots')],
      [cb('🚨 Errors', 'm|errors'), cb('📋 Reports', 'm|reports'), cb('📢 Banners', 'm|bn')],
    ],
  };
}

const nav = (screen: string, extra: Btn[][] = []): Keyboard => ({
  inline_keyboard: [...extra, [cb('🔄 Refresh', `m|${screen}`), cb('« Menu', 'm|menu')]],
});

const MENU_TEXT = '🧭 <b>CHTH hub</b>\nEvery CHTH site and bot in one place. Pick a screen:';

async function alertsScreen(env: Env) {
  const rows: Btn[][] = [];
  for (const name of Object.keys(ALERTS) as AlertName[]) {
    rows.push([cb(`${(await alertOn(env, name)) ? '🟢' : '⚪️'} ${ALERTS[name].label}`, `a|${name}`)]);
  }
  return { text: '🔔 <b>Alerts</b>\nTap to switch one on or off.', keyboard: nav('alerts', rows) };
}

const chartBtn = (kind: string): Btn[] => [cb('📈 Chart', `ch|${kind}`)];

/** The text and buttons for a screen id (today, week, month, bots, reports, errors, alerts, site:<id>). */
export async function screen(env: Env, id: string): Promise<{ text: string; keyboard: Keyboard }> {
  switch (id) {
    case 'today': return { text: await summary(env, 1), keyboard: nav(id, [chartBtn('users')]) };
    case 'week': return { text: await summary(env, 7), keyboard: nav(id, [chartBtn('users')]) };
    case 'month': return { text: await summary(env, 30), keyboard: nav(id, [chartBtn('users')]) };
    case 'bots': return { text: await bots(env), keyboard: nav(id, [chartBtn('fleet')]) };
    case 'funnel':
    case 'reports': return { text: await funnel(env), keyboard: nav(id, [[cb('🔔 Alerts', 'm|alerts'), cb('🛠 Bot admin', 'm|ba')]]) };
    case 'errors': return { text: await errors(env), keyboard: nav(id, [chartBtn('errors')]) };
    case 'alerts': return alertsScreen(env);
    case 'mk:gym': return marketingScreen(env, 'gym');
    case 'ba': return botAdminScreen();
    case 'bn': return bannersScreen(env);
    default: {
      if (id.startsWith('ba:')) return botScreen(id.slice(3));
      if (id.startsWith('site:')) {
        const siteId = id.slice(5);
        const { text, openOrders } = await site(env, siteId);
        const orderRows = openOrders.slice(0, 6).map((o) => [cb(
          `🛍 ${String(o.id).slice(0, 8)} · ${Number(o.total ?? 0).toFixed(2)} ${o.currency ?? ''} · ${o.status ?? ''}`.trim(),
          `os|${siteId}|${o.id}`)]);
        if (openOrders.length) orderRows.unshift([cb(`Open orders (${openOrders.length})`, 'noop')]);
        const pull = sites(env).some((s) => s.id === siteId) ? [[cb('⬇️ Pull stats now', `p|${siteId}`)]] : [];
        const admin = siteId === 'cafe' && sites(env).some((s) => s.id === 'cafe') ? cafeAdminRows() : [];
        const hasMarketing = siteId === 'gym' || Boolean((await latestSnapshot(env, siteId))?.data?.marketing);
        const marketing = hasMarketing && sites(env).some((s) => s.id === siteId) ? [[cb('📣 Marketing', `mk|v|${siteId}`)]] : [];
        return { text, keyboard: nav(id, [...admin, ...marketing, ...orderRows, ...pull]) };
      }
      return { text: MENU_TEXT, keyboard: menuKeyboard(env) };
    }
  }
}

const COMMANDS: Record<string, string> = {
  '/start': 'menu', '/menu': 'menu',
  '/today': 'today', '/week': 'week', '/month': 'month',
  '/app': 'site:app', '/ad': 'site:ad', '/bots': 'bots',
  '/errors': 'errors', '/reports': 'reports', '/banners': 'bn',
  '/banner': 'bn', '/funnel': 'funnel', '/alerts': 'alerts', '/botadmin': 'ba', '/charts': 'charts', '/marketing': 'mk:gym',
};

export const BOT_COMMANDS = [
  { command: 'today', description: 'Today across every product' },
  { command: 'week', description: 'The last 7 days' },
  { command: 'month', description: 'The last 30 days' },
  { command: 'app', description: 'CHTH App control plane & tenants' },
  { command: 'ad', description: 'CHTH Ad network stats' },
  { command: 'bots', description: 'Every bot: users, groups, tips, errors' },
  { command: 'errors', description: 'Latest errors' },
  { command: 'reports', description: 'Funnel, alerts & operations reports' },
  { command: 'banners', description: 'Site-wide and product banners' },
  { command: 'menu', description: 'All screens' },
];

/** Builds and sends (or edits) a chart widget for the given kind. Falls back to text. */
async function showChart(env: Env, chat: number, kind: string, messageId?: number) {
  const keyboard: Keyboard = {
    inline_keyboard: [
      [cb('👥 Users', 'ch|users'), cb('🤖 Fleet', 'ch|fleet'), cb('🚨 Errors', 'ch|errors')],
      [cb('⭐ Tips', 'ch|tips'), cb('🔄 Refresh', `ch|${kind}`), cb('« Menu', 'm|menu')],
    ],
  };
  let data: Record<string, unknown> | null = null;
  let widgetKind: 'bars' | 'fleet' = 'bars';
  if (kind === 'fleet') {
    widgetKind = 'fleet';
    data = await fleetPayload(env);
  } else if (kind === 'errors') {
    data = barsPayload('errors', await errorsByDay(env, 14));
  } else if (kind === 'tips') {
    data = barsPayload('tips', await tipsByDay(env, 14));
  } else {
    data = barsPayload('users', await newUsersByDay(env, 14));
  }
  if (data && messageId) {
    const edited = await editWidgetData(env, chat, messageId, data, keyboard);
    if (edited) return;
  }
  if (data) {
    const sent = await sendWidget(env, chat, widgetKind, data, keyboard, kind === 'fleet' ? 480 : 420);
    if (sent) return;
  }
  // Fallback: text summary with a sparkline hint.
  const fallback = kind === 'fleet' ? await bots(env)
    : kind === 'errors' ? await errors(env)
    : await summary(env, 7);
  await send(env, chat, `${fallback}\n\n<i>Widget charts need Bot API 10.4; showing text for now.</i>`, keyboard);
}

async function answer(env: Env, id: string, text?: string, alert = false) {
  await tg(env, 'answerCallbackQuery', { callback_query_id: id, ...(text ? { text, show_alert: alert } : {}) });
}

async function orderAction(env: Env, q: any, source: string, orderId: string, status: OrderStatus) {
  const result = await setOrderStatus(env, source, orderId, status);
  if (!result.ok) return answer(env, q.id, `Couldn't update the order: ${result.error}`, true);
  await answer(env, q.id, `Order ${status.toLowerCase()}`);
  const order = { id: orderId, status, ...(result.order ?? {}) } as Record<string, unknown>;
  const text = orderText(source, order, `✔️ Set to ${status} by ${esc(q.from.first_name ?? q.from.id)}`);
  const keyboard = orderKeyboard(source, orderId, String(order.status));
  const key = `order:${source}:${orderId}`;
  const stored: [number, number][] = JSON.parse(await getState(env, key) ?? '[]');
  const here: [number, number] = [q.message.chat.id, q.message.message_id];
  const targets = stored.some(([c, m]) => c === here[0] && m === here[1]) ? stored : [...stored, here];
  for (const [chat, message] of targets) await edit(env, chat, message, text, keyboard);
}

async function showOrder(env: Env, q: any, source: string, orderId: string) {
  const snap = await latestSnapshot(env, source);
  const order = (snap?.data?.openOrders as any[] | undefined)?.find((o) => String(o.id) === orderId) ?? { id: orderId };
  await answer(env, q.id);
  const keyboard = orderKeyboard(source, orderId, String(order.status ?? 'PENDING'));
  keyboard.inline_keyboard.push([cb('« Back', `m|site:${source}`)]);
  await edit(env, q.message.chat.id, q.message.message_id, orderText(source, order), keyboard);
}

export async function handleUpdate(env: Env, update: any) {
  const admins = adminIds(env);
  const msg = update.message;
  const q = update.callback_query;
  const from = msg?.from ?? q?.from;
  if (!from) return;
  if (!admins.includes(from.id)) {
    if (msg?.chat?.type === 'private') await send(env, msg.chat.id, `🔒 This is a private bot.\nYour Telegram id is <code>${from.id}</code>.`);
    if (q) await answer(env, q.id, 'Not allowed', true);
    return;
  }

  if (msg?.text) {
    // An answer to a café prompt (new name, notice, delete confirmation).
    if (await onBotInput(env, msg)) return;
    if (await onMarketingInput(env, msg)) return;
    if (await onBannerInput(env, msg)) return;
    if (await onCafeInput(env, msg)) return;
    const command = String(msg.text).split(/[\s@]/)[0].toLowerCase();
    if (command === '/charts') {
      await showChart(env, msg.chat.id, 'users');
      return;
    }
    const id = COMMANDS[command] ?? 'menu';
    const s = await screen(env, id);
    await send(env, msg.chat.id, s.text, s.keyboard);
    return;
  }

  if (!q?.data || !q.message) return;
  const [kind, a, b, c] = String(q.data).split('|');
  const chat = q.message.chat.id;
  const message = q.message.message_id;
  if (kind === 'ch') {
    await answer(env, q.id);
    // Refreshing a widget edits it in place; switching kind sends a new one (different HTML).
    const isWidget = Boolean(q.message?.widget);
    if (isWidget && a) await showChart(env, chat, a, message);
    else if (a) await showChart(env, chat, a);
  } else if (kind === 'id') {
    await onIdeaCallback(env, q, String(q.data).split('|'));
  } else if (kind === 'bt') {
    await onBotCallback(env, q, String(q.data).split('|'));
  } else if (kind === 'bn') {
    await onBannerCallback(env, q, String(q.data).split('|'));
  } else if (kind === 'mk') {
    await onMarketingCallback(env, q, String(q.data).split('|'));
  } else if (kind === 'ca') {
    await onCafeCallback(env, q, String(q.data).split('|'));
  } else if (kind === 'm') {
    await answer(env, q.id);
    const s = await screen(env, a);
    await edit(env, chat, message, s.text, s.keyboard);
  } else if (kind === 'a' && a in ALERTS) {
    await toggleAlert(env, a as AlertName);
    await answer(env, q.id, `${ALERTS[a as AlertName].label}: ${(await alertOn(env, a as AlertName)) ? 'on' : 'off'}`);
    const s = await alertsScreen(env);
    await edit(env, chat, message, s.text, s.keyboard);
  } else if (kind === 'p') {
    await answer(env, q.id, 'Pulling…');
    await pullAll(env);
    const s = await screen(env, `site:${a}`);
    await edit(env, chat, message, s.text, s.keyboard);
  } else if (kind === 'os') {
    await showOrder(env, q, a, b);
  } else if (kind === 'oc') {
    // Cancelling can't be undone from here, so it takes a second tap.
    await answer(env, q.id);
    await tg(env, 'editMessageReplyMarkup', {
      chat_id: chat, message_id: message,
      reply_markup: { inline_keyboard: [[cb('❌ Yes, cancel the order', `o|${a}|${b}|CANCELLED`)], [cb('« Keep it', `os|${a}|${b}`)]] },
    });
  } else if (kind === 'o' && (ORDER_STATUSES as readonly string[]).includes(c)) {
    await orderAction(env, q, a, b, c as OrderStatus);
  } else {
    await answer(env, q.id);
  }
}

/** POST /setup: registers the webhook and the command menu for admins. */
export async function setup(env: Env, origin: string) {
  const webhook = await tg(env, 'setWebhook', {
    url: `${origin}/telegram/webhook`, secret_token: env.TELEGRAM_WEBHOOK_SECRET,
    allowed_updates: ['message', 'callback_query'], drop_pending_updates: true,
  });
  await tg(env, 'setMyCommands', { commands: [] });
  // The menu button opens the command list, not a Mini App, for everyone and per admin chat.
  await tg(env, 'setChatMenuButton', { menu_button: { type: 'commands' } });
  for (const id of adminIds(env)) {
    await tg(env, 'setMyCommands', { commands: BOT_COMMANDS, scope: { type: 'chat', chat_id: id } });
    await tg(env, 'setChatMenuButton', { chat_id: id, menu_button: { type: 'commands' } });
  }
  await setState(env, 'setup:at', String(Math.floor(Date.now() / 1000)));
  return { webhook: webhook !== null, admins: adminIds(env).length };
}
