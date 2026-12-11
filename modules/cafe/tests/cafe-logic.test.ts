import test from 'node:test';
import assert from 'node:assert/strict';
import fa from '../src/i18n/fa.json' with { type: 'json' };
import en from '../src/i18n/en.json' with { type: 'json' };
import {
  buildThermalReceiptHtml,
  computeClubTier,
  computeDeliveryQuote,
  computePrepForecast,
  computeStampProgress,
  ConsoleSmsProvider,
  generateScheduledSlots,
  isItemAvailableNow,
  normalizePersianPhone,
  normalizeSearchText,
  toPersianDigits,
} from '../src/logic.ts';

test('normalizePersianPhone and search normalization handle Persian/Arabic digits', () => {
  assert.equal(normalizePersianPhone('۰۹۱۲-۳۴۵-۶۷۸۹'), '09123456789');
  assert.equal(normalizePersianPhone('+989123456789'), '09123456789');
  assert.equal(toPersianDigits(1234), '۱۲۳۴');
  assert.equal(normalizeSearchText('لاته كرامل\u200c گرم'), 'لاته کرامل گرم');
});

test('isItemAvailableNow enforces 86, zero stock, weekday, and time window', () => {
  assert.equal(isItemAvailableNow({ isSoldOut: true }, 600, 1), false);
  assert.equal(isItemAvailableNow({ stockQty: 0 }, 600, 1), false);
  assert.equal(isItemAvailableNow({ availDays: [2, 3], availStart: '08:00', availEnd: '12:00' }, 600, 1), false);
  assert.equal(isItemAvailableNow({ availDays: [1, 2], availStart: '08:00', availEnd: '12:00' }, 600, 1), true);
  assert.equal(isItemAvailableNow({ availStart: '08:00', availEnd: '12:00' }, 800, 1), false);
  assert.equal(isItemAvailableNow({ availStart: '20:00', availEnd: '02:00' }, 60, 1), true);
});

test('generateScheduledSlots respects prep time and 24h format', () => {
  const slots = generateScheduledSlots(20, 8 * 60, 12 * 60, 9 * 60 + 10, 30);
  assert.equal(slots[0], '09:30');
  assert.equal(slots[slots.length - 1], '12:00');
});

test('computeDeliveryQuote enforces minimums and free-over thresholds', () => {
  const zones = [{ name: 'Central', fee: 35000, minOrder: 150000, freeOver: 500000 }];
  assert.equal(computeDeliveryQuote(zones, 'Central', 100000).ok, false);
  assert.deepEqual(computeDeliveryQuote(zones, 'Central', 200000), { ok: true, fee: 35000, minOrder: 150000 });
  assert.deepEqual(computeDeliveryQuote(zones, 'Central', 600000), { ok: true, fee: 0, minOrder: 150000 });
});

test('club tiers, stamp cards, prep forecast, SMS stub, and thermal receipt work correctly', async () => {
  assert.equal(computeClubTier(2), 'bronze');
  assert.equal(computeClubTier(6), 'silver');
  assert.equal(computeClubTier(18), 'gold');
  assert.equal(computeClubTier(35), 'vip');
  assert.deepEqual(computeStampProgress(17, 8), { stamps: 17, target: 8, freeDrinksAvailable: 2, towardsNext: 1 });
  assert.deepEqual(computePrepForecast([{ itemName: 'Espresso', recent7dQty: 70 }], 1.15), [
    { itemName: 'Espresso', dailyAvg: 10, recommendedPrep: 12 },
  ]);
  const sms = await new ConsoleSmsProvider().sendOtp('09123456789', '4242');
  assert.equal(sms.ok, true);
  const receipt = buildThermalReceiptHtml({
    businessName: 'کافه نمونه',
    orderNumber: '#CF-101',
    trackingCode: 'CF-101',
    fulfillmentType: 'dine_in',
    tableLabel: 'T2',
    createdAt: '2026-12-10T12:00:00Z',
    items: [{ name: 'لاته', quantity: 2, total: 180000 }],
    totalAmount: 180000,
    paymentMethod: 'branch',
  }, 'fa');
  assert.match(receipt, /dir="rtl"/);
  assert.match(receipt, /#CF-101/);
});

test('i18n dictionaries only use lowercase snake_case keys and match identically', () => {
  const faKeys = Object.keys(fa).sort();
  const enKeys = Object.keys(en).sort();
  assert.deepEqual(faKeys, enKeys);
  for (const key of faKeys) {
    assert.match(key, /^[a-z0-9._]+$/);
  }
});
