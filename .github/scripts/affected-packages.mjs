// Picks the workspace packages a pull request must verify.
// Push to main (and any non-PR run) selects every package that has a script.
// A pull request uses pnpm's since-filter, which includes the changed package
// and the packages that depend on it: `pnpm --filter "...[<base>]"`.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['apps', 'modules', 'packages'];

const VISUAL_PREFIXES = ['apps/chth-hub/', 'packages/kit/', 'packages/ui/'];

/** Playwright visual tests follow hub, kit, and UI edits, and the full suite. */
export function needsVisual(files, fullSuite) {
  if (fullSuite) return true;
  return files.some((file) => VISUAL_PREFIXES.some((prefix) => file.startsWith(prefix)));
}

export function triggersFullSuite(files) {
  return files.some((file) => {
    if (file === 'pnpm-lock.yaml' || file === 'pnpm-workspace.yaml' || file === 'package.json') return true;
    if (file.startsWith('tests/')) return true;
    if (file.startsWith('.github/workflows/') || file.startsWith('.github/scripts/') || file.startsWith('.github/actions/')) return true;
    return false;
  });
}

function scriptName(scripts, primary, fallback) {
  if (scripts?.[primary]) return primary;
  if (fallback && scripts?.[fallback]) return fallback;
  return '';
}

export function packageFromManifest(dir, pkg) {
  const scripts = pkg.scripts ?? {};
  const entry = {
    name: pkg.name,
    dir,
    typecheck: scriptName(scripts, 'typecheck', 'check'),
    build: scriptName(scripts, 'build'),
    test: scriptName(scripts, 'test'),
    release: scriptName(scripts, 'release'),
    skip: false,
  };
  if (!entry.typecheck && !entry.build && !entry.test && !entry.release) return null;
  return entry;
}

export function readWorkspacePackages(root = '.') {
  const out = [];
  for (const area of ROOTS) {
    const areaDir = join(root, area);
    if (!existsSync(areaDir)) continue;
    for (const entry of readdirSync(areaDir)) {
      const pkgDir = join(areaDir, entry);
      if (!statSync(pkgDir).isDirectory()) continue;
      const manifest = join(pkgDir, 'package.json');
      if (!existsSync(manifest)) continue;
      const loaded = packageFromManifest(join(area, entry), JSON.parse(readFileSync(manifest, 'utf8')));
      if (loaded) out.push(loaded);
    }
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

const NONE = { name: '(none)', dir: '', typecheck: '', build: '', test: '', release: '', skip: true };

/** Keep workspace packages named by pnpm. An empty selection becomes one skipped row so the matrix is never empty. */
export function selectPackages(workspace, names) {
  const byName = new Map(workspace.map((pkg) => [pkg.name, pkg]));
  const selected = [];
  const seen = new Set();
  for (const name of names) {
    const pkg = byName.get(name);
    if (!pkg || seen.has(pkg.name)) continue;
    seen.add(pkg.name);
    selected.push(pkg);
  }
  selected.sort((a, b) => a.name.localeCompare(b.name));
  return selected.length ? selected : [NONE];
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function changedFiles(base) {
  const out = git(['diff', '--name-only', base, 'HEAD']);
  return out ? out.split('\n').filter(Boolean) : [];
}

function pnpmAffected(base) {
  const stdout = execFileSync(
    'pnpm',
    ['list', '-r', '--depth', '-1', '--json', '--filter', `...[${base}]`],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const start = stdout.indexOf('[');
  const parsed = JSON.parse(start === -1 ? '[]' : stdout.slice(start));
  return parsed.map((pkg) => pkg.name).filter(Boolean);
}

function writeOutput(packages, visual) {
  const payload = JSON.stringify(packages);
  const count = packages.filter((pkg) => !pkg.skip).length;
  if (!process.env.GITHUB_OUTPUT) {
    console.log(JSON.stringify({ visual, packages }));
    return;
  }
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `packages<<EOF\n${payload}\nEOF\ncount=${count}\nvisual=${visual ? 'true' : 'false'}\n`,
  );
}

function main() {
  const event = process.env.GITHUB_EVENT_NAME || '';
  const base = (process.env.BASE_SHA || '').trim();
  const workspace = readWorkspacePackages();
  const fullSuite = event !== 'pull_request' || !base;
  const files = fullSuite ? [] : changedFiles(base);
  const runAll = fullSuite || triggersFullSuite(files);
  const names = runAll ? workspace.map((pkg) => pkg.name) : pnpmAffected(base);
  writeOutput(selectPackages(workspace, names), needsVisual(files, runAll));
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main();
