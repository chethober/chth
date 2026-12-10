// The café platform admin (what admin.chth.cafe used to be), as admin-bot screens. Everything
// goes through the control plane's signed /internal/* API. Typed input (a new name, a notice,
// the Worker name to confirm a delete) is asked with a reply prompt and kept in state until
// the admin answers or sends a command.

import type { Env } from './env';
import { sites } from './env';
import { siteFetch } from './sites';
import { deleteState, getState, setState } from './state';
import { edit, esc, send, tg, type Keyboard } from './telegram';

type Btn = Keyboard['inline_keyboard'][number][number];
const cb = (text: string, data: string): Btn => ({ text, callback_data: data });
const PAGE = 8;

type Cafe = {
  id: string; name: string; worker: string; status: string; version: string | null; url: string | null;
  customDomain: string | null; lastError: string | null; ownerId: string; reachable: boolean; notice: 'global' | 'none' | 'custom';
};
type Account = { id: string; name: string; method: string | null; connectedAt: string; cafes: Cafe[] };

async function call(env: Env, method: 'GET' | 'POST', path: string, payload?: unknown): Promise<{ ok: boolean; status: number; data: any }> {
  const site = sites(env).find((s) => s.id === 'cafe');
  if (!site) return { ok: false, status: 0, data: { error: 'cafe is not in SITES' } };
  try {
    const res = await siteFetch(env, site, method, path, payload);
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok && (data as any).ok !== false, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { error: (e as Error).message } };
  }
}

const back = (data: string, label = '« Back'): Btn[] => [cb(label, data)];
const statusIcon = (c: Cafe) => (c.status === 'live' ? '🟢' : c.status === 'failed' ? '🔴' : '🟡');
const failText = (r: { status: number; data: any }) => `⚠️ ${esc(r.data?.error ?? `HTTP ${r.status}`)}`;

/** Buttons added to the ☕ Café screen. */
export const cafeAdminRows = (): Btn[][] => [[cb('☕ Cafés', 'ca|list|0'), cb('👤 Accounts', 'ca|accs|0')], [cb('📢 Notice line', 'ca|gn')]];

async function listScreen(env: Env, page: number) {
  const r = await call(env, 'GET', '/internal/cafes');
  if (!r.ok) return { text: failText(r), keyboard: { inline_keyboard: [back('m|site:cafe')] } };
  const cafes: Cafe[] = (r.data.accounts as Account[]).flatMap((a) => a.cafes);
  const latest = r.data.latest as string | null;
  const slice = cafes.slice(page * PAGE, page * PAGE + PAGE);
  const lines = [`☕ <b>Cafés</b> (${cafes.length}) · latest release <code>${esc(latest ?? '?')}</code>`, ''];
  if (!cafes.length) lines.push('<i>No cafés on the platform yet.</i>');
  for (const c of slice) lines.push(`${statusIcon(c)} <b>${esc(c.name)}</b> · ${esc(c.version ?? 'not deployed')}${latest && c.version && c.version !== latest ? ' ⬆️' : ''}`);
  const rows: Btn[][] = slice.map((c) => [cb(`${statusIcon(c)} ${c.name}`.slice(0, 60), `ca|c|${c.id}`)]);
  const pager: Btn[] = [];
  if (page > 0) pager.push(cb('‹ Prev', `ca|list|${page - 1}`));
  if ((page + 1) * PAGE < cafes.length) pager.push(cb('Next ›', `ca|list|${page + 1}`));
  if (pager.length) rows.push(pager);
  rows.push(back('m|site:cafe', '« Café'));
  return { text: lines.join('\n'), keyboard: { inline_keyboard: rows } };
}

async function cafeScreen(env: Env, id: string, note?: string) {
  const r = await call(env, 'GET', `/internal/cafes/${id}`);
  if (!r.ok) return { text: failText(r), keyboard: { inline_keyboard: [back('ca|list|0', '« Cafés')] } };
  const c = r.data.cafe as Cafe & { ownerName: string | null; customNotice: { text: string; url: string | null } | null };
  const latest = r.data.latest as string | null;
  const lines = [
    `${statusIcon(c)} <b>${esc(c.name)}</b>`,
    `Worker: <code>${esc(c.worker)}</code>`,
    `Version: <code>${esc(c.version ?? 'not deployed')}</code>${latest && c.version !== latest ? ` → latest <code>${esc(latest)}</code>` : ' (latest)'}`,
    c.url ? `URL: ${esc(c.customDomain ? `https://${c.customDomain}` : c.url)}` : '',
    `Owner: ${esc(c.ownerName ?? 'disconnected account')}${c.reachable ? '' : ' · ⚠️ saved access doesn’t reach this café'}`,
    `Notice: ${c.notice === 'global' ? 'platform line' : c.notice === 'none' ? 'none' : `own: “${esc(c.customNotice?.text ?? '')}”`}`,
    c.lastError ? `Last error: <code>${esc(c.lastError.slice(0, 200))}</code>` : '',
  ].filter(Boolean);
  const history = (r.data.history as { action: string; detail: string; created_at: string }[]).slice(0, 5);
  if (history.length) lines.push('', '<b>Recent</b>', ...history.map((h) => `· ${esc(h.created_at.slice(0, 16).replace('T', ' '))} ${esc(h.action)} ${esc(h.detail.slice(0, 60))}`));
  if (note) lines.push('', note);
  const rows: Btn[][] = [];
  if (c.reachable) rows.push([cb(latest && c.version !== latest ? `⬆️ Update to ${latest}` : '🔁 Redeploy', `ca|up|${id}`)]);
  rows.push([cb('✏️ Rename', `ca|rn|${id}`), cb('📢 Notice', `ca|nt|${id}`)]);
  rows.push([cb('🗑 Remove from platform', `ca|fg?|${id}`)]);
  if (c.reachable) rows.push([cb('💥 Delete from Cloudflare…', `ca|del|${id}`)]);
  rows.push([cb('👤 Owner', `ca|a|${c.ownerId}`), ...back('ca|list|0', '« Cafés')]);
  return { text: lines.join('\n'), keyboard: { inline_keyboard: rows } };
}

async function accountsScreen(env: Env, page: number) {
  const r = await call(env, 'GET', '/internal/cafes');
  if (!r.ok) return { text: failText(r), keyboard: { inline_keyboard: [back('m|site:cafe')] } };
  const accounts = r.data.accounts as Account[];
  const slice = accounts.slice(page * PAGE, page * PAGE + PAGE);
  const lines = [`👤 <b>Accounts</b> (${accounts.length})`, '', ...slice.map((a) => `· <b>${esc(a.name)}</b> · ${a.cafes.length} café(s)${a.method ? ` · ${esc(a.method)}` : ''}`)];
  if (!accounts.length) lines.push('<i>No connected accounts.</i>');
  const rows: Btn[][] = slice.map((a) => [cb(`${a.name} (${a.cafes.length})`.slice(0, 60), `ca|a|${a.id}`)]);
  const pager: Btn[] = [];
  if (page > 0) pager.push(cb('‹ Prev', `ca|accs|${page - 1}`));
  if ((page + 1) * PAGE < accounts.length) pager.push(cb('Next ›', `ca|accs|${page + 1}`));
  if (pager.length) rows.push(pager);
  rows.push(back('m|site:cafe', '« Café'));
  return { text: lines.join('\n'), keyboard: { inline_keyboard: rows } };
}

async function accountScreen(env: Env, id: string) {
  const r = await call(env, 'GET', '/internal/cafes');
  const account = r.ok ? (r.data.accounts as Account[]).find((a) => a.id === id) : undefined;
  if (!account) return { text: r.ok ? 'That account is gone.' : failText(r), keyboard: { inline_keyboard: [back('ca|accs|0', '« Accounts')] } };
  const lines = [
    `👤 <b>${esc(account.name)}</b>`,
    `Cloudflare account <code>${esc(account.id)}</code>`,
    account.method ? `Connected with ${esc(account.method)} since ${esc(account.connectedAt.slice(0, 10))}` : 'Disconnected: its cafés are still listed',
    '', ...account.cafes.map((c) => `${statusIcon(c)} ${esc(c.name)} · ${esc(c.version ?? '—')}`),
  ];
  const rows: Btn[][] = account.cafes.slice(0, PAGE).map((c) => [cb(`${statusIcon(c)} ${c.name}`.slice(0, 60), `ca|c|${c.id}`)]);
  rows.push([cb('🚫 Remove account…', `ca|ar?|${id}`)]);
  rows.push(back('ca|accs|0', '« Accounts'));
  return { text: lines.join('\n'), keyboard: { inline_keyboard: rows } };
}

async function globalNoticeScreen(env: Env, note?: string) {
  const r = await call(env, 'GET', '/internal/cafes');
  if (!r.ok) return { text: failText(r), keyboard: { inline_keyboard: [back('m|site:cafe')] } };
  const n = r.data.notice as { text: string; url: string | null } | null;
  const lines = ['📢 <b>Notice line</b>', 'Shown at the top of every café’s admin and panel, unless a café has its own or none.', '',
    n ? `Now: “${esc(n.text)}”${n.url ? `\n${esc(n.url)}` : ''}` : '<i>No platform notice.</i>'];
  if (note) lines.push('', note);
  const rows: Btn[][] = [[cb('✏️ Set', 'ca|gns')]];
  if (n) rows[0].push(cb('🧹 Clear', 'ca|gnc'));
  rows.push(back('m|site:cafe', '« Café'));
  return { text: lines.join('\n'), keyboard: { inline_keyboard: rows } };
}

/** Asks for typed input with a reply prompt, remembering what it's for. */
export async function ask(env: Env, chat: number, kind: string, id: string, prompt: string) {
  await setState(env, `await:${chat}`, JSON.stringify({ kind, id, at: Date.now() }));
  await tg(env, 'sendMessage', { chat_id: chat, text: prompt, parse_mode: 'HTML', reply_markup: { force_reply: true, input_field_placeholder: 'Type here, or /menu to cancel' } });
}

/** "text" or "text | https://link". */
const parseNotice = (input: string) => {
  const [text, url] = input.split('|').map((s) => s.trim());
  return { text: text ?? '', url: url ?? '' };
};

/** Handles a ca|… button. */
export async function onCafeCallback(env: Env, q: any, parts: string[]) {
  const [, action, id, extra] = parts;
  const chat = q.message.chat.id;
  const message = q.message.message_id;
  const show = async (s: { text: string; keyboard: Keyboard }) => edit(env, chat, message, s.text, s.keyboard);
  const answer = (text?: string, alert = false) => tg(env, 'answerCallbackQuery', { callback_query_id: q.id, ...(text ? { text, show_alert: alert } : {}) });

  switch (action) {
    case 'list': await answer(); return show(await listScreen(env, Number(id) || 0));
    case 'accs': await answer(); return show(await accountsScreen(env, Number(id) || 0));
    case 'c': await answer(); return show(await cafeScreen(env, id));
    case 'a': await answer(); return show(await accountScreen(env, id));
    case 'gn': await answer(); return show(await globalNoticeScreen(env));
    case 'gns': await answer(); return ask(env, chat, 'gnotice', '', '📢 Send the platform notice line, up to 200 characters. Add a link after a bar:\n<code>New: online ordering | https://chth.cafe</code>');
    case 'gnc': {
      const r = await call(env, 'POST', '/internal/notice', { text: '' });
      await answer(r.ok ? 'Notice cleared' : r.data?.error ?? 'Failed', !r.ok);
      return show(await globalNoticeScreen(env));
    }
    case 'up': {
      await answer('Deploying… this can take up to a minute');
      const r = await call(env, 'POST', `/internal/cafes/${id}/deploy`);
      return show(await cafeScreen(env, id, r.ok ? `✅ Deployed <code>${esc(r.data.version)}</code>.` : failText(r)));
    }
    case 'rn': await answer(); return ask(env, chat, 'rename', id, '✏️ Send the café’s new name (up to 100 characters).');
    case 'nt': {
      await answer();
      return edit(env, chat, message, '📢 <b>Which notice should this café show?</b>', { inline_keyboard: [
        [cb('🌐 The platform line', `ca|nm|${id}|global`)], [cb('🙈 None', `ca|nm|${id}|none`)], [cb('✏️ Its own…', `ca|nc|${id}`)], back(`ca|c|${id}`),
      ] });
    }
    case 'nm': {
      const r = await call(env, 'POST', `/internal/cafes/${id}/notice`, { mode: extra });
      await answer(r.ok ? 'Saved' : r.data?.error ?? 'Failed', !r.ok);
      return show(await cafeScreen(env, id));
    }
    case 'nc': await answer(); return ask(env, chat, 'notice', id, '📢 Send this café’s own notice line. Add a link after a bar:\n<code>Live music Friday | https://example.com</code>');
    case 'fg?': {
      await answer();
      return edit(env, chat, message, '🗑 <b>Remove this café from the platform?</b>\nIt keeps running in its owner’s Cloudflare account; it just leaves the platform and stops getting updates from here.', { inline_keyboard: [
        [cb('🗑 Yes, remove it', `ca|fg|${id}`)], back(`ca|c|${id}`, '« Keep it'),
      ] });
    }
    case 'fg': {
      const r = await call(env, 'POST', `/internal/cafes/${id}/forget`);
      await answer(r.ok ? 'Removed from the platform' : r.data?.error ?? 'Failed', !r.ok);
      return show(r.ok ? await listScreen(env, 0) : await cafeScreen(env, id, failText(r)));
    }
    case 'del': {
      await answer();
      const r = await call(env, 'GET', `/internal/cafes/${id}`);
      const worker = r.ok ? r.data.cafe.worker : '?';
      return ask(env, chat, 'delete', id, `💥 <b>This deletes the café’s Worker, database and storage from its owner’s Cloudflare account.</b> Its orders, menu and staff are gone for good.\n\nTo confirm, send its Worker name: <code>${esc(worker)}</code>\nSend /menu to cancel.`);
    }
    case 'ar?': {
      await answer();
      return edit(env, chat, message, '🚫 <b>Remove this account from the platform?</b>\nIts Cloudflare access is revoked, it’s signed out everywhere and its cafés leave the platform. The cafés keep running in its account.', { inline_keyboard: [
        [cb('🚫 Yes, remove the account', `ca|ar|${id}`)], back(`ca|a|${id}`, '« Keep it'),
      ] });
    }
    case 'ar': {
      const r = await call(env, 'POST', `/internal/accounts/${id}/remove`);
      await answer(r.ok ? 'Account removed' : r.data?.error ?? 'Failed', !r.ok);
      return show(r.ok ? await accountsScreen(env, 0) : await accountScreen(env, id));
    }
    default: return answer();
  }
}

/**
 * Typed input for a pending café action. Returns true when the message was used. A command
 * (anything starting with /) cancels the pending action and is handled as usual.
 */
export async function onCafeInput(env: Env, msg: any): Promise<boolean> {
  const key = `await:${msg.chat.id}`;
  const raw = await getState(env, key);
  if (!raw) return false;
  await deleteState(env, key);
  const pending = JSON.parse(raw) as { kind: string; id: string; at: number };
  const text = String(msg.text ?? '').trim();
  // Stale prompts (over an hour) and commands cancel.
  if (text.startsWith('/') || Date.now() - pending.at > 3600_000) return false;
  const reply = async (s: { text: string; keyboard: Keyboard }) => { await send(env, msg.chat.id, s.text, s.keyboard); };

  if (pending.kind === 'rename') {
    const r = await call(env, 'POST', `/internal/cafes/${pending.id}/rename`, { name: text });
    await reply(await cafeScreen(env, pending.id, r.ok ? '✅ Renamed.' : failText(r)));
  } else if (pending.kind === 'notice') {
    const r = await call(env, 'POST', `/internal/cafes/${pending.id}/notice`, { mode: 'custom', ...parseNotice(text) });
    await reply(await cafeScreen(env, pending.id, r.ok ? '✅ Notice saved. Cafés show it within about a minute.' : failText(r)));
  } else if (pending.kind === 'gnotice') {
    const r = await call(env, 'POST', '/internal/notice', parseNotice(text));
    await reply(await globalNoticeScreen(env, r.ok ? '✅ Saved. Cafés show it within about a minute.' : failText(r)));
  } else if (pending.kind === 'delete') {
    await send(env, msg.chat.id, '💥 Deleting…');
    const r = await call(env, 'POST', `/internal/cafes/${pending.id}/delete`, { confirm: text });
    if (r.ok) { const list = await listScreen(env, 0); await reply({ ...list, text: `✅ Deleted from Cloudflare.\n\n${list.text}` }); }
    else await reply(await cafeScreen(env, pending.id, failText(r)));
  } else {
    return false;
  }
  return true;
}
