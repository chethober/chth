import type { Env } from './env';
import { adminIds } from './env';

export type Keyboard = { inline_keyboard: { text: string; callback_data?: string; url?: string }[][] };

export async function tg<T = unknown>(env: Env, method: string, payload: Record<string, unknown>): Promise<T | null> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
    if (!body?.ok) {
      // "message is not modified" is a double tap, not an error.
      if (!String(body?.description ?? '').includes('not modified')) console.warn(`telegram ${method} failed`, body?.description ?? res.status);
      return null;
    }
    return body.result ?? null;
  } catch (e) {
    console.warn(`telegram ${method} failed`, (e as Error).message);
    return null;
  }
}

export const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function send(env: Env, chatId: number, text: string, keyboard?: Keyboard) {
  return tg<{ message_id: number }>(env, 'sendMessage', {
    chat_id: chatId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });
}

export function edit(env: Env, chatId: number, messageId: number, text: string, keyboard?: Keyboard) {
  return tg(env, 'editMessageText', {
    chat_id: chatId, message_id: messageId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });
}

/** Sends to every admin; returns the sent messages as [chat, message id] pairs. */
export async function notifyAdmins(env: Env, text: string, keyboard?: Keyboard): Promise<[number, number][]> {
  const sent: [number, number][] = [];
  for (const id of adminIds(env)) {
    const m = await send(env, id, text, keyboard);
    if (m) sent.push([id, m.message_id]);
  }
  return sent;
}
