import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currencyLabel, DEFAULT_CURRENCY, formatCents, formatMoney } from '../src/money.ts';

test('default currency is IRT shown as تومان/Toman', () => {
  assert.equal(DEFAULT_CURRENCY, 'IRT');
  assert.equal(currencyLabel(undefined, 'fa'), 'تومان');
  assert.equal(currencyLabel('IRT', 'fa'), 'تومان');
  assert.equal(currencyLabel('IRT', 'en'), 'Toman');
  assert.equal(currencyLabel('IRR', 'fa'), 'تومان');
  assert.equal(currencyLabel('IRR', 'en'), 'Toman');
  assert.equal(currencyLabel('تومان', 'fa'), 'تومان');
  assert.equal(currencyLabel('€', 'en'), '€');
});

test('formatMoney formats Iranian تومان with Persian digits in fa and Western digits in en', () => {
  assert.equal(formatMoney(120000, { locale: 'fa' }), '۱۲۰,۰۰۰ تومان');
  assert.equal(formatMoney(120000, { currency: 'IRT', locale: 'en' }), '120,000 Toman');
  assert.equal(formatMoney(85000.6, { currency: 'تومان', locale: 'fa' }), '۸۵,۰۰۱ تومان');
  assert.equal(formatMoney(-2500, { currency: 'IRT', locale: 'fa' }), '−۲,۵۰۰ تومان');
  assert.equal(formatMoney(-0.4, { currency: 'IRT', locale: 'fa' }), '۰ تومان');
  assert.equal(formatMoney(45000, { currency: 'IRR', locale: 'fa' }), '۴۵,۰۰۰ تومان');
});

test('formatMoney preserves decimals for non-Toman currencies and formatCents divides by 100', () => {
  assert.equal(formatMoney(12.5, { currency: '€', locale: 'en' }), '€12.50');
  assert.equal(formatMoney(12, { currency: '€', locale: 'en', trimZeros: true }), '€12');
  assert.equal(formatCents(12500000, { currency: 'IRT', locale: 'fa' }), '۱۲۵,۰۰۰ تومان');
  assert.equal(formatCents(1250, { currency: '€', locale: 'en' }), '€12.50');
});
