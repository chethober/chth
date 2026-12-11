import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalModuleId, moduleRoutePrefixes } from '@chth/module-sdk';
import { serviceModule } from '../src/index.ts';

test('service keeps the book and booking aliases', () => {
  assert.equal(serviceModule.id, 'service');
  assert.deepEqual(moduleRoutePrefixes(serviceModule), ['service', 'book', 'booking']);
  assert.equal(canonicalModuleId('book'), 'service');
  assert.equal(serviceModule.i18n.fa.title, 'نوبت‌دهی');
});
