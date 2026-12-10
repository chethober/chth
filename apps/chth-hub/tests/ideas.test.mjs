import assert from 'node:assert/strict';
import { repoForList, routeTask, plan, queueBody, issueBody, keyOf, taskKey, ideaEvent, unannounced } from '../scripts/ideas.mjs';

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log(`  ✓ ${name}`); };
const repos = ['chth.hub', 'chth.gym', 'chth.shop', 'bots'];

await test('only lists named after a repo are synced, any case, spelled as on GitHub; #tags are plain text', () => {
  assert.equal(repoForList(' CHTH.Shop ', repos), 'chth.shop');
  assert.equal(repoForList('My Tasks', repos), null);
  assert.equal(routeTask({ title: 'Gift cards' }, 'chth.shop', repos).repo, 'chth.shop');
  assert.equal(routeTask({ title: 'Buy milk' }, 'My Tasks', repos), null);
  assert.equal(routeTask({ title: '   ' }, 'bots', repos), null, 'empty title');
  assert.deepEqual(routeTask({ title: ' Retry logic #build ', notes: 'see logs' }, 'bots', repos), { repo: 'bots', title: 'Retry logic #build', notes: 'see logs' });
});

const issue = (number, state, key, labels = ['idea']) => ({ repo: 'chth.gym', number, node_id: `N${number}`, state, body: issueBody({ notes: '', listTitle: 'chth.gym', key }), labels });

await test('plan creates, closes and completes exactly once', () => {
  const key = (t) => taskKey('L1', t);
  const lists = [
    { id: 'L1', title: 'chth.gym', tasks: [
      { id: 'new', title: 'Leaderboard', notes: 'top 10', status: 'needsAction' },
      { id: 'doneInGoogle', title: 'x', status: 'completed' },
      { id: 'closedOnGithub', title: 'y', status: 'needsAction' },
      { id: 'oldDone', title: 'never synced', status: 'completed' },
      { id: 'gone', title: 'deleted', status: 'needsAction', deleted: true },
    ] },
    { id: 'L2', title: 'Groceries', tasks: [{ id: 'milk', title: 'Milk', status: 'needsAction' }] },
  ];
  const issues = [issue(1, 'open', key('doneInGoogle')), issue(2, 'closed', key('closedOnGithub'))];
  const actions = plan({ lists, issues, repos });
  assert.deepEqual(actions.map((a) => a.type), ['create', 'close', 'complete']);
  assert.deepEqual(actions[0].labels, ['idea']);
  assert.equal(actions[0].notes, 'top 10');
  assert.equal(keyOf(actions[0].body), key('new'));
  assert.deepEqual(actions[2], { type: 'complete', listId: 'L1', taskId: 'closedOnGithub', repo: 'chth.gym', number: 2 });
  const after = [{ ...issues[0], state: 'closed' }, issues[1], issue(9, 'open', key('new'))];
  lists[0].tasks.find((t) => t.id === 'closedOnGithub').status = 'completed';
  assert.deepEqual(plan({ lists, issues: after, repos }), []);
});

await test('🗑 Delete: the task is deleted before the issue, and an orphaned deleted issue still goes', () => {
  const lists = [{ id: 'L1', title: 'chth.gym', tasks: [{ id: 'a', title: 'A', status: 'needsAction' }, { id: 'b', title: 'B', status: 'completed' }] }];
  const issues = [
    issue(1, 'closed', taskKey('L1', 'a'), ['idea', 'idea:deleted']),
    issue(2, 'closed', taskKey('L1', 'b'), ['idea', 'idea:deleted']),
    issue(3, 'closed', taskKey('L1', 'removedInGoogle'), ['idea', 'idea:deleted']),
  ];
  const actions = plan({ lists, issues, repos }).map((a) => `${a.type}:${a.number}`);
  assert.deepEqual(actions, ['delete-task:1', 'delete-issue:1', 'delete-task:2', 'delete-issue:2', 'delete-issue:3']);
  assert.equal(plan({ lists, issues, repos }).find((a) => a.type === 'delete-issue').id, 'N1');
  // A closed deleted issue never ticks its task instead.
  assert.ok(!plan({ lists, issues, repos }).some((a) => a.type === 'complete'));
});

await test('ideas sent to the bot carry the issue and its notes; --announce-open skips queued, done and deleted ones', () => {
  const e = ideaEvent({ repo: 'bots', number: 4, title: 'T'.repeat(300), notes: 'n', html_url: 'u' });
  assert.equal(e.type, 'idea.new');
  assert.deepEqual({ ...e.data, title: e.data.title.length }, { repo: 'bots', number: 4, title: 250, notes: 'n', url: 'u' });
  const list = [
    { number: 1, state: 'open', labels: ['idea'] },
    { number: 2, state: 'open', labels: ['idea', 'claude:plan'] },
    { number: 3, state: 'open', labels: ['idea', 'claude:build'] },
    { number: 4, state: 'closed', labels: ['idea'] },
    { number: 5, state: 'open', labels: ['idea', 'idea:deleted'] },
  ];
  assert.deepEqual(unannounced(list).map((i) => i.number), [1]);
});

await test('queue lists plans and builds oldest first; build wins over plan; closed and deleted are left out', () => {
  const base = { repo: 'bots', state: 'open', html_url: 'u', title: 'T' };
  const body = queueBody([
    { ...base, number: 4, created_at: '2026-02', labels: ['idea', 'claude:build', 'claude:pr-open'] },
    { ...base, number: 7, created_at: '2026-01', labels: ['idea', 'claude:build'] },
    { ...base, number: 5, created_at: '2026-01', labels: ['idea', 'claude:plan'] },
    { ...base, number: 6, created_at: '2026-03', labels: ['idea', 'claude:plan', 'claude:build'] },
    { ...base, number: 8, created_at: '2026-01', labels: ['idea', 'claude:build'], state: 'closed' },
    { ...base, number: 9, created_at: '2026-01', labels: ['idea', 'claude:plan', 'idea:deleted'] },
    { ...base, number: 10, created_at: '2026-01', labels: ['idea'] },
  ]);
  assert.match(body, /## Plans\n\n- \[ready\] bots#5 · T · u\n\n## Builds\n\n- \[ready\] bots#7 · T · u\n- \[pr-open\] bots#4 · T · u\n- \[ready\] bots#6 · T · u\n$/);
  assert.match(queueBody([]), /## Plans\n\n_Nothing queued._\n\n## Builds\n\n_Nothing queued._/);
});

console.log(`ideas: ${passed} passed`);
