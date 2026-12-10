import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/visual',
  snapshotPathTemplate: '{testDir}/snapshots/{arg}{ext}',
  fullyParallel: false,
  retries: 0,
  use: {
    viewport: { width: 480, height: 720 },
    deviceScaleFactor: 1,
    // The GitHub runner and this environment both use Playwright's Chromium.
  },
});
