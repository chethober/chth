import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const UI_ROOT = new URL('..', import.meta.url).pathname;
const REPO_ROOT = new URL('../../..', import.meta.url).pathname;

function walkFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.git') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walkFiles(full, out);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry)) out.push(full);
  }
  return out;
}

test('legacy kit/react.js wrapper is retired and unexported', () => {
  assert.equal(existsSync(join(UI_ROOT, 'src/kit/react.js')), false, 'src/kit/react.js must be deleted');
  assert.equal(existsSync(join(UI_ROOT, 'src/kit/react.d.ts')), false, 'src/kit/react.d.ts must be deleted');

  const pkg = JSON.parse(readFileSync(join(UI_ROOT, 'package.json'), 'utf8'));
  assert.equal('./react' in pkg.exports, false, './react export must be removed');

  const indexSrc = readFileSync(join(UI_ROOT, 'src/index.ts'), 'utf8');
  assert.doesNotMatch(indexSrc, /kit\/react/);
  assert.doesNotMatch(indexSrc, /\bKit(Button|Field|Notice|EmptyState|Segmented|Checkbox|Progress|Stepper|Avatar|Switch|Chip|RadioGroup|Slider)\b/);
});

test('apps and modules have zero remaining Kit* imports or usages', () => {
  const dirs = [
    join(REPO_ROOT, 'apps/chth-app/src'),
    join(REPO_ROOT, 'apps/chth-ad/src'),
    join(REPO_ROOT, 'apps/tenant-node/src'),
    join(REPO_ROOT, 'modules'),
    join(UI_ROOT, 'src/react'),
  ];
  const pattern = /\bKit(Button|Stepper|Switch|Segmented|Chip|EmptyState|Avatar|AvatarGroup|Field|Checkbox|RadioGroup|Slider|Progress|Notice)\b/;
  const offenders: string[] = [];
  for (const dir of dirs) {
    for (const file of walkFiles(dir)) {
      const content = readFileSync(file, 'utf8');
      if (pattern.test(content)) offenders.push(file);
    }
  }
  assert.deepEqual(offenders, [], `Found legacy Kit* usage in: ${offenders.join(', ')}`);
});

test('heroui.css enforces 44px touch targets and overlay/toast stacking above tab-bar', () => {
  const css = readFileSync(join(UI_ROOT, 'src/styles/heroui.css'), 'utf8');
  assert.match(css, /\.button\s*\{[^}]*min-block-size:\s*44px;/);
  assert.match(css, /\.button--icon-only\s*\{[^}]*min-inline-size:\s*44px;/);
  assert.match(css, /\.ws-hero-tabs\s+\.tabs__tab\s*\{[^}]*min-block-size:\s*44px;/);
  assert.match(css, /\.chth-checkbox\s*\{[^}]*min-block-size:\s*44px;/);
  assert.match(css, /\.chth-toast-region\s*\{[^}]*z-index:\s*100000;/);
  assert.match(css, /var\(--tabbar-h/);
});

test('ChthHeroProvider mounts ToastProvider and ChthChrome re-exports HeroUI toast', () => {
  const heroSrc = readFileSync(join(UI_ROOT, 'src/heroui.tsx'), 'utf8');
  assert.match(heroSrc, /export function ChthToastProvider/);
  assert.match(heroSrc, /export const toast/);
  assert.match(heroSrc, /<ChthToastProvider>/);

  const chromeSrc = readFileSync(join(UI_ROOT, 'src/ChthChrome.tsx'), 'utf8');
  assert.match(chromeSrc, /import\s*\{\s*toast\s*\}\s*from\s*'\.\/heroui\.tsx'/);
});
