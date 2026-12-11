import test from 'node:test';
import assert from 'node:assert/strict';
import { moduleRoutePrefixes } from '@chth/module-sdk';
import { cafeModule } from '../src/index.ts';

test('cafe mounts on its id and the cafe-menu alias', () => {
  assert.equal(cafeModule.id, 'cafe');
  assert.deepEqual(moduleRoutePrefixes(cafeModule), ['cafe', 'cafe-menu']);
  assert.equal(cafeModule.i18n.fa.title, 'کافه');
  assert.equal(cafeModule.i18n.en.title, 'Cafe');
});
