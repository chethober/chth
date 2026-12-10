// Telegram message widgets for hub charts. Same sendWidget contract as the public bots.
// Private chats only; falls back to text when widgets are unavailable.

import type { Env } from '../env';
import { tg, type Keyboard } from '../telegram';
import bars from './bars';
import fleet from './fleet';

export type WidgetKind = 'bars' | 'fleet';

export const TEMPLATES: Record<WidgetKind, string> = { bars, fleet };

const MAX_DATA = 1024;

let disabled = false;
export const widgetsOn = () => !disabled;

export function bytes(s: string) {
  return new TextEncoder().encode(s).length;
}

/** Packs values to n base36 points (1 char each) for sparklines inside a 1 KB payload. */
export function pack(values: number[], n = 14, k = 1): string | null {
  const src = values.filter((x) => Number.isFinite(x));
  if (src.length < 2) return null;
  const pts: number[] = [];
  for (let i = 0; i < n; i++) pts.push(src[Math.round((i * (src.length - 1)) / (n - 1))]!);
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const max = 36 ** k - 1;
  return pts.map((x) => Math.round(((x - lo) / (hi - lo || 1)) * max).toString(36).padStart(k, '0')).join('');
}

export function fit(build: (level: number) => Record<string, unknown> | null): Record<string, unknown> | null {
  for (let level = 0; level < 16; level++) {
    const data = build(level);
    if (!data) break;
    if (bytes(JSON.stringify(data)) <= MAX_DATA) return data;
  }
  return null;
}

function isUnsupported(description?: string) {
  return /method not found|not supported|WIDGET.*(DISABLED|NOT_ALLOWED)/i.test(description ?? '');
}

export async function sendWidget(
  env: Env,
  chatId: number,
  kind: WidgetKind,
  data: Record<string, unknown>,
  keyboard?: Keyboard,
  height = 420,
): Promise<{ message_id: number } | null> {
  if (disabled || !TEMPLATES[kind] || chatId <= 0) return null;
  const json = JSON.stringify(data);
  if (bytes(json) > MAX_DATA) {
    console.warn(`widget ${kind}: payload over ${MAX_DATA} bytes`);
    return null;
  }
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendWidget`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      html: TEMPLATES[kind],
      height,
      chat_data: json,
      ...(keyboard ? { reply_markup: keyboard } : {}),
    }),
  });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; result?: { message_id: number }; description?: string } | null;
  if (body?.ok && body.result) return body.result;
  if (isUnsupported(body?.description)) disabled = true;
  console.warn(`sendWidget ${kind} failed`, body?.description ?? res.status);
  return null;
}

export async function editWidgetData(
  env: Env,
  chatId: number,
  messageId: number,
  data: Record<string, unknown>,
  keyboard?: Keyboard,
) {
  const json = JSON.stringify(data);
  if (bytes(json) > MAX_DATA) return false;
  await tg(env, 'editMessageWidgetData', { chat_id: chatId, message_id: messageId, chat_data: json });
  if (keyboard) await tg(env, 'editMessageReplyMarkup', { chat_id: chatId, message_id: messageId, reply_markup: keyboard });
  return true;
}
