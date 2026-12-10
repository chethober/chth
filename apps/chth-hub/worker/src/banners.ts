// 📢 Banners: the strip across the top of a CHTH site, set from here for one site or all of
// them. Each site keeps its own banner (POST /internal/announcement { text, url? }, empty text
// clears it) and shows it within about a minute; the hub remembers what it last set, per site.

import type { Env } from './env';
import { sites } from './env';
import { ask } from './cafe';
import { call } from './marketing';
import { deleteState, getState, setState } from './state';
import { edit, esc, send, tg, type Keyboard } from './telegram';

type Btn = Keyboard['inline_keyboard'][number][number];
const cb = (text: string, data: string): Btn => ({ text, callback_data: data });
export type Banner = { text: string; url: string | null };

/** "text" or "text | https://link". */
export const parseBanner = (input: string) => {
  const [text, url] = input.split('|').map((x) => x.trim());
  return { text: text ?? '', url: url ?? '' };
};

export async function savedBanner(env: Env, siteId: string): Promise<Banner | null> {
  const raw = await getState(env, `banner:${siteId}`);
  return raw ? JSON.parse(raw) as Banner : null;
}

/**
 * Sends a banner (or a clear, with empty text) to each site and remembers it where it worked.
 * Returns one line per site.
 */
export async function setBanners(env: Env, siteIds: string[], payload: { text: string; url: string }) {
  const lines: string[] = [];
  for (const id of siteIds) {
    const r = await call(env, id, 'POST', '/internal/announcement', payload);
    if (r.ok) {
      if (payload.text) await setState(env, `banner:${id}`, JSON.stringify({ text: payload.text, url: payload.url || null }));
      else await deleteState(env, `banner:${id}`);
    }
    lines.push(`${r.ok ? '✅' : '⚠️'} <b>${esc(id)}</b>${r.ok ? '' : `: ${esc(r.data.error ?? 'failed')}`}`);
  }
  return lines;
}

export async function bannersScreen(env: Env, note?: string): Promise<{ text: string; keyboard: Keyboard }> {
  const ids = sites(env).map((s) => s.id);
  const lines = ['📢 <b>Banners</b>', 'A strip across the top of a site, closable by each visitor (it comes back when the text changes).', ''];
  const rows: Btn[][] = [];
  for (const id of ids) {
    const b = await savedBanner(env, id);
    lines.push(`<b>${esc(id)}</b>: ${b ? `“${esc(b.text)}”${b.url ? ` → ${esc(b.url)}` : ''}` : '<i>none</i>'}`);
    rows.push(b ? [cb(`📢 ${id}`, `bn|set|${id}`), cb(`🧹 Clear ${id}`, `bn|clear|${id}`)] : [cb(`📢 ${id}`, `bn|set|${id}`)]);
  }
  if (ids.length > 1) rows.push([cb('📢 All sites', 'bn|set|all'), cb('🧹 Clear all', 'bn|clear|all')]);
  if (note) lines.push('', note);
  rows.push([cb('🔄 Refresh', 'm|bn'), cb('« Menu', 'm|menu')]);
  return { text: lines.join('\n'), keyboard: { inline_keyboard: rows } };
}

const targets = (env: Env, id: string) => (id === 'all' ? sites(env).map((s) => s.id) : [id]);

/** Handles a bn|… button. */
export async function onBannerCallback(env: Env, q: any, parts: string[]) {
  const [, action, id] = parts;
  const chat = q.message.chat.id;
  const answer = (text?: string, alert = false) => tg(env, 'answerCallbackQuery', { callback_query_id: q.id, ...(text ? { text, show_alert: alert } : {}) });
  if (action === 'set') {
    await answer();
    const where = id === 'all' ? 'every site' : id;
    return ask(env, chat, 'bn:set', id, `📢 Banner for <b>${esc(where)}</b>: send the text, up to 200 characters. Add a link after a bar:\n<code>New: 12-week strength program | https://chth.space/programs</code>`);
  }
  if (action === 'clear') {
    const lines = await setBanners(env, targets(env, id), { text: '', url: '' });
    await answer('Cleared');
    const s = await bannersScreen(env, lines.join('\n'));
    return edit(env, chat, q.message.message_id, s.text, s.keyboard);
  }
  return answer();
}

/** Typed input for a pending banner prompt. Returns true when the message was used. */
export async function onBannerInput(env: Env, msg: any): Promise<boolean> {
  const key = `await:${msg.chat.id}`;
  const raw = await getState(env, key);
  if (!raw) return false;
  const pending = JSON.parse(raw) as { kind: string; id: string; at: number };
  if (pending.kind !== 'bn:set') return false;
  await deleteState(env, key);
  const text = String(msg.text ?? '').trim();
  if (text.startsWith('/') || Date.now() - pending.at > 3600_000) return false;
  const lines = await setBanners(env, targets(env, pending.id), parseBanner(text));
  const s = await bannersScreen(env, `${lines.join('\n')}\nSites show it within about a minute.`);
  await send(env, msg.chat.id, s.text, s.keyboard);
  return true;
}
