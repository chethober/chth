import assert from 'node:assert/strict';
import { test } from 'node:test';
import { languageToggleHtml } from '../src/kit/language-menu.js';
import { loginPageHtml } from '../src/kit/auth.js';

test('language toggle HTML is an icon with an accessible name', () => {
  const html = languageToggleHtml('fa');
  assert.match(html, /chth-lang-toggle/);
  assert.match(html, /<svg /);
  assert.match(html, /aria-label="English"/);
  assert.doesNotMatch(html, />EN</);
  assert.doesNotMatch(html, />فا</);

  const en = languageToggleHtml('en');
  assert.match(en, /aria-label="فارسی"/);
  assert.match(en, /<svg /);
});

test('sign-in page uses the provided stylesheet and brand link', () => {
  const mounted = loginPageHtml('fa', { cssHref: '/id/assets/brand.css', leadHref: '/id' });
  assert.match(mounted, /href="\/id\/assets\/brand.css"/);
  assert.match(mounted, /class="chth-nav__lead" href="\/id"/);
  assert.doesNotMatch(mounted, /href="https:\/\/id\.chth\.wtf"/);

  const legacy = loginPageHtml('en', { cssHref: '/assets/brand.css', leadHref: '/' });
  assert.match(legacy, /href="\/assets\/brand.css"/);
  assert.match(legacy, /class="chth-nav__lead" href="\/"/);
});
