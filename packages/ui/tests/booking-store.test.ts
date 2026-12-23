import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  bookingStatusLabel,
  bookingStatusTone,
  buildJalaliDateStrip,
  getInitials,
} from '../src/booking/types.ts';
import {
  deriveStockBadge,
  fulfillmentStatusLabel,
  fulfillmentStatusSteps,
} from '../src/store/types.ts';

test('buildJalaliDateStrip returns Persian digits and month names in fa and Gregorian in en', () => {
  const faDays = buildJalaliDateStrip('2026-12-24', 14, 'fa');
  assert.equal(faDays.length, 14);
  assert.equal(faDays[0]!.isoDate, '2026-12-24');
  assert.equal(faDays[0]!.monthLabel, 'دی');
  assert.match(faDays[0]!.dayLabel, /[۰-۹]/);

  const enDays = buildJalaliDateStrip('2026-12-24', 5, 'en');
  assert.equal(enDays.length, 5);
  assert.equal(enDays[0]!.monthLabel, 'Dec');
  assert.equal(enDays[0]!.dayLabel, '24');
});

test('bookingStatusLabel, bookingStatusTone, and getInitials behave accurately', () => {
  assert.equal(bookingStatusLabel('confirmed', 'fa'), 'تأیید شده');
  assert.equal(bookingStatusLabel('no_show', 'en'), 'No show');
  assert.equal(bookingStatusTone('confirmed'), 'positive');
  assert.equal(bookingStatusTone('checked_in'), 'accent');
  assert.equal(bookingStatusTone('pending'), 'warning');
  assert.equal(bookingStatusTone('cancelled'), 'danger');
  assert.equal(getInitials('Sara Sample'), 'SS');
  assert.equal(getInitials(''), '?');
});

test('deriveStockBadge handles in stock, low stock, backorder, and sold out', () => {
  assert.equal(deriveStockBadge({ stockQty: 20 }, 'fa').state, 'in_stock');
  const low = deriveStockBadge({ stockQty: 3, lowStockThreshold: 5 }, 'fa');
  assert.equal(low.state, 'low_stock');
  assert.equal(low.tone, 'warning');
  assert.ok(low.label.includes('۳'));
  assert.equal(deriveStockBadge({ stockQty: 0, allowBackorder: true }, 'en').state, 'backorder');
  assert.equal(deriveStockBadge({ stockQty: 0, allowBackorder: false }, 'fa').state, 'sold_out');
  assert.equal(deriveStockBadge({ soldOut: true }, 'en').state, 'sold_out');
});

test('fulfillmentStatusSteps and fulfillmentStatusLabel handle normal and cancelled flows', () => {
  const steps = fulfillmentStatusSteps('shipped', 'fa');
  assert.equal(steps.length, 4);
  assert.equal(steps[0]!.done, true);
  assert.equal(steps[1]!.done, true);
  assert.equal(steps[2]!.active, true);
  assert.equal(steps[3]!.active, false);

  const cancelled = fulfillmentStatusSteps('cancelled', 'en');
  assert.equal(cancelled.length, 2);
  assert.equal(cancelled[1]!.label, 'Cancelled');
  assert.equal(fulfillmentStatusLabel('packing', 'fa'), 'در حال بسته‌بندی');
});

test('booking-store.css uses logical CSS properties only', () => {
  const cssPath = fileURLToPath(new URL('../src/styles/booking-store.css', import.meta.url));
  const css = readFileSync(cssPath, 'utf8');
  assert.doesNotMatch(css, /\b(margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/);
});
