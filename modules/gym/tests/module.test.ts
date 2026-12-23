import test from 'node:test';
import assert from 'node:assert/strict';
import { gymModule } from '../src/index.ts';

test('gym module contract, migrations, routes, i18n parity, and offline keys', () => {
  assert.equal(gymModule.id, 'gym');
  assert.deepEqual(gymModule.routeAliases, []);
  assert.equal(gymModule.i18n.fa.title, 'باشگاه');
  assert.equal(gymModule.i18n.en.title, 'Gym');
  assert.equal(typeof gymModule.registerRoutes, 'function');
  assert.ok(gymModule.migrations.length >= 1);
  assert.equal(gymModule.migrations[0]!.id, '0001_gym_business');
  assert.ok(gymModule.permissions.some((permission) => permission.id === 'gym.checkins.write'));
  assert.ok(gymModule.permissions.some((permission) => permission.id === 'gym.memberships.write'));
  assert.ok(gymModule.offline.cacheKeys.includes('gym.memberships'));
  assert.ok(gymModule.offline.cacheKeys.includes('gym.equipment'));
  assert.deepEqual(Object.keys(gymModule.i18n.fa).sort(), Object.keys(gymModule.i18n.en).sort());
});
