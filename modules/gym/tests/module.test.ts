import test from 'node:test';
import assert from 'node:assert/strict';
import { gymModule } from '../src/index.ts';

test('gym is a vertical with fa and en titles', () => {
  assert.equal(gymModule.id, 'gym');
  assert.deepEqual(gymModule.routeAliases, []);
  assert.equal(gymModule.i18n.fa.title, 'باشگاه');
  assert.ok(gymModule.permissions.some((permission) => permission.id === 'gym.checkins.write'));
});
