import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const root = resolve(import.meta.dirname, '../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

test('Phase 7: shared landing components and icons are exported from @chth/ui', () => {
  const mkt = read('packages/ui/src/marketing/index.tsx');
  for (const name of [
    'LandingHeroSection',
    'LandingTabbedDemo',
    'LandingPreviewWindow',
    'LandingCodeBlock',
    'LandingCardGrid',
    'LandingCard',
    'LandingCheckIcon',
    'VerticalIcon',
    'ModuleIcon',
    'AdVerticalIcon',
  ]) {
    assert.match(mkt, new RegExp(`export\\s+(?:function|const|\\{[^}]*\\b${name}\\b)`), `missing export ${name}`);
  }
  assert.match(mkt, /HeroTabs/, 'LandingTabbedDemo and LandingCodeBlock must use HeroTabs');
  assert.match(mkt, /dir="ltr"/, 'LandingCodeBlock must force LTR on code blocks');
  assert.match(mkt, /aria-live="polite"/, 'LandingCodeBlock copy confirmation must announce via aria-live');
});

test('Phase 7: both landings use shared components and remove duplicated ld-* CSS', () => {
  const appLanding = read('apps/chth-app/src/web/Landing.tsx');
  const adApp = read('apps/chth-ad/src/web/App.tsx');
  for (const comp of ['LandingHeroSection', 'LandingTabbedDemo', 'LandingPreviewWindow', 'LandingCodeBlock', 'LandingCardGrid', 'LandingCard']) {
    assert.ok(appLanding.includes(comp), `chth-app Landing.tsx missing ${comp}`);
    assert.ok(adApp.includes(comp), `chth-ad App.tsx missing ${comp}`);
  }

  const appCss = read('apps/chth-app/src/web/index.css');
  const adCss = read('apps/chth-ad/src/web/index.css');
  for (const cls of ['.ld-hero {', '.ld-white-panel {', '.ld-code-panel {', '.ld-card-grid {', '.ld-console-cta {']) {
    assert.ok(!appCss.includes(cls), `duplicated ${cls} still in chth-app index.css`);
    assert.ok(!adCss.includes(cls), `duplicated ${cls} still in chth-ad index.css`);
  }
});

test('Phase 7: marketing.css enforces Persian line-heights, zero tracking, and product-on-accent contrast', () => {
  const css = read('packages/ui/src/styles/marketing.css');
  assert.match(css, /color:\s*var\(--chth-product-on-accent/, 'CTA button must use --chth-product-on-accent');
  assert.ok(!css.includes('#556dff'), 'stale #556dff hover color must be removed');
  assert.match(css, /\[dir='rtl'\]\s*\.ld-hero__title[\s\S]*?line-height:\s*1\.5[0-9]?\s*;/, 'RTL hero title line-height must be >= 1.5');
  assert.match(css, /\[dir='rtl'\]\s*\.ld-heading[\s\S]*?line-height:\s*1\.5[0-9]?\s*;/, 'RTL heading line-height must be >= 1.5');
  assert.match(css, /\[dir='rtl'\]\s*\.ld-hero__lede[\s\S]*?line-height:\s*1\.7[0-9]?\s*;/, 'RTL body/lede line-height must be >= 1.7');
  assert.match(css, /letter-spacing:\s*0\s*;/, 'RTL Persian text must have zero letter-spacing');
});

test('Phase 7: Graphics.tsx and AdGraphics.tsx re-export shared icons without duplicating SVGs', () => {
  const appG = read('apps/chth-app/src/web/Graphics.tsx');
  const adG = read('apps/chth-ad/src/web/AdGraphics.tsx');
  assert.match(appG, /export\s*\{\s*ModuleIcon,\s*VerticalIcon\s*\}\s*from\s*'@chth\/ui'/);
  assert.match(adG, /export\s*\{\s*AdVerticalIcon\s*\}\s*from\s*'@chth\/ui'/);
});
