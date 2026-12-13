// Manual deploy for the core chth.app workers: chth-id, chth-app, and chth-ad.
// Pull requests call `dry-run` only. `deploy` and `rollback` refuse to run
// unless CHTH_DEPLOY=true and the event is workflow_dispatch.
// tenant-node, cafe, gym, and the hub are not deployed from here.
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const PLATFORM_TARGETS = [
  {
    id: 'chth-id',
    dir: 'apps/chth-id',
    filter: '@chth/id',
    prefix: 'id-',
    title: 'CHTH ID',
    package: 'apps/chth-id/package.json',
    paths: 'apps/chth-id',
    schema: { database: 'chth-id-db', file: 'schema.sql' },
  },
  {
    id: 'chth-app',
    dir: 'apps/chth-app',
    filter: '@chth/app',
    prefix: 'app-',
    title: 'CHTH App',
    package: 'apps/chth-app/package.json',
    paths: 'apps/chth-app packages',
    schema: null,
  },
  {
    id: 'chth-ad',
    dir: 'apps/chth-ad',
    filter: '@chth/ad',
    prefix: 'ad-',
    title: 'CHTH Ad',
    package: 'apps/chth-ad/package.json',
    paths: 'apps/chth-ad packages',
    schema: null,
  },
];

const BROAD = ['packages/', '.github/workflows/deploy.yml', '.github/scripts/platform-deploy.mjs'];

export function targetsForFiles(files) {
  const broad = files.some((file) => BROAD.some((prefix) => file === prefix || file.startsWith(prefix)));
  if (broad) return PLATFORM_TARGETS;
  const selected = PLATFORM_TARGETS.filter((target) =>
    files.some((file) => file === target.dir || file.startsWith(`${target.dir}/`)),
  );
  return selected.length ? selected : [];
}

export function selectTargets(requested, files) {
  if (requested && requested !== 'all') {
    const one = PLATFORM_TARGETS.find((target) => target.id === requested);
    if (!one) throw new Error(`Unknown platform target: ${requested}`);
    return [one];
  }
  if (files) return targetsForFiles(files);
  return PLATFORM_TARGETS;
}

/** Remote D1 runs only on a production deploy when the dispatch input is true. */
export function schemaRequested(mode, raw) {
  const on = String(raw ?? '').trim() === 'true';
  if (on && mode !== 'deploy') throw new Error('apply_schema runs only on a production deploy.');
  return on;
}

function note() {
  const raw = (process.env.DEPLOY_MESSAGE || 'platform workflow').replace(/[\r\n]/g, ' ').trim();
  return (raw || 'platform workflow').slice(0, 200);
}

function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${cmd} ${args[0] || ''} failed (${result.status ?? 'signal'})`);
}

function build(target) {
  run('pnpm', ['--filter', target.filter, '--if-present', 'run', 'build'], { cwd: process.cwd() });
}

function wrangler(target, args) {
  run('pnpm', ['exec', 'wrangler', ...args], { cwd: target.dir });
}

function authFailure(text) {
  return /CLOUDFLARE_API_TOKEN|not authenticated|Authentication error|code:\s*10000|Failed to fetch auth/i.test(text);
}

function dryRun(target) {
  const out = mkdtempSync(join(tmpdir(), 'chth-dry-'));
  const args = ['deploy', '--dry-run', '--outdir', out, '--config', 'wrangler.jsonc', '--message', note()];
  const result = spawnSync('pnpm', ['exec', 'wrangler', ...args], {
    cwd: target.dir,
    encoding: 'utf8',
    env: process.env,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status === 0) return;
  const token = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const text = `${result.stdout || ''}\n${result.stderr || ''}`;
  if (!token && authFailure(text)) {
    console.log(`::warning::${target.id} dry-run needs CLOUDFLARE_API_TOKEN. Nothing was deployed.`);
    return;
  }
  throw new Error(`${target.id} dry-run failed (${result.status ?? 'signal'})`);
}

function applySchema(target) {
  if (!target.schema) {
    console.log(`${target.id} has no remote D1 schema in this workflow. Skipping.`);
    return;
  }
  wrangler(target, [
    'd1', 'execute', target.schema.database,
    '--remote',
    '--file', target.schema.file,
    '--yes',
    '--config', 'wrangler.jsonc',
  ]);
}

function publish(target) {
  run('node', ['.github/scripts/release.mjs', 'publish'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      GH_TOKEN: process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '',
      RELEASE_PREFIX: target.prefix,
      RELEASE_TITLE: target.title,
      RELEASE_PACKAGE: target.package,
      RELEASE_PATHS: target.paths,
    },
  });
}

function assertManual(mode) {
  if (mode === 'dry-run') return;
  if (process.env.GITHUB_EVENT_NAME === 'pull_request' || process.env.GITHUB_EVENT_NAME === 'push') {
    throw new Error(`${mode} does not run on ${process.env.GITHUB_EVENT_NAME}.`);
  }
  if ((process.env.CHTH_DEPLOY || '').trim() !== 'true') {
    throw new Error('CHTH_DEPLOY is not true. Refusing to touch production.');
  }
}

function changedFiles(base) {
  try {
    const out = spawnSync('git', ['diff', '--name-only', base, 'HEAD'], { encoding: 'utf8' });
    if (out.status !== 0) return null;
    return out.stdout.split('\n').filter(Boolean);
  } catch {
    return null;
  }
}

function main() {
  process.env.WRANGLER_SEND_METRICS = 'false';
  const [mode, requested = process.env.PLATFORM_TARGET || 'all'] = process.argv.slice(2);
  if (!['dry-run', 'deploy', 'rollback'].includes(mode)) {
    throw new Error('Usage: platform-deploy.mjs dry-run|deploy|rollback [target]');
  }
  assertManual(mode);
  const apply = schemaRequested(mode, process.env.APPLY_SCHEMA);
  const base = (process.env.BASE_SHA || '').trim();
  const files = mode === 'dry-run' && process.env.GITHUB_EVENT_NAME === 'pull_request' && base
    ? changedFiles(base)
    : null;
  const targets = selectTargets(requested, files);
  if (!targets.length) {
    console.log('No core platform worker in this diff. Dry-run skipped.');
    return;
  }
  for (const target of targets) {
    console.log(`::group::${mode} ${target.id}`);
    build(target);
    if (mode === 'dry-run') dryRun(target);
    else if (mode === 'deploy') {
      if (apply) applySchema(target);
      wrangler(target, ['deploy', '--config', 'wrangler.jsonc', '--message', note()]);
      publish(target);
    } else {
      wrangler(target, ['rollback', '--config', 'wrangler.jsonc', '--message', note()]);
    }
    console.log('::endgroup::');
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main();
