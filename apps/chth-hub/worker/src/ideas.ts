// Ideas from Google Tasks. The sync (hub/scripts/ideas.mjs, in GitHub Actions) opens an issue for
// each new task and sends it here as an `idea.new` event from source "ideas". The bot passes it on
// with four buttons, and a tap changes the issue on GitHub:
//   📝 Plan   → label claude:plan    (in the build queue: the agent posts a plan)
//   🔨 Build  → label claude:build   (in the build queue: the agent builds it and opens a PR)
//   ✅ Done   → close as completed   (the sync ticks the task in Google)
//   🗑 Delete → asks once more, then labels idea:deleted and closes as not planned (the sync
//              deletes the task in Google, then the issue)
// After each tap the sync workflow is started, so the queue issue and Google catch up in a minute.

import type { Env } from './env';
import type { HubEvent } from './ingest';
import { getState, setState } from './state';
import { edit, esc, notifyAdmins, tg, type Keyboard } from './telegram';

const REPO = /^[A-Za-z0-9_.-]{1,100}$/;
const LABEL = { plan: 'claude:plan', build: 'claude:build', deleted: 'idea:deleted' } as const;
const LABEL_STYLE: Record<string, { color: string; description: string }> = {
  'claude:plan': { color: 'a2eeef', description: 'Queued: Claude posts a plan' },
  'claude:build': { color: '7057ff', description: 'Queued: Claude builds this and opens a PR' },
  'idea:deleted': { color: 'e4e669', description: 'Deleted from the bot; the sync removes the task and the issue' },
};

export const owner = (env: Env) => String(env.IDEAS_OWNER || 'chethober');
const queueRepo = (env: Env) => String(env.IDEAS_QUEUE_REPO || 'chth.hub');

interface Idea { repo: string; number: number; title: string; notes?: string; url?: string }

/** The idea in an event, or null when it isn't a well-formed one. */
export function ideaOf(data: Record<string, unknown>): Idea | null {
  const repo = String(data.repo ?? '');
  const number = Number(data.number);
  if (!REPO.test(repo) || !Number.isSafeInteger(number) || number < 1) return null;
  return { repo, number, title: String(data.title ?? '').slice(0, 250), notes: String(data.notes ?? '').slice(0, 500), url: typeof data.url === 'string' ? data.url : undefined };
}

const issueUrl = (env: Env, i: Pick<Idea, 'repo' | 'number'>) => `https://github.com/${owner(env)}/${i.repo}/issues/${i.number}`;

function ideaText(env: Env, i: Idea, note?: string) {
  const lines = [`💡 <b>${esc(i.repo)}</b> · <a href="${esc(i.url ?? issueUrl(env, i))}">#${i.number}</a>`, esc(i.title)];
  if (i.notes) lines.push('', `<i>${esc(i.notes)}</i>`);
  if (note) lines.push('', note);
  return lines.join('\n');
}

type Status = 'new' | 'plan' | 'build' | 'done' | 'deleted';
const NOTES: Record<Status, string | undefined> = {
  new: undefined,
  plan: '📝 In the build queue: <b>plan</b>',
  build: '🔨 In the build queue: <b>build</b>',
  done: '✅ <b>Done</b>: issue closed, the task gets ticked',
  deleted: '🗑 <b>Deleted</b>: the task and the issue are removed',
};

export function ideaKeyboard(repo: string, number: number, status: Status): Keyboard {
  const b = (text: string, action: string) => ({ text, callback_data: `id|${action}|${repo}|${number}` });
  if (status === 'done' || status === 'deleted') return { inline_keyboard: [] };
  const queue = [];
  if (status === 'new') queue.push(b('📝 Plan', 'plan'));
  if (status !== 'build') queue.push(b('🔨 Build', 'build'));
  return { inline_keyboard: [queue, [b('✅ Done', 'done'), b('🗑 Delete', 'del?')]].filter((row) => row.length) };
}

/** `idea.new` events from the sync: each idea goes to the admins with its buttons. */
export async function onIdeaEvents(env: Env, events: HubEvent[]) {
  for (const e of events) {
    if (e.source !== 'ideas' || e.type !== 'idea.new') continue;
    const idea = ideaOf(e.data);
    if (!idea) continue;
    const key = `idea:${idea.repo}#${idea.number}`;
    // Sent once per issue, even if the sync announces it again.
    if (await getState(env, key)) continue;
    const sent = await notifyAdmins(env, ideaText(env, idea), ideaKeyboard(idea.repo, idea.number, 'new'));
    await setState(env, key, JSON.stringify({ idea, sent, status: 'new' }));
  }
}

async function github(env: Env, path: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'chth-hub', ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub ${init.method ?? 'GET'} ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.status === 204 ? null : res.json().catch(() => null);
}

async function addLabel(env: Env, repo: string, number: number, name: string) {
  const base = `/repos/${owner(env)}/${repo}`;
  await github(env, `${base}/labels`, { method: 'POST', body: JSON.stringify({ name, ...LABEL_STYLE[name] }) })
    .catch((e) => { if (!String(e.message).includes(': 422')) throw e; }); // 422: it exists already
  await github(env, `${base}/issues/${number}/labels`, { method: 'POST', body: JSON.stringify({ labels: [name] }) });
}

const close = (env: Env, repo: string, number: number, reason: 'completed' | 'not_planned') =>
  github(env, `/repos/${owner(env)}/${repo}/issues/${number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed', state_reason: reason }) });

/** Starts the sync workflow so the queue issue and Google Tasks catch up now. Best effort. */
async function startSync(env: Env) {
  await github(env, `/repos/${owner(env)}/${queueRepo(env)}/actions/workflows/ideas.yml/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main' }) })
    .catch((e) => console.warn('could not start the ideas sync', (e as Error).message));
}

async function answer(env: Env, id: string, text?: string, alert = false) {
  await tg(env, 'answerCallbackQuery', { callback_query_id: id, ...(text ? { text, show_alert: alert } : {}) });
}

/** A tap on an idea's buttons: data is `id|<plan|build|done|del?|del>|<repo>|<number>`. */
export async function onIdeaCallback(env: Env, q: any, parts: string[]) {
  const [, action, repo, n] = parts;
  const number = Number(n);
  const chat = q.message.chat.id;
  const message = q.message.message_id;
  if (!REPO.test(repo ?? '') || !Number.isSafeInteger(number) || number < 1) return answer(env, q.id);
  if (!env.GITHUB_TOKEN) return answer(env, q.id, 'GITHUB_TOKEN is not set on the hub, so it cannot change issues.', true);

  const key = `idea:${repo}#${number}`;
  const stored = JSON.parse(await getState(env, key) ?? 'null') as { idea: Idea; sent: [number, number][]; status: Status } | null;
  const idea: Idea = stored?.idea ?? { repo, number, title: '' };

  if (action === 'del?') {
    // Deleting can't be undone, so it takes a second tap.
    await answer(env, q.id);
    const b = (text: string, a: string) => ({ text, callback_data: `id|${a}|${repo}|${number}` });
    await tg(env, 'editMessageReplyMarkup', {
      chat_id: chat, message_id: message,
      reply_markup: { inline_keyboard: [[b('🗑 Yes, delete the task and the issue', 'del')], [b('« Keep it', 'keep')]] },
    });
    return;
  }
  if (action === 'keep') {
    await answer(env, q.id);
    await tg(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: message, reply_markup: ideaKeyboard(repo, number, stored?.status ?? 'new') });
    return;
  }

  let status: Status;
  try {
    if (action === 'plan') { await addLabel(env, repo, number, LABEL.plan); status = 'plan'; }
    else if (action === 'build') { await addLabel(env, repo, number, LABEL.build); status = 'build'; }
    else if (action === 'done') { await close(env, repo, number, 'completed'); status = 'done'; }
    else if (action === 'del') { await addLabel(env, repo, number, LABEL.deleted); await close(env, repo, number, 'not_planned'); status = 'deleted'; }
    else return answer(env, q.id);
  } catch (e) {
    console.warn('idea action failed', (e as Error).message);
    return answer(env, q.id, `GitHub refused: ${(e as Error).message.slice(0, 150)}`, true);
  }
  await answer(env, q.id, { plan: 'Queued to plan', build: 'Queued to build', done: 'Closed', deleted: 'Deleting' }[status as Exclude<Status, 'new'>]);
  await setState(env, key, JSON.stringify({ idea, sent: stored?.sent ?? [], status }));

  // Update every admin's copy of this idea, and the one tapped if it isn't among them.
  const here: [number, number] = [chat, message];
  const sent = stored?.sent ?? [];
  const targets = sent.some(([c, m]) => c === here[0] && m === here[1]) ? sent : [...sent, here];
  const text = stored ? ideaText(env, idea, NOTES[status]) : null;
  for (const [c, m] of targets) {
    if (text) await edit(env, c, m, text, ideaKeyboard(repo, number, status));
    else await tg(env, 'editMessageReplyMarkup', { chat_id: c, message_id: m, reply_markup: ideaKeyboard(repo, number, status) });
  }
  await startSync(env);
}
