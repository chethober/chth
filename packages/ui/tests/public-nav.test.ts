import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PUBLIC_COPY } from '../src/public/copy.ts';

test('PUBLIC_COPY includes fa and en labels for public navigation, cart, and navbar icons', () => {
  const required = [
    'navHome',
    'navStore',
    'navJournal',
    'navAbout',
    'cart',
    'primaryNav',
    'switchLanguage',
    'toggleTheme',
    'signIn',
    'signOut',
    'dailyPanel',
    'adminPanel',
  ] as const;

  for (const key of required) {
    assert.ok(PUBLIC_COPY.fa[key], `missing fa.${key}`);
    assert.ok(PUBLIC_COPY.en[key], `missing en.${key}`);
  }

  assert.deepEqual(
    [PUBLIC_COPY.fa.navHome, PUBLIC_COPY.fa.navStore, PUBLIC_COPY.fa.navJournal, PUBLIC_COPY.fa.navAbout],
    ['خانه', 'فروشگاه', 'مجله', 'درباره'],
  );
  assert.deepEqual(
    [PUBLIC_COPY.en.navHome, PUBLIC_COPY.en.navStore, PUBLIC_COPY.en.navJournal, PUBLIC_COPY.en.navAbout],
    ['Home', 'Store', 'Journal', 'About'],
  );
});
