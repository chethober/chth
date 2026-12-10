// Commands to the bots, and the 🛠 Bot admin screens that send them. Bots can't be called over
// HTTP, so the admin bot messages them directly (Bot-to-Bot Communication Mode). Each command is
// signed with the target bot's own secret, and the bot sends the result back through /ingest as
// an admin.result event. Results go to the admin's chat and are not stored: only { id, cmd, ok }
// reaches the events table (see ingest.ts), so player details never rest in the hub.
// Reviewing reports stays in the bots: it needs message contents, which never leave them.

import { PRODUCTS } from '../../kit/src/products.js';
import { signCommand } from '../../kit/src/hub.js';
import type { Env } from './env';
import { sourceSecrets } from './env';
import type { HubEvent } from './ingest';
import { deleteState, getState, setState } from './state';
import { edit, esc, send, tg, type Keyboard } from './telegram';

export interface BotAction { cmd: string; label: string; ask?: string; confirm?: boolean }

const productLabel = (bot: string, fallback: string) => {
  const p = PRODUCTS.find((x) => x.id === bot);
  return p ? `${p.ico} ${p.name.en}` : fallback;
};

/** Every public bot. Shared read-only commands are listed first; bot-specific actions follow. */
const SHARED_READ: BotAction[] = [
  { cmd: 'stats', label: '📊 Stats' },
  { cmd: 'metrics', label: '📈 Metrics' },
  { cmd: 'version', label: '🏷 Version' },
  { cmd: 'health', label: '🩺 Health' },
];

export const BOT_ADMIN: Record<string, { label: string; actions: BotAction[] }> = {
  chthgamesbot: {
    label: productLabel('chthgamesbot', '🎰 Games'),
    actions: [
      ...SHARED_READ,
      { cmd: 'payments', label: '⭐ Payments', ask: 'Send a player id, or 0 for everyone.' },
      { cmd: 'user', label: '👤 Player', ask: 'Send the player id.' },
      { cmd: 'grant', label: '➕ Grant chips', ask: 'Send <code>id amount</code> (a negative amount removes chips).', confirm: true },
      { cmd: 'setchips', label: '🎯 Set balance', ask: 'Send <code>id amount</code>.', confirm: true },
      { cmd: 'resetdaily', label: '🔁 Reset daily', ask: 'Send the player id.' },
      { cmd: 'ban', label: '🚫 Ban', ask: 'Send the player id.', confirm: true },
      { cmd: 'unban', label: '✅ Unban', ask: 'Send the player id.' },
      { cmd: 'refund', label: '↩️ Refund', ask: 'Send the charge id (see ⭐ Payments).', confirm: true },
      { cmd: 'broadcast', label: '📣 Broadcast', ask: 'Send the message for every player.', confirm: true },
    ],
  },
  chthbrbot: {
    label: productLabel('chthbrbot', '🎭 Anonymous'),
    actions: [
      { cmd: 'dashboard', label: '📊 Dashboard' },
      ...SHARED_READ.filter((a) => a.cmd !== 'stats'),
      { cmd: 'bans', label: '🚫 Bans' },
      { cmd: 'ban', label: '🚫 Ban', ask: 'Send the Telegram user id.', confirm: true },
      { cmd: 'unban', label: '✅ Unban', ask: 'Send the Telegram user id.' },
      { cmd: 'broadcast', label: '📣 Broadcast', ask: 'Send the message for every user (text only).', confirm: true },
    ],
  },
  chsbrbot: {
    label: productLabel('chsbrbot', '🚨 CVE alerts'),
    actions: [
      { cmd: 'dashboard', label: '📊 Dashboard' },
      ...SHARED_READ,
      { cmd: 'history', label: '📋 History' },
      { cmd: 'chats', label: '📢 Groups and channels' },
      { cmd: 'test', label: '🧪 Test alert' },
      { cmd: 'tick', label: '⚡ Run the scheduler' },
      { cmd: 'broadcast', label: '📣 Broadcast', ask: 'Send the message. Start with <code>channel</code> to reach channels only.', confirm: true },
    ],
  },
  chthvpnbot: {
    label: productLabel('chthvpnbot', '🛡 Community VPN'),
    actions: [
      ...SHARED_READ,
      { cmd: 'reports', label: '🚨 Open reports' },
      { cmd: 'tick', label: '⚡ Run health checks' },
      { cmd: 'broadcast', label: '📣 Broadcast', ask: 'Send the message for every user (text only).', confirm: true },
    ],
  },
  chthapibot: {
    label: productLabel('chthapibot', '🧰 Multi-tool'),
    actions: [
      ...SHARED_READ,
      { cmd: 'tick', label: '⚡ Run notifications' },
      { cmd: 'broadcast', label: '📣 Broadcast', ask: 'Send the message for every chat (text only).', confirm: true },
    ],
  },
  chthmusicbot: {
    label: productLabel('chthmusicbot', '🎧 Music sync'),
    actions: [
      ...SHARED_READ,
      { cmd: 'broadcast', label: '📣 Broadcast', ask: 'Send the message for every user (text only).', confirm: true },
    ],
  },
  chththcbot: {
    label: productLabel('chththcbot', '🔐 CHTH ID bot'),
    // Counts only: never who signed in, which accounts exist or what anyone switched on.
    actions: [
      ...SHARED_READ,
      { cmd: 'idping', label: '🔗 Ping CHTH ID' },
      { cmd: 'notifytest', label: '🔔 Send me a test notification' },
    ],
  },
  chthgrambot: {
    label: productLabel('chthgrambot', '🤵 AI secretary'),
    // Stats / metrics / version / health only — never business-message contents.
    actions: [...SHARED_READ],
  },
};

/** Commands that change nothing, which POST /bots/ping may send to check a bot from outside. */
export const READ_ONLY = ['ping', 'stats', 'dashboard', 'metrics', 'version', 'health', 'manifest', 'idping'];

type Btn = Keyboard['inline_keyboard'][number][number];
const cb = (text: string, data: string): Btn => ({ text, callback_data: data });
const key = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);
const actionOf = (bot: string, cmd: string) => BOT_ADMIN[bot]?.actions.find((a) => a.cmd === cmd);

/** Sends one command. `route` is where its result is shown; without it the result is dropped. */
export async function sendCommand(env: Env, bot: string, cmd: string, args: Record<string, unknown> = {}, route?: { chat: number; message: number }) {
  if (!BOT_ADMIN[bot]) return { ok: false, error: `${bot} is not in BOT_ADMIN` };
  const secret = sourceSecrets(env)[bot];
  if (!secret) return { ok: false, error: `no secret for ${bot}` };
  const id = crypto.randomUUID();
  // Stored before sending: the result can arrive before Telegram's reply does.
  if (route) await setState(env, `cmd:${id}`, JSON.stringify({ ...route, bot, cmd }));
  const text = await signCommand(secret, { id, cmd, args });
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: `@${bot}`, text }),
  });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; result?: { message_id: number }; description?: string } | null;
  if (body?.ok) {
    // Remember the signed command message so we can delete it once the result arrives.
    if (body.result?.message_id) await setState(env, `cmdmsg:${id}`, JSON.stringify({ bot, message: body.result.message_id }));
    return { ok: true, id };
  }
  await deleteState(env, `cmd:${id}`);
  return { ok: false, id, error: body?.description ?? `telegram ${res.status}` };
}

export function botAdminScreen(): { text: string; keyboard: Keyboard } {
  const rows = Object.entries(BOT_ADMIN).map(([bot, b]) => [cb(b.label, `m|ba:${bot}`)]);
  return {
    text: '🛠 <b>Bot admin</b>\nPick a bot. Reports are still reviewed inside each bot.',
    keyboard: { inline_keyboard: [...rows, [cb('« Menu', 'm|menu')]] },
  };
}

export function botScreen(bot: string): { text: string; keyboard: Keyboard } {
  const b = BOT_ADMIN[bot];
  if (!b) return botAdminScreen();
  const buttons = b.actions.map((a) => cb(a.label, `bt|c|${bot}|${a.cmd}`));
  const rows: Btn[][] = [];
  for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
  return { text: `${b.label} <b>@${esc(bot)}</b>`, keyboard: { inline_keyboard: [...rows, [cb('« Bots', 'm|ba')]] } };
}

const backTo = (bot: string): Keyboard => ({ inline_keyboard: [[cb('« Back', `m|ba:${bot}`)]] });

async function run(env: Env, chat: number, message: number, bot: string, cmd: string, args: Record<string, unknown>) {
  await edit(env, chat, message, `⏳ Asking @${esc(bot)}…`, backTo(bot));
  const sent = await sendCommand(env, bot, cmd, args, { chat, message });
  if (!sent.ok) await edit(env, chat, message, `⚠️ Couldn't reach @${esc(bot)}: ${esc(sent.error)}`, backTo(bot));
}

/** Asks before running something that can't be taken back. */
async function confirm(env: Env, chat: number, bot: string, action: BotAction, args: Record<string, unknown>) {
  const k = key();
  await setState(env, `btn:${k}`, JSON.stringify({ bot, cmd: action.cmd, args }));
  const detail = typeof args.input === 'string' ? `\n\n<code>${esc(args.input.slice(0, 500))}</code>` : '';
  await send(env, chat, `${action.label} on <b>@${esc(bot)}</b>?${detail}`, {
    inline_keyboard: [[cb('✅ Yes', `bt|x|${k}`), cb('« Cancel', `m|ba:${bot}`)]],
  });
}

/** A bt| button: c runs or starts an action, x runs a stored one (a confirmation or a result's button). */
export async function onBotCallback(env: Env, q: any, parts: string[]) {
  const [, op, a, b] = parts;
  const chat = q.message.chat.id;
  const message = q.message.message_id;
  const done = () => tg(env, 'answerCallbackQuery', { callback_query_id: q.id });
  if (op === 'x') {
    const raw = await getState(env, `btn:${a}`);
    await done();
    if (!raw) return edit(env, chat, message, '⌛️ That button has expired.');
    await deleteState(env, `btn:${a}`);
    const s = JSON.parse(raw) as { bot: string; cmd: string; args: Record<string, unknown> };
    return run(env, chat, message, s.bot, s.cmd, { ...s.args, admin: q.from.id });
  }
  const action = actionOf(a, b);
  await done();
  if (!action) return;
  if (action.ask) {
    await setState(env, `await:${chat}`, JSON.stringify({ kind: `bt:${a}:${b}`, id: a, at: Date.now() }));
    return edit(env, chat, message, `${action.label} on <b>@${esc(a)}</b>\n${action.ask}\n\nAny /command cancels.`, backTo(a));
  }
  if (action.confirm) return confirm(env, chat, a, action, { admin: q.from.id });
  return run(env, chat, message, a, b, { admin: q.from.id });
}

/** The answer to a bot action's question. */
export async function onBotInput(env: Env, msg: any): Promise<boolean> {
  const stateKey = `await:${msg.chat.id}`;
  const raw = await getState(env, stateKey);
  if (!raw) return false;
  const pending = JSON.parse(raw) as { kind: string; at: number };
  if (!pending.kind.startsWith('bt:')) return false;
  await deleteState(env, stateKey);
  const text = String(msg.text ?? '').trim();
  if (text.startsWith('/') || Date.now() - pending.at > 3600_000) return false;
  const [, bot, cmd] = pending.kind.split(':');
  const action = actionOf(bot, cmd);
  if (!action) return false;
  const args = { input: text, admin: msg.from.id };
  if (action.confirm) {
    await confirm(env, msg.chat.id, bot, action, args);
    return true;
  }
  const shown = await send(env, msg.chat.id, `⏳ Asking @${esc(bot)}…`);
  if (shown) await run(env, msg.chat.id, shown.message_id, bot, cmd, args);
  return true;
}

/** Shows an admin.result where its command was started. Only the bot it was sent to can answer.
 *  Cron metrics pulls have no route: their numbers are still stored as snapshots. */
export async function onCommandResult(env: Env, event: HubEvent) {
  const id = String(event.data.id ?? '');
  const result = (event.data.result ?? {}) as {
    text?: unknown; html?: boolean; metrics?: Record<string, unknown>;
    buttons?: { text: string; cmd: string; args?: Record<string, unknown> }[];
  };

  // Metrics answers are stored as snapshots (numbers only) for charts — with or without a route.
  if (event.data.ok && result.metrics && typeof result.metrics === 'object') {
    const clean = Object.fromEntries(Object.entries(result.metrics).filter(([, v]) =>
      typeof v === 'number' || (v && typeof v === 'object' && !Array.isArray(v)
        && Object.values(v as object).every((x) => typeof x === 'number'))));
    if (Object.keys(clean).length) {
      await env.DB.prepare('INSERT OR REPLACE INTO snapshots (source, at, data) VALUES (?, ?, ?)')
        .bind(event.source, event.at, JSON.stringify({ metrics: clean, at: event.at })).run();
      await setState(env, `metrics:${event.source}`, String(event.at));
    }
  }

  const raw = await getState(env, `cmd:${id}`);
  // Delete the signed command message from the bot's chat so it doesn't pile up.
  const cmdMsg = await getState(env, `cmdmsg:${id}`);
  if (cmdMsg) {
    await deleteState(env, `cmdmsg:${id}`);
    try {
      const { message, bot } = JSON.parse(cmdMsg) as { message: number; bot: string };
      await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/deleteMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: `@${bot}`, message_id: message }),
      });
    } catch { /* best-effort */ }
  }
  if (!raw) return;
  const route = JSON.parse(raw) as { chat: number; message: number; bot: string; cmd?: string };
  if (route.bot !== event.source) return;
  await deleteState(env, `cmd:${id}`);

  const body = String(result.text ?? 'Done.');
  const text = event.data.ok ? (result.html ? body : esc(body)) : `⚠️ ${esc(event.data.error ?? 'Failed')}`;
  const rows: Btn[][] = [];
  for (const b of (Array.isArray(result.buttons) ? result.buttons : []).slice(0, 30)) {
    const k = key();
    await setState(env, `btn:${k}`, JSON.stringify({ bot: route.bot, cmd: b.cmd, args: b.args ?? {} }));
    const button = cb(String(b.text), `bt|x|${k}`);
    if (rows.at(-1) && rows.at(-1)!.length < 5) rows.at(-1)!.push(button); else rows.push([button]);
  }
  await edit(env, route.chat, route.message, text, { inline_keyboard: [...rows, ...backTo(route.bot).inline_keyboard] });
}
