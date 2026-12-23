import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateStoreCheckout,
  exportStoreCsv,
  formatJalaliDateTime,
  formatToman,
  normalizePersianSearch,
  parseForgivingPrice,
  parseStoreCsv,
  toPersianDigits,
} from '../src/index.ts';

test('normalizePersianSearch unifies Arabic yeh/kaf, ZWNJ, diacritics, and digits', () => {
  assert.equal(normalizePersianSearch('قهوه‌ساز  اسپرسو ي ك ١٢۳'), 'قهوه ساز اسپرسو ی ک 123');
  assert.equal(toPersianDigits('450000'), '۴۵۰۰۰۰');
  assert.equal(formatToman(1250000, 'fa'), '۱,۲۵۰,۰۰۰ تومان');
  assert.equal(formatToman(1250000, 'en'), '1,250,000 Toman');
  assert.equal(formatToman(1250000, 'fa', 'IRT'), '۱,۲۵۰,۰۰۰ تومان');
  assert.equal(formatToman(1250000, 'en', 'IRR'), '1,250,000 Toman');
});

test('parseForgivingPrice parses shorthand, Persian numerals/words, and price-on-request', () => {
  assert.deepEqual(parseForgivingPrice('1.25m'), { price: 1_250_000, priceOnRequest: false });
  assert.deepEqual(parseForgivingPrice('850k'), { price: 850_000, priceOnRequest: false });
  assert.deepEqual(parseForgivingPrice('۱٬۲۵۰٬۰۰۰'), { price: 1_250_000, priceOnRequest: false });
  assert.deepEqual(parseForgivingPrice('۱.۲۵ میلیون'), { price: 1_250_000, priceOnRequest: false });
  assert.deepEqual(parseForgivingPrice('۸۵۰ هزار'), { price: 850_000, priceOnRequest: false });
  assert.deepEqual(parseForgivingPrice('توافقی'), { price: null, priceOnRequest: true });
  assert.deepEqual(parseForgivingPrice('on request'), { price: null, priceOnRequest: true });
});

test('calculateStoreCheckout computes subtotal, coupon discount, free-shipping progress, tax, and total', () => {
  const res = calculateStoreCheckout({
    lines: [
      { catalog_item_id: 'itm_1', category_id: 'cat_1', name: 'ماگ سرامیکی', unit_price: 400_000, quantity: 2 },
    ],
    coupon: { id: 'prm_1', name: 'OFF20', kind: 'percent', value: 20, active: 1 },
    shippingZone: { id: 'shpz_1', name: 'تهران', flat_rate: 50_000, free_over_subtotal: 1_000_000 },
    taxRate: 0.09,
  });

  // subtotal 800_000, 20% off => 640_000 (< 1_000_000 so shipping 50_000 applies), tax 9% of 690_000 = 62_100
  assert.equal(res.subtotal, 800_000);
  assert.equal(res.discountAmount, 160_000);
  assert.equal(res.shippingFee, 50_000);
  assert.equal(res.freeShippingRemaining, 360_000);
  assert.equal(res.freeShippingProgressPct, 64);
  assert.equal(res.taxAmount, 62_100);
  assert.equal(res.totalAmount, 752_100);

  // Free shipping triggers once after-discount subtotal >= 1_000_000
  const free = calculateStoreCheckout({
    lines: [{ catalog_item_id: 'itm_1', name: 'ماگ', unit_price: 1_200_000, quantity: 1 }],
    shippingZone: { id: 'shpz_1', name: 'تهران', flat_rate: 50_000, free_over_subtotal: 1_000_000 },
  });
  assert.equal(free.shippingFee, 0);
  assert.equal(free.freeShippingRemaining, 0);
  assert.equal(free.freeShippingProgressPct, 100);
});

test('CSV export/import and Jalali formatter round-trip accurately', () => {
  const csv = exportStoreCsv([
    {
      catalog_item_id: 'itm_bag',
      variant_id: 'svar_1',
      sku: 'BAG-BLK',
      name: 'کیف چرمی، دستی',
      title_fa: 'مشکی',
      price: 950_000,
      stock_qty: 7,
      price_on_request: false,
    },
  ]);
  const parsed = parseStoreCsv(csv);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]?.catalog_item_id, 'itm_bag');
  assert.equal(parsed[0]?.variant_id, 'svar_1');
  assert.equal(parsed[0]?.name, 'کیف چرمی، دستی');
  assert.equal(parsed[0]?.price, 950_000);
  assert.equal(parsed[0]?.stock_qty, 7);

  const j = formatJalaliDateTime('2025-03-21T08:30:00.000Z', 'fa', 'Asia/Tehran');
  assert.match(j, /^۱۴۰۴\/۰۱\/۰۱ · ۱۲:۰۰$/);
});
