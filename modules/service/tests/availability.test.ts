import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBookingIcs,
  buildCalendarDeepLinks,
  buildMonthGrid,
  buildSlotLockKeys,
  computeAvailableSlots,
  formatDigits,
  formatTime24h,
  isJalaliLeapYear,
  jalaliMonthLength,
  SATURDAY_FIRST_WEEKDAYS,
  toGregorian,
  toJalali,
} from '../src/index.ts';

test('Jalali leap year math handles 1403 (leap) vs 1404 (common) and round-trips cleanly', () => {
  assert.equal(isJalaliLeapYear(1403), true);
  assert.equal(isJalaliLeapYear(1404), false);
  assert.equal(jalaliMonthLength(1403, 12), 30);
  assert.equal(jalaliMonthLength(1404, 12), 29);

  // 1403-12-30 corresponds to 2025-03-20
  const leapEnd = toGregorian(1403, 12, 30);
  assert.deepEqual(leapEnd, { gy: 2025, gm: 3, gd: 20 });
  assert.deepEqual(toJalali(2025, 3, 20), { jy: 1403, jm: 12, jd: 30 });

  // 1404-01-01 corresponds to 2025-03-21 (Nowruz)
  const nowruz1404 = toGregorian(1404, 1, 1);
  assert.deepEqual(nowruz1404, { gy: 2025, gm: 3, gd: 21 });
  assert.deepEqual(toJalali(2025, 3, 21), { jy: 1404, jm: 1, jd: 1 });
});

test('buildMonthGrid uses Saturday-first columns and Persian numerals for labels', () => {
  assert.deepEqual([...SATURDAY_FIRST_WEEKDAYS], [6, 0, 1, 2, 3, 4, 5]);
  const grid = buildMonthGrid('persian', 1403, 12);
  assert.equal(grid.labelFa, 'اسفند ۱۴۰۳');
  assert.equal(grid.labelEn, 'اسفند 1403');
  assert.equal(grid.cells.length % 7, 0);
  const realDays = grid.cells.filter((c) => c.isCurrentMonth);
  assert.equal(realDays.length, 30);
  assert.equal(grid.cells[0]?.weekday, 6); // First column is Saturday (weekday=6)

  const greg = buildMonthGrid('gregorian', 2026, 12);
  assert.equal(greg.cells.filter((c) => c.isCurrentMonth).length, 31);
  assert.equal(greg.cells[0]?.weekday, 6);
  assert.equal(formatDigits('14:30', 'fa'), '۱۴:۳۰');
  assert.equal(formatTime24h('2026-12-10T10:30:00.000Z', 'UTC', 'en'), '10:30');
});

test('computeAvailableSlots enforces schedules, breaks, exceptions, buffers, multi-service duration, and resources', () => {
  // 2026-12-10 is Thursday (JS UTC day = 4)
  const dateIso = '2026-12-10';
  const baseServices = [
    {
      catalog_item_id: 'svc_cut',
      duration_minutes: 60,
      buffer_before_minutes: 15,
      buffer_after_minutes: 15,
      min_notice_minutes: 60,
      max_horizon_days: 30,
      slot_granularity_minutes: 30,
      requires_resource_id: 'res_room_1',
    },
    {
      catalog_item_id: 'svc_color',
      duration_minutes: 30,
      buffer_before_minutes: 0,
      buffer_after_minutes: 15,
      min_notice_minutes: 60,
      max_horizon_days: 30,
      slot_granularity_minutes: 30,
      requires_resource_id: null,
    },
  ];

  // Combined service duration = 60 + 30 = 90min, buffer_before = 15, buffer_after = 15
  // Staff stf_1 works 09:00-17:00 with lunch break 12:00-13:00; stf_2 has day off exception
  const slots = computeAvailableSlots({
    dateIso,
    nowIso: '2026-12-10T07:30:00.000Z',
    timeZone: 'UTC',
    enforceNoticeAndHorizon: true,
    services: baseServices,
    eligibleStaffIds: ['stf_1', 'stf_2'],
    schedules: [
      { staff_id: 'stf_1', weekday: 4, start_time: '09:00', end_time: '17:00', is_off: 0 },
      { staff_id: 'stf_2', weekday: 4, start_time: '09:00', end_time: '17:00', is_off: 0 },
    ],
    breaks: [{ staff_id: 'stf_1', weekday: 4, start_time: '12:00', end_time: '13:00' }],
    exceptions: [{ target_type: 'staff', target_id: 'stf_2', date_iso: dateIso, is_closed: 1 }],
    existingBookings: [
      // Resource occupied by another booking 14:00-15:00
      { staff_id: 'stf_other', resource_id: 'res_room_1', start_at: '2026-12-10T14:00:00.000Z', end_at: '2026-12-10T15:00:00.000Z' },
    ],
    activeHolds: [],
  });

  const byStart = new Map(slots.map((s) => [s.start_at.slice(11, 16), s]));
  // 08:00 isn't generated; 09:00 passes min_notice (07:30 + 60m = 08:30 <= 09:00)
  assert.equal(byStart.get('09:00')?.available, true);
  assert.equal(byStart.get('09:00')?.end_at.slice(11, 16), '10:30');
  assert.deepEqual(byStart.get('09:00')?.staff_ids, ['stf_1']);
  assert.equal(byStart.get('09:00')?.resource_id, 'res_room_1');

  // 11:00..12:30 overlaps break 12:00-13:00
  assert.equal(byStart.get('11:00')?.available, false);
  // 13:30..15:00 overlaps resource booking 14:00-15:00
  assert.equal(byStart.get('13:30')?.available, false);
  assert.equal(byStart.get('13:30')?.reason, 'resource_busy');
  // 15:30..17:00 fits cleanly inside working hours and outside break/resource
  assert.equal(byStart.get('15:30')?.available, true);

  // Business-wide closed holiday empties all slots
  const closed = computeAvailableSlots({
    dateIso,
    timeZone: 'UTC',
    services: [baseServices[0]],
    eligibleStaffIds: ['stf_1'],
    schedules: [{ staff_id: 'stf_1', weekday: 4, start_time: '09:00', end_time: '17:00', is_off: 0 }],
    breaks: [],
    exceptions: [{ target_type: 'business', target_id: 'all', date_iso: dateIso, is_closed: 1 }],
    existingBookings: [],
    activeHolds: [],
  });
  assert.equal(closed.length, 0);

  // Horizon enforcement returns [] when date is further than max_horizon_days
  const tooFar = computeAvailableSlots({
    dateIso: '2027-06-01',
    nowIso: '2026-12-10T07:30:00.000Z',
    enforceNoticeAndHorizon: true,
    services: [baseServices[0]],
    eligibleStaffIds: ['stf_1'],
    schedules: [{ staff_id: 'stf_1', weekday: 2, start_time: '09:00', end_time: '17:00', is_off: 0 }],
    breaks: [],
    exceptions: [],
    existingBookings: [],
    activeHolds: [],
  });
  assert.equal(tooFar.length, 0);
});

test('buildSlotLockKeys and buildBookingIcs produce deterministic keys and valid RFC-5545 output', () => {
  const keys = buildSlotLockKeys(
    [
      { type: 'staff', id: 'stf_1' },
      { type: 'resource', id: 'res_1' },
    ],
    Date.parse('2026-12-10T10:00:00.000Z'),
    Date.parse('2026-12-10T10:15:00.000Z'),
  );
  // 15 mins = 3 buckets of 5 mins * 2 scopes = 6 keys
  assert.equal(keys.length, 6);

  const ics = buildBookingIcs({
    id: 'bkg_123',
    summary: 'Haircut; Studio A',
    description: 'Notes line 1\nLine 2',
    location: 'Tehran, Valiasr',
    startAt: '2026-12-10T10:00:00.000Z',
    endAt: '2026-12-10T11:00:00.000Z',
  });
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /UID:bkg_123@chth\.app/);
  assert.match(ics, /DTSTART:20261210T100000Z/);
  assert.match(ics, /DTEND:20261210T110000Z/);
  assert.match(ics, /SUMMARY:Haircut\\; Studio A/);
  assert.match(ics, /DESCRIPTION:Notes line 1\\nLine 2/);
  assert.match(ics, /END:VCALENDAR/);

  const links = buildCalendarDeepLinks({
    summary: 'Consult',
    startAt: '2026-12-10T10:00:00.000Z',
    endAt: '2026-12-10T11:00:00.000Z',
  });
  assert.ok(links.google.includes('calendar.google.com'));
  assert.ok(links.outlook.includes('outlook.live.com'));
});
