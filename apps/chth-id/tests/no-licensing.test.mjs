import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('identity worker does not register licence routes or a licence signing key', () => {
  const src = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');
  const env = readFileSync(new URL('../src/env.ts', import.meta.url), 'utf8');
  assert.equal(src.includes('/api/license'), false);
  assert.equal(src.includes('/internal/license'), false);
  assert.equal(env.includes('LICENSE_SIGNING_KEY'), false);
});
