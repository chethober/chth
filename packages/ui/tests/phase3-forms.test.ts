import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calendarDateToIso,
  isoTimeToTime,
  isoToCalendarDate,
  joinDateTime,
  normalizeDigitsInput,
  persianEsfandDays,
  splitDateTime,
  timeToIso,
} from '../src/react/date-utils.ts';
import { isJalaliLeapYear, jalaliMonthLength, toGregorian, toJalali } from '../src/jalali.ts';

const ROOT = path.resolve(import.meta.dirname, '../../..');

function walkFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (/\.(tsx|ts|jsx|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('PersianCalendar Esfand 29/30 leap-year handling matches jalali.ts', () => {
  const years = [1399, 1402, 1403, 1404, 1405, 1408];
  for (const jy of years) {
    const expected = isJalaliLeapYear(jy) ? 30 : 29;
    assert.equal(jalaliMonthLength(jy, 12), expected, `jalali.ts month length mismatch for ${jy}`);
    assert.equal(persianEsfandDays(jy), expected, `PersianCalendar Esfand days mismatch for ${jy}`);

    const lastGreg = toGregorian(jy, 12, expected);
    const iso = `${String(lastGreg.gy).padStart(4, '0')}-${String(lastGreg.gm).padStart(2, '0')}-${String(lastGreg.gd).padStart(2, '0')}`;
    const calDate = isoToCalendarDate(iso, 'persian');
    assert.ok(calDate, `failed parsing ${iso}`);
    assert.equal(calDate.year, jy);
    assert.equal(calDate.month, 12);
    assert.equal(calDate.day, expected);
    assert.equal(calendarDateToIso(calDate), iso);

    const roundtrip = toJalali(lastGreg.gy, lastGreg.gm, lastGreg.gd);
    assert.deepEqual(roundtrip, { jy, jm: 12, jd: expected });
  }
});

test('digit normalization accepts Persian, Arabic-Indic, and Latin digits', () => {
  assert.equal(normalizeDigitsInput('۱۴۰۵-۰۹-۲۵'), '1405-09-25');
  assert.equal(normalizeDigitsInput('١٢٣٤٥٦٧٨٩٠'), '1234567890');
  assert.equal(normalizeDigitsInput('09:45'), '09:45');
  assert.equal(normalizeDigitsInput('۰۹:۴۵'), '09:45');
});

test('24-hour time and datetime split/join helpers roundtrip cleanly', () => {
  const t = isoTimeToTime('۱۸:۰۵');
  assert.ok(t);
  assert.equal(timeToIso(t), '18:05');
  assert.equal(isoTimeToTime('25:00'), null);
  assert.deepEqual(splitDateTime('2026-12-29T14:30'), { date: '2026-12-29', time: '14:30' });
  assert.equal(joinDateTime('2026-12-29', '۹:۳۰'.replace('۹', '09')), '2026-12-29T09:30');
  assert.equal(joinDateTime('2026-12-29', '۰۹:۳۰'), '2026-12-29T09:30');
});

test('no native date/time inputs or native/legacy selects remain in Phase 3 in-scope React screens', () => {
  const targets = [
    path.join(ROOT, 'apps/tenant-node/src'),
    path.join(ROOT, 'modules'),
    path.join(ROOT, 'packages/ui/src/booking'),
    path.join(ROOT, 'packages/ui/src/gym'),
    path.join(ROOT, 'packages/ui/src/store'),
    path.join(ROOT, 'packages/ui/src/public'),
    path.join(ROOT, 'apps/chth-app/src'),
    path.join(ROOT, 'apps/chth-ad/src'),
  ];
  const files = [
    ...targets.flatMap((d) => walkFiles(d)),
    path.join(ROOT, 'packages/ui/src/react/ExportDialog.tsx'),
    path.join(ROOT, 'packages/ui/src/react/primitives.tsx'),
  ];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    assert.ok(!/type="(date|time|datetime-local)"/.test(src), `native date/time input found in ${rel}`);
    if (!rel.endsWith('packages/ui/src/react/primitives.tsx')) {
      assert.ok(!/<select\b/.test(src), `native <select> found in ${rel}`);
      assert.ok(!/<Select\b/.test(src), `legacy <Select> found in ${rel}`);
    }
  }
});
