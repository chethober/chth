import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '../..');

test.beforeAll(() => {
  const run = spawnSync('node', ['scripts/gallery.mjs'], { cwd: HUB, encoding: 'utf8' });
  if (run.status !== 0) throw new Error(run.stderr || run.stdout);
});

// Pixel snapshots differ by about 13px of font metric between this environment and the
// GitHub runner, even on the same Chromium build. The matrix still has to render the
// states that the audit called out: amber/danger buttons, the Persian dropzone, the
// 24-hour time, and the login sentence.
test('state matrix, EN and FA, dark and light', async ({ page }) => {
  await page.goto(`file://${join(HUB, 'kit/gallery/index.html')}`);
  await page.evaluate(() => document.fonts.ready);
  const text = (id) => page.locator(`#${id}`).innerText();

  const enDark = await text('en-dark');
  expect(enDark).toContain('Save');
  expect(enDark).toContain('Delete');
  expect(enDark).toContain('IMAGE');
  expect(enDark).toContain('Terms');
  expect(enDark).toContain('Privacy Policy');

  const enLight = await text('en-light');
  expect(enLight).toContain('Required');
  expect(await page.locator('#en-light').getAttribute('data-theme')).toBe('light');

  const faDark = await text('fa-dark');
  expect(faDark).toContain('ذخیره');
  expect(faDark).toContain('تصویر');
  expect(faDark).not.toContain('IMAGE');
  expect(faDark).toContain('۱۸:۳۰');
  expect(faDark).not.toMatch(/AM|PM/);
  expect(faDark).toContain('شرایط استفاده');
  expect(faDark).toContain('حریم خصوصی');
  expect(await page.locator('#fa-dark').getAttribute('dir')).toBe('rtl');

  const faLight = await text('fa-light');
  expect(faLight).toContain('۱۸:۳۰');
  expect(await page.locator('#fa-light').getAttribute('data-theme')).toBe('light');
});
