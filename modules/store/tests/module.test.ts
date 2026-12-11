import test from 'node:test';
import assert from 'node:assert/strict';
import { moduleRoutePrefixes } from '@chth/module-sdk';
import { storeModule } from '../src/index.ts';

test('store keeps the storefront alias', () => {
  assert.deepEqual(moduleRoutePrefixes(storeModule), ['store', 'storefront']);
});
