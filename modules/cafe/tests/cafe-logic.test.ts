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
  computePromotionDiscount,
  formatToman,
  generateScheduledSlots,
  isCafeOpenNow,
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

test('isCafeOpenNow handles open, closed, and overnight hours', () => {
  const sampleDate = new Date(2026, 11, 21, 10, 30); // Monday 10:30 local
  const wd = sampleDate.getDay();
  assert.equal(isCafeOpenNow([{ weekday: wd, open_time: '08:00', close_time: '22:00', is_closed: 0 }], sampleDate).open, true);
  assert.equal(isCafeOpenNow([{ weekday: wd, open_time: '12:00', close_time: '22:00', is_closed: 0 }], sampleDate).open, false);
  assert.equal(isCafeOpenNow([{ weekday: wd, open_time: '08:00', close_time: '22:00', is_closed: 1 }], sampleDate).open, false);
  assert.equal(isCafeOpenNow([{ weekday: wd, open_time: '18:00', close_time: '11:00', is_closed: 0 }], sampleDate).open, true);
});

test('computePromotionDiscount supports percent, fixed, category, and item scoping', () => {
  const lines = [
    { catalog_item_id: 'itm_1', category_id: 'cat_coffee', line_total: 200000 },
    { catalog_item_id: 'itm_2', category_id: 'cat_cake', line_total: 100000 },
  ];
  const now = new Date('2026-12-23T10:00:00Z');
  const res = computePromotionDiscount(
    [
      { name: 'Coffee 10%', kind: 'percent', value: 10, category_ids: '["cat_coffee"]', active: 1 },
      { name: 'Cake 15k', kind: 'fixed', value: 15000, item_ids: '["itm_2"]', active: 1 },
      { name: 'Inactive', kind: 'percent', value: 50, active: 0 },
    ],
    lines,
    now,
  );
  assert.equal(res.discount, 35000);
  assert.deepEqual(res.appliedNames, ['Coffee 10%', 'Cake 15k']);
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

test('club tiers, stamp cards, prep forecast, SMS stub, formatToman, and escaped thermal receipt work correctly', async () => {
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
  assert.match(formatToman(120000, 'fa'), /تومان/);
  assert.match(formatToman(120000, 'en'), /Toman/);
  const receipt = buildThermalReceiptHtml({
    businessName: 'کافه <b>نمونه</b>',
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
  assert.ok(receipt.includes('&lt;b&gt;نمونه&lt;/b&gt;'));
  assert.ok(!receipt.includes('<b>نمونه</b>'));
});

test('i18n dictionaries only use lowercase snake_case keys and match identically', () => {
  const faKeys = Object.keys(fa).sort();
  const enKeys = Object.keys(en).sort();
  assert.deepEqual(faKeys, enKeys);
  for (const key of faKeys) {
    assert.match(key, /^[a-z0-9._]+$/);
  }
});
