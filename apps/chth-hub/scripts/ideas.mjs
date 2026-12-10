// Google Tasks → GitHub issues → the hub bot → the Claude queue.
//
// Only tasks in a Google Tasks list named exactly after one of your repos are synced (list
// "chth.shop" → issues in chth.shop, any case). Every other list is left alone. No #tags.
//
// Each run: a new open task becomes an issue (label "idea") and the hub bot sends it to you with
// four buttons (📝 Plan, 🔨 Build, ✅ Done, 🗑 Delete; the hub Worker handles the taps). A task
// ticked in Google closes its issue, and a closed issue ticks its task. An issue closed with
// 🗑 Delete (label idea:deleted) has its task deleted in Google, then the issue itself is
// deleted. Last, the "Build queue (Claude)" issue in the hub repo is rewritten with every open
// claude:plan and claude:build issue, for the agent you start on demand.
//
// Env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, GH_TOKEN,
//      HUB_URL + IDEAS_HUB_SECRET (the hub's ingest, source "ideas"; without them nothing is sent),
//      IDEAS_OWNER (chethober), IDEAS_QUEUE_REPO (chth.hub).
// Flags: --dry-run only prints what would change. --announce-open sends every open idea issue
//        that isn't queued yet to the bot again (for issues made before the bot knew about them).

import { signedHeaders } from '../kit/src/hub.js';

export const LABELS = {
  idea: { name: 'idea', color: 'c6613f', description: 'Synced from Google Tasks' },
  plan: { name: 'claude:plan', color: 'a2eeef', description: 'Queued: Claude posts a plan' },
  build: { name: 'claude:build', color: '7057ff', description: 'Queued: Claude builds this and opens a PR' },
  deleted: { name: 'idea:deleted', color: 'e4e669', description: 'Deleted from the bot; the sync removes the task and the issue' },
  queue: { name: 'claude:queue', color: 'b4b3a8', description: 'The build queue Claude reads' },
};
const MARK = /<!-- gtask:([^\s]+) -->/;
const QUEUE_TITLE = 'Build queue (Claude)';

/** The repo a task's list is named after (as GitHub spells it), or null when it isn't a repo list. */
export function repoForList(listTitle, repos) {
  const want = (listTitle || '').trim().toLowerCase();
  return repos.find((r) => r.toLowerCase() === want) || null;
}

/** Where a task goes and what it looks like, or null when it isn't synced. */
export function routeTask(task, listTitle, repos) {
  const repo = repoForList(listTitle, repos);
  const title = (task.title || '').trim();
  if (!repo || !title) return null;
  return { repo, title: title.slice(0, 250), notes: (task.notes || '').trim() };
}

export function issueBody({ notes, listTitle, key }) {
  return `${notes ? notes + '\n\n' : ''}<sub>From Google Tasks · ${listTitle}. Ticking it there closes this issue, and closing this ticks it.</sub>\n<!-- gtask:${key} -->`;
}

export const taskKey = (listId, taskId) => `${listId}/${taskId}`;
export const keyOf = (body) => (body || '').match(MARK)?.[1] || null;
const has = (issue, label) => issue.labels.includes(LABELS[label].name);

/** Work out every change for one run. Pure: takes snapshots, returns actions. */
export function plan({ lists, issues, repos }) {
  const byKey = new Map(issues.map((i) => [keyOf(i.body), i]).filter(([k]) => k));
  const live = new Set();
  const actions = [];
  for (const list of lists) {
    for (const task of list.tasks) {
      if (task.deleted) continue;
      const key = taskKey(list.id, task.id);
      live.add(key);
      const issue = byKey.get(key);
      const done = task.status === 'completed';
      if (!issue) {
        if (done) continue;
        const route = routeTask(task, list.title, repos);
        if (!route) continue;
        actions.push({ type: 'create', repo: route.repo, title: route.title, notes: route.notes, labels: [LABELS.idea.name], body: issueBody({ notes: route.notes, listTitle: list.title, key }) });
        continue;
      }
      if (has(issue, 'deleted')) {
        // 🗑 Delete: the task goes first, so the issue isn't recreated if deleting it fails.
        actions.push({ type: 'delete-task', listId: list.id, taskId: task.id, repo: issue.repo, number: issue.number });
        actions.push({ type: 'delete-issue', repo: issue.repo, number: issue.number, id: issue.node_id });
      } else if (done && issue.state === 'open') actions.push({ type: 'close', repo: issue.repo, number: issue.number });
      else if (!done && issue.state === 'closed') actions.push({ type: 'complete', listId: list.id, taskId: task.id, repo: issue.repo, number: issue.number });
    }
  }
  // A deleted idea whose task is already gone (removed in Google, or an earlier run stopped halfway).
  for (const issue of issues) {
    const key = keyOf(issue.body);
    if (has(issue, 'deleted') && key && !live.has(key)) actions.push({ type: 'delete-issue', repo: issue.repo, number: issue.number, id: issue.node_id });
  }
  return actions;
}

/** The hub event that makes the bot send an idea with its buttons. */
export const ideaEvent = (i) => ({ type: 'idea.new', data: { repo: i.repo, number: i.number, title: i.title.slice(0, 250), notes: (i.notes || '').slice(0, 500), url: i.html_url } });

/** Open ideas to send again with --announce-open: those not queued, done or deleted yet. */
export const unannounced = (issues) => issues.filter((i) => i.state === 'open' && !has(i, 'plan') && !has(i, 'build') && !has(i, 'deleted'));

/**
 * The queue issue body, oldest first. "Builds" lists open claude:build issues (ready, or pr-open /
 * needs-info once Claude has worked on them). "Plans" lists open claude:plan issues that aren't
 * also queued to build.
 */
export function queueBody(issues) {
  const open = issues.filter((i) => i.state === 'open' && !has(i, 'deleted')).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const line = (status, i) => `- [${status}] ${i.repo}#${i.number} · ${i.title} · ${i.html_url}`;
  const status = (i) => (i.labels.includes('claude:pr-open') ? 'pr-open' : i.labels.includes('claude:needs-info') ? 'needs-info' : 'ready');
  const plans = open.filter((i) => has(i, 'plan') && !has(i, 'build')).map((i) => line(status(i), i));
  const builds = open.filter((i) => has(i, 'build')).map((i) => line(status(i), i));
  const list = (lines) => (lines.length ? lines.join('\n') : '_Nothing queued._');
  return `Rewritten by \`hub/scripts/ideas.mjs\` on every sync and after every tap in the hub bot. Don't edit by hand.\n\n## Plans\n\n${list(plans)}\n\n## Builds\n\n${list(builds)}\n`;
}

// ---------------------------------------------------------------- I/O

async function http(url, init = {}, what = url) {
  const res = await fetch(url, init);
  if (res.status === 204) return null;
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(`${what}: HTTP ${res.status} ${text.slice(0, 300)}`), { status: res.status });
  return text ? JSON.parse(text) : null;
}

async function googleToken(env) {
  const body = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: env.GOOGLE_REFRESH_TOKEN, grant_type: 'refresh_token' });
  return (await http('https://oauth2.googleapis.com/token', { method: 'POST', body }, 'Google token')).access_token;
}

function google(token) {
  const base = 'https://tasks.googleapis.com/tasks/v1';
  const call = (path, init = {}) => http(base + path, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers } }, `Google ${path}`);
  const pages = async (path) => {
    const out = [];
    let pageToken = '';
    do {
      const sep = path.includes('?') ? '&' : '?';
      const r = await call(`${path}${sep}maxResults=100${pageToken ? `&pageToken=${pageToken}` : ''}`);
      out.push(...(r.items || []));
      pageToken = r.nextPageToken || '';
    } while (pageToken);
    return out;
  };
  const task = (listId, taskId) => `/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(taskId)}`;
  return {
    lists: () => pages('/users/@me/lists'),
    tasks: (listId) => pages(`/lists/${encodeURIComponent(listId)}/tasks?showCompleted=true&showHidden=true`),
    complete: (listId, taskId) => call(task(listId, taskId), { method: 'PATCH', body: JSON.stringify({ status: 'completed' }) }),
    remove: (listId, taskId) => call(task(listId, taskId), { method: 'DELETE' }).catch((e) => { if (e.status !== 404) throw e; }),
  };
}

function github(token) {
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'chth-ideas-sync' };
  const call = (path, init = {}) => http(`https://api.github.com${path}`, { ...init, headers: { ...headers, ...init.headers } }, `GitHub ${init.method || 'GET'} ${path}`);
  const pages = async (path) => {
    const out = [];
    for (let page = 1; ; page++) {
      const batch = await call(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
      out.push(...batch);
      if (batch.length < 100) return out;
    }
  };
  const graphql = async (query, variables) => {
    const r = await http('https://api.github.com/graphql', { method: 'POST', headers, body: JSON.stringify({ query, variables }) }, 'GitHub GraphQL');
    if (r?.errors?.length) throw new Error(r.errors.map((e) => e.message).join('; '));
    return r?.data;
  };
  return { call, pages, graphql };
}

async function ensureLabels(gh, owner, repo, wanted, cache) {
  if (!cache.has(repo)) cache.set(repo, new Set((await gh.pages(`/repos/${owner}/${repo}/labels`)).map((l) => l.name)));
  const have = cache.get(repo);
  for (const name of wanted) {
    if (have.has(name)) continue;
    const def = Object.values(LABELS).find((l) => l.name === name) || { name, color: 'b4b3a8' };
    await gh.call(`/repos/${owner}/${repo}/labels`, { method: 'POST', body: JSON.stringify(def) }).catch((e) => { if (e.status !== 422) throw e; });
    have.add(name);
  }
}

/** Sends events to the hub as source "ideas". Returns false when the hub isn't configured. */
async function toHub(env, events) {
  if (!env.HUB_URL || !env.IDEAS_HUB_SECRET || !events.length) return false;
  const url = `${env.HUB_URL.replace(/\/$/, '')}/ingest`;
  for (let i = 0; i < events.length; i += 50) {
    const body = JSON.stringify({ events: events.slice(i, i + 50) });
    await http(url, { method: 'POST', headers: await signedHeaders({ source: 'ideas', secret: env.IDEAS_HUB_SECRET, url, body }), body }, 'hub ingest');
  }
  return true;
}

export async function run(env = process.env, { dryRun = false, announceOpen = false, log = console.log } = {}) {
  const owner = env.IDEAS_OWNER || 'chethober';
  const queueRepo = env.IDEAS_QUEUE_REPO || 'chth.hub';
  for (const k of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN', 'GH_TOKEN']) if (!env[k]) throw new Error(`${k} is not set`);
  if (!env.HUB_URL || !env.IDEAS_HUB_SECRET) log('HUB_URL or IDEAS_HUB_SECRET is not set: new ideas will not be sent to the bot');

  const gh = github(env.GH_TOKEN);
  const g = google(await googleToken(env));

  // /user/repos (not /users/x/repos) so private repos the token can see are included.
  const repoObjs = (await gh.pages('/user/repos?affiliation=owner')).filter((r) => !r.archived && r.owner.login.toLowerCase() === owner.toLowerCase());
  const repos = repoObjs.map((r) => r.name);
  const issues = [];
  for (const repo of repos) {
    const found = await gh.pages(`/repos/${owner}/${repo}/issues?labels=${LABELS.idea.name}&state=all`).catch((e) => { if (e.status === 410 || e.status === 404) return []; throw e; });
    for (const i of found) if (!i.pull_request) issues.push({ repo, number: i.number, node_id: i.node_id, state: i.state, title: i.title, body: i.body, html_url: i.html_url, created_at: i.created_at, labels: i.labels.map((l) => l.name) });
  }
  const lists = [];
  // Only read the tasks of lists named after a repo; other lists are never fetched.
  for (const l of await g.lists()) if (repoForList(l.title, repos)) lists.push({ id: l.id, title: l.title, tasks: await g.tasks(l.id) });

  const actions = plan({ lists, issues, repos });
  log(`${lists.length} repo task list(s), ${issues.length} idea issues across ${repos.length} repos → ${actions.length} change(s)${dryRun ? ' (dry run)' : ''}`);
  const labelCache = new Map();
  const announce = [];
  const gone = new Set();
  for (const a of actions) {
    log(`  ${a.type} ${a.repo}${a.number ? '#' + a.number : ''}${a.title ? ' · ' + a.title : ''}`);
    if (dryRun) continue;
    if (a.type === 'create') {
      await ensureLabels(gh, owner, a.repo, a.labels, labelCache);
      const made = await gh.call(`/repos/${owner}/${a.repo}/issues`, { method: 'POST', body: JSON.stringify({ title: a.title, body: a.body, labels: a.labels }) });
      const issue = { repo: a.repo, number: made.number, node_id: made.node_id, state: 'open', title: a.title, notes: a.notes, body: a.body, html_url: made.html_url, created_at: made.created_at, labels: a.labels };
      issues.push(issue);
      announce.push(issue);
    } else if (a.type === 'close') {
      await gh.call(`/repos/${owner}/${a.repo}/issues/${a.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed', state_reason: 'completed' }) });
      const i = issues.find((x) => x.repo === a.repo && x.number === a.number); if (i) i.state = 'closed';
    } else if (a.type === 'complete') {
      await g.complete(a.listId, a.taskId);
    } else if (a.type === 'delete-task') {
      await g.remove(a.listId, a.taskId);
    } else if (a.type === 'delete-issue') {
      const key = `${a.repo}#${a.number}`;
      if (gone.has(key)) continue;
      gone.add(key);
      try {
        await gh.graphql('mutation($id: ID!) { deleteIssue(input: { issueId: $id }) { clientMutationId } }', { id: a.id });
      } catch (e) {
        // Deleting needs admin rights on the repo. The issue stays closed as not planned; the
        // label goes, so it isn't retried every run.
        log(`    could not delete ${key} (${e.message}); it stays closed`);
        await gh.call(`/repos/${owner}/${a.repo}/issues/${a.number}/labels/${encodeURIComponent(LABELS.deleted.name)}`, { method: 'DELETE' }).catch(() => {});
      }
      const i = issues.find((x) => x.repo === a.repo && x.number === a.number); if (i) i.state = 'closed';
    }
  }

  if (announceOpen) for (const i of unannounced(issues)) if (!announce.includes(i)) announce.push(i);
  if (announce.length) {
    log(`  bot: ${announce.length} idea(s)${dryRun ? ' (dry run)' : ''}`);
    if (!dryRun) {
      // Issues read from GitHub carry their notes in the body; strip the sync's footer.
      for (const i of announce) if (i.notes === undefined) i.notes = (i.body || '').split('<sub>From Google Tasks')[0].trim();
      await toHub(env, announce.map(ideaEvent));
    }
  }

  // Keep the build queue issue current.
  const body = queueBody(issues);
  const existing = (await gh.pages(`/repos/${owner}/${queueRepo}/issues?labels=${encodeURIComponent(LABELS.queue.name)}&state=open`)).find((i) => !i.pull_request);
  if (existing?.body?.trim() === body.trim()) return actions;
  log(`  queue ${existing ? 'update' : 'create'} ${queueRepo}`);
  if (dryRun) return actions;
  if (existing) await gh.call(`/repos/${owner}/${queueRepo}/issues/${existing.number}`, { method: 'PATCH', body: JSON.stringify({ body }) });
  else {
    await ensureLabels(gh, owner, queueRepo, [LABELS.queue.name], labelCache);
    await gh.call(`/repos/${owner}/${queueRepo}/issues`, { method: 'POST', body: JSON.stringify({ title: QUEUE_TITLE, body, labels: [LABELS.queue.name] }) });
  }
  return actions;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run(process.env, { dryRun: process.argv.includes('--dry-run'), announceOpen: process.argv.includes('--announce-open') })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
