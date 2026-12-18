// Copies the canonical flag artwork and Vazirmatn files into each app that serves them
// as static assets. Source of truth: packages/ui/flags and packages/ui/src/styles/fonts.
//
//   node scripts/copy-shared-assets.mjs            # every app
//   node scripts/copy-shared-assets.mjs gym cafe   # named apps
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const flags = join(root, 'packages/ui/flags');
const fonts = join(root, 'packages/ui/src/styles/fonts');

const targets = {
  cafe: [[flags, 'apps/cafe/public/chth-flags']],
  gym: [
    [flags, 'apps/gym/public/chth-flags'],
    [fonts, 'apps/gym/public/chth-fonts'],
  ],
  id: [[flags, 'apps/chth-id/public/chth-flags']],
  app: [[flags, 'apps/chth-app/public/chth-flags']],
  ad: [[flags, 'apps/chth-ad/public/chth-flags']],
};

function copyInto(src, rel) {
  const dest = join(root, rel);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(src, dest, { recursive: true });
}

const names = process.argv.slice(2);
const selected = names.length ? names : Object.keys(targets);
for (const name of selected) {
  const jobs = targets[name];
  if (!jobs) {
    console.error(`Unknown asset target "${name}". Expected: ${Object.keys(targets).join(', ')}`);
    process.exitCode = 1;
    continue;
  }
  for (const [src, rel] of jobs) copyInto(src, rel);
}
