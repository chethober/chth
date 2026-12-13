import assert from 'node:assert/strict';
import test from 'node:test';
import { needsVisual, packageFromManifest, selectPackages, triggersFullSuite } from './affected-packages.mjs';

test('root lockfile and workflow edits run the full suite', () => {
  assert.equal(triggersFullSuite(['docs/deploy.md']), false);
  assert.equal(triggersFullSuite(['pnpm-lock.yaml']), true);
  assert.equal(triggersFullSuite(['package.json']), true);
  assert.equal(triggersFullSuite(['tests/sql-loader.mjs']), true);
  assert.equal(triggersFullSuite(['.github/workflows/ci.yml']), true);
  assert.equal(triggersFullSuite(['.github/ISSUE_TEMPLATE/bug.yml']), false);
});

test('a package without scripts is not a CI job', () => {
  assert.equal(packageFromManifest('packages/tsconfig', { name: '@chth/tsconfig' }), null);
});

test('typecheck falls back to check', () => {
  const hub = packageFromManifest('apps/chth-hub', {
    name: 'chth-hub',
    scripts: { check: 'tsc --noEmit', test: 'node tests/hub.test.mjs' },
  });
  assert.equal(hub.typecheck, 'check');
  assert.equal(hub.build, '');
  assert.equal(hub.test, 'test');
  assert.equal(hub.release, '');
});

test('pnpm names that are not workspace packages are dropped', () => {
  const workspace = [
    packageFromManifest('apps/cafe', { name: 'chth-cafe-manager', scripts: { test: 'node tests' } }),
  ];
  const selected = selectPackages(workspace, ['chth-ecosystem', 'chth-cafe-manager']);
  assert.deepEqual(selected.map((pkg) => pkg.name), ['chth-cafe-manager']);
});

test('visual tests follow hub, kit, and UI, not an unrelated app', () => {
  assert.equal(needsVisual(['docs/deploy.md'], false), false);
  assert.equal(needsVisual(['apps/cafe/src/server.ts'], false), false);
  assert.equal(needsVisual(['apps/chth-hub/tests/visual/matrix.spec.js'], false), true);
  assert.equal(needsVisual(['packages/kit/package.json'], false), true);
  assert.equal(needsVisual(['packages/ui/src/WorkspaceShell.tsx'], false), true);
  assert.equal(needsVisual(['docs/deploy.md'], true), true);
});

test('an empty selection is one skipped matrix row', () => {
  const selected = selectPackages([], ['chth-ecosystem']);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].skip, true);
});
