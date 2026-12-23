import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAttendanceStreak,
  computeBmiSuggestion,
  computeMemberBadges,
  evaluateCheckinPolicy,
  extendIsoDate,
  formatToman,
  isExpiringWithinDays,
  normalizePhone,
  signMediaToken,
  verifyMediaToken,
} from '../src/logic.ts';

test('formatToman renders Persian digits and تومان without IRR or USD', () => {
  const fa = formatToman(1500000, 'fa');
  assert.ok(fa.includes('تومان'));
  assert.ok(fa.includes('۱'));
  assert.ok(!fa.includes('IRR') && !fa.includes('USD'));

  const en = formatToman(1500000, 'en');
  assert.ok(en.includes('Toman'));
  assert.ok(en.includes('1,500,000'));
});

test('normalizePhone converts Persian/Arabic digits and strips separators', () => {
  assert.equal(normalizePhone('۰۹۱۲-۳۴۵ ۶۷۸۹'), '09123456789');
  assert.equal(normalizePhone('٠٩١٢ ٠٠٠ ١١١١'), '09120001111');
});

test('extendIsoDate and isExpiringWithinDays handle calendar boundaries', () => {
  assert.equal(extendIsoDate('2026-01-30', 5), '2026-02-04');
  assert.equal(isExpiringWithinDays('2026-12-26', 7, '2026-12-23T12:00:00Z'), true);
  assert.equal(isExpiringWithinDays('2027-01-15', 7, '2026-12-23T12:00:00Z'), false);
  assert.equal(isExpiringWithinDays('2026-12-20', 7, '2026-12-23T12:00:00Z'), false);
});

test('computeAttendanceStreak counts consecutive days ending today or yesterday', () => {
  const streak = computeAttendanceStreak(
    ['2026-12-23T08:00:00Z', '2026-12-23T18:00:00Z', '2026-12-22T09:00:00Z', '2026-12-21T09:00:00Z', '2026-12-19T09:00:00Z'],
    '2026-12-23T20:00:00Z',
  );
  assert.equal(streak, 3);
  assert.equal(
    computeAttendanceStreak(['2026-12-22T09:00:00Z', '2026-12-21T09:00:00Z'], '2026-12-23T20:00:00Z'),
    2,
  );
  assert.equal(computeAttendanceStreak(['2026-12-15T09:00:00Z'], '2026-12-23T20:00:00Z'), 0);
});

test('evaluateCheckinPolicy enforces anti-passback, frozen, expired, and exhausted sessions', () => {
  const now = '2026-12-23T12:00:00Z';
  assert.deepEqual(
    evaluateCheckinPolicy({
      membership: { status: 'active', expires_at: '2027-01-01', remaining_sessions: 10 },
      activeCheckinAt: '2026-12-23T11:45:00Z',
      nowIso: now,
      antiPassbackMinutes: 30,
    }),
    { allowed: false, reason: 'anti_passback', status: 409 },
  );
  assert.equal(
    evaluateCheckinPolicy({
      membership: { status: 'frozen', expires_at: '2027-01-01' },
      nowIso: now,
    }).reason,
    'membership_frozen',
  );
  assert.equal(
    evaluateCheckinPolicy({
      membership: { status: 'active', expires_at: '2026-12-01' },
      nowIso: now,
    }).reason,
    'membership_expired',
  );
  assert.equal(
    evaluateCheckinPolicy({
      membership: { status: 'active', expires_at: '2027-01-01', remaining_sessions: 0 },
      nowIso: now,
    }).reason,
    'no_sessions_left',
  );
  assert.equal(
    evaluateCheckinPolicy({
      membership: { status: 'active', expires_at: '2027-01-01', remaining_sessions: 3 },
      nowIso: now,
    }).allowed,
    true,
  );
});

test('signMediaToken and verifyMediaToken validate HMAC and expiry', async () => {
  const exp = 2000;
  const sig = await signMediaToken('gph_1', exp, 'test-secret');
  assert.equal(await verifyMediaToken('gph_1', exp, sig, 'test-secret', 1900), true);
  assert.equal(await verifyMediaToken('gph_1', exp, sig, 'test-secret', 2100), false);
  assert.equal(await verifyMediaToken('gph_2', exp, sig, 'test-secret', 1900), false);
  assert.equal(await verifyMediaToken('gph_1', exp, 'deadbeef', 'test-secret', 1900), false);
});

test('computeMemberBadges and computeBmiSuggestion return accurate results', () => {
  const badges = computeMemberBadges({ totalCheckins: 1, streak: 3, totalWorkouts: 10, prCount: 2 });
  assert.equal(badges.filter((b) => b.earned).length, 4);
  const bmi = computeBmiSuggestion(180, 72);
  assert.ok(bmi && bmi.category === 'normal' && bmi.bmi === 22.2);
  assert.equal(computeBmiSuggestion(0, 72), null);
});
