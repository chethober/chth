import assert from 'node:assert/strict';
import test from 'node:test';
import { KNOWN_RELEASE_PREFIXES, releasePrefixError } from './release.mjs';

const parseTag = /^(?:([a-z][a-z0-9]{0,39})-)?(v\d+\.\d+\.\d+)$/;

test('known prefixes match the hub parseTag pattern', () => {
  assert.deepEqual(KNOWN_RELEASE_PREFIXES, ['app-', 'ad-', 'cafe-', 'gym-', 'tenant-', 'id-', 'hub-']);
  for (const prefix of KNOWN_RELEASE_PREFIXES) {
    assert.equal(releasePrefixError(prefix), '');
    const tag = `${prefix}v1.2.3`;
    const match = parseTag.exec(tag);
    assert.ok(match, tag);
    assert.equal(match[1], prefix.slice(0, -1));
    assert.equal(match[2], 'v1.2.3');
  }
});

test('a blank prefix is the bare vX.Y.Z tag', () => {
  assert.equal(releasePrefixError(''), '');
  assert.ok(parseTag.test('v1.2.3'));
});

test('a prefix the hub cannot parse is rejected', () => {
  assert.match(releasePrefixError('App-'), /parseTag/);
  assert.match(releasePrefixError('cafe'), /parseTag/);
  assert.match(releasePrefixError('../'), /parseTag/);
});
