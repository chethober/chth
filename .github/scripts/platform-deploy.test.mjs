import assert from 'node:assert/strict';
import test from 'node:test';
import { PLATFORM_TARGETS, schemaRequested, selectTargets, targetsForFiles } from './platform-deploy.mjs';

const ids = () => PLATFORM_TARGETS.map((target) => target.id);

test('a dashboard edit dry-runs only that worker', () => {
  const selected = targetsForFiles(['apps/chth-app/src/worker/index.ts']).map((target) => target.id);
  assert.deepEqual(selected, ['chth-app']);
});

test('a shared package dry-runs the three core workers', () => {
  assert.deepEqual(targetsForFiles(['packages/types/src/modules.ts']).map((target) => target.id), ids());
});

test('all means chth-id, chth-app, and chth-ad', () => {
  assert.deepEqual(ids(), ['chth-id', 'chth-app', 'chth-ad']);
  assert.deepEqual(selectTargets('all', null).map((target) => target.id), ids());
});

test('cafe, gym, hub, and tenant-node are not deploy targets', () => {
  for (const file of [
    'apps/cafe/src/server.ts',
    'apps/gym/src/index.ts',
    'apps/chth-hub/worker/src/index.ts',
    'apps/tenant-node/src/worker/index.ts',
    'modules/cafe/src/index.ts',
  ]) {
    assert.deepEqual(targetsForFiles([file]), [], file);
  }
  assert.throws(() => selectTargets('tenant-node', null), /Unknown platform target/);
  assert.throws(() => selectTargets('chth-hub', null), /Unknown platform target/);
});

test('remote schema is opt-in and only on deploy', () => {
  assert.equal(schemaRequested('deploy', 'true'), true);
  assert.equal(schemaRequested('deploy', 'false'), false);
  assert.equal(schemaRequested('deploy', ''), false);
  assert.throws(() => schemaRequested('dry-run', 'true'), /production deploy/);
  assert.throws(() => schemaRequested('rollback', 'true'), /production deploy/);
  assert.equal(PLATFORM_TARGETS.find((target) => target.id === 'chth-id').schema.database, 'chth-id-db');
  assert.equal(PLATFORM_TARGETS.find((target) => target.id === 'chth-app').schema, null);
  assert.equal(PLATFORM_TARGETS.find((target) => target.id === 'chth-ad').schema, null);
});

test('known prefixes stay inside the hub tag pattern', () => {
  const parseTag = /^(?:([a-z][a-z0-9]{0,39})-)?(v\d+\.\d+\.\d+)$/;
  for (const target of PLATFORM_TARGETS) {
    assert.match(`${target.prefix}v1.2.3`, parseTag);
  }
});
