import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authorizeUrl, joinIdentityUrl } from '../src/kit/auth-protocol.js';
import { buttonClasses, paint } from '../src/kit/contract.js';
import { formatClock, toAsciiDigits, toGregorian, toJalali, toPersianDigits, weekStart } from '../src/jalali.ts';

test('legacy variants map onto the v2 contract', () => {
  const primary = paint({ variant: 'primary' });
  assert.equal(primary.variant, 'solid');
  assert.equal(primary.tone, 'accent');
  assert.match(buttonClasses({ variant: 'primary' }), /chth-btn--primary/);
  assert.doesNotMatch(buttonClasses({ variant: 'primary' }), /chth-btn--solid/);

  const tonal = paint({ variant: 'tonal' });
  assert.equal(tonal.variant, 'soft');
  assert.equal(tonal.tone, 'accent');
  assert.match(buttonClasses({ variant: 'tonal' }), /chth-btn--soft/);
  assert.match(buttonClasses({ variant: 'tonal' }), /chth-btn--tonal/);

  assert.equal(paint({ variant: 'danger-ghost' }).variant, 'ghost');
  assert.equal(paint({ variant: 'danger-ghost' }).tone, 'danger');
  assert.equal(paint({ variant: 'secondary' }).variant, 'outline');
  assert.equal(paint({ variant: 'outline', tone: 'neutral' }).variant, 'outline');

  const fresh = buttonClasses({ variant: 'solid', tone: 'accent', size: 'lg' });
  assert.match(fresh, /chth-btn--solid/);
  assert.match(fresh, /chth-btn--accent/);
  assert.match(fresh, /chth-btn--lg/);
});

test('identity URLs keep a /id base path', () => {
  const url = authorizeUrl({
    idOrigin: 'https://chth.app/id',
    clientId: 'app',
    redirectUri: 'https://example.test/cb',
    state: 's',
    codeChallenge: 'c',
  });
  assert.equal(new URL(url).origin, 'https://chth.app');
  assert.equal(new URL(url).pathname, '/id/authorize');
  assert.equal(joinIdentityUrl('https://chth.app/id/', '/oauth/token'), 'https://chth.app/id/oauth/token');
  assert.equal(joinIdentityUrl('https://id.chth.me', '/authorize'), 'https://id.chth.me/authorize');
  assert.equal(joinIdentityUrl('https://chth.app/id', 'internal/id/token'), 'https://chth.app/id/internal/id/token');
});

test('Jalali conversion, Saturday week start, Persian digits, 24-hour time', () => {
  const nowruz = toJalali(2026, 3, 21);
  assert.deepEqual(nowruz, { jy: 1405, jm: 1, jd: 1 });
  assert.deepEqual(toGregorian(1405, 1, 1), { gy: 2026, gm: 3, gd: 21 });
  assert.equal(toJalali(2024, 3, 20).jy, 1403);
  assert.equal(weekStart('fa'), 6);
  assert.equal(weekStart('ar'), 6);
  assert.equal(weekStart('en'), 0);
  assert.equal(toPersianDigits(1405), '۱۴۰۵');
  assert.equal(toAsciiDigits('۱۲۳٤٥'), '12345');
  assert.equal(toAsciiDigits(null), '');
  assert.equal(toAsciiDigits(0), '0');
  assert.equal(formatClock('18:30', 'fa'), '۱۸:۳۰');
  assert.equal(formatClock('18:30', 'en'), '18:30');
  assert.equal(formatClock('9:05', 'en'), '09:05');
});
