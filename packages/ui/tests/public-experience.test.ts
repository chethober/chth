import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesPublicMenuFilters, parseItemAttributes, pickSpinWinner } from '../src/public/filters.ts';
import { buildPickupSlots, pickupAtIso } from '../src/public/pickup.ts';
import { PUBLIC_COPY } from '../src/public/copy.ts';
import { toggleSavedItemId } from '../src/public/favorites.ts';

test('public copy ships fa and en for the cafe public features', () => {
  assert.equal(PUBLIC_COPY.fa.cantDecide, 'نمی‌دونی چی سفارش بدی؟');
  assert.equal(PUBLIC_COPY.fa.spin, 'بچرخون');
  assert.equal(PUBLIC_COPY.fa.saved, 'ذخیره‌شده');
  assert.equal(PUBLIC_COPY.fa.availableNow, 'موجود الان');
  assert.equal(PUBLIC_COPY.en.cantDecide, "Can't decide?");
  assert.equal(PUBLIC_COPY.en.saved, 'Saved');
});

test('attribute JSON exposes dietary labels and allergens', () => {
  const parsed = parseItemAttributes('{"dietary_labels":"vegan, vegetarian","allergens":["milk","nuts"]}');
  assert.equal(parsed.dietaryLabels, 'vegan, vegetarian');
  assert.equal(parsed.allergens, 'milk, nuts');
});

test('saved, stock, dietary, and allergen filters narrow the public menu', () => {
  const latte = {
    id: 'latte',
    name: 'Latte',
    isInStock: true,
    attributesJson: '{"dietary_labels":"vegetarian","allergens":"milk"}',
  };
  const cake = {
    id: 'cake',
    name: 'Cake',
    isInStock: false,
    attributesJson: '{"dietary_labels":"vegetarian","allergens":"egg,gluten"}',
  };
  assert.equal(matchesPublicMenuFilters(latte, { onlyInStock: true }), true);
  assert.equal(matchesPublicMenuFilters(cake, { onlyInStock: true }), false);
  assert.equal(matchesPublicMenuFilters(latte, { onlySaved: true, savedIds: ['cake'] }), false);
  assert.equal(matchesPublicMenuFilters(latte, { dietary: 'vegetarian' }), true);
  assert.equal(matchesPublicMenuFilters(latte, { allergen: 'milk' }), false);
  assert.equal(matchesPublicMenuFilters(cake, { allergen: 'milk' }), true);
});

test('spin reel lands on an available item and prefers a different one', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const winner = pickSpinWinner(items, 'a', () => 0);
  assert.equal(winner?.id, 'b');
  assert.equal(pickSpinWinner([], 'a'), null);
});

test('pickup slots stay inside opening hours on a 15-minute grid', () => {
  const now = new Date('2026-12-27T10:07:00');
  const slots = buildPickupSlots(
    [{ weekday: now.getDay(), open_time: '08:00', close_time: '12:00', is_closed: 0 }],
    now,
    15,
    15,
  );
  assert.ok(slots.length > 0);
  assert.equal(slots[0], '10:30');
  assert.equal(slots.at(-1), '12:00');
  assert.equal(buildPickupSlots([{ weekday: now.getDay(), is_closed: 1 }], now).length, 0);
  assert.ok(pickupAtIso('10:30', now));
});

test('saved item toggle is idempotent in both directions', () => {
  const memory = new Map<string, string>();
  const store = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => { memory.set(key, value); },
  };
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true });
  assert.deepEqual(toggleSavedItemId('latte', []), ['latte']);
  assert.deepEqual(toggleSavedItemId('latte', ['latte']), []);
});
