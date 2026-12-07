import { defineConfig, devices } from '@playwright/test';

// Browser tests of the built page with synthetic page data inside (tests/e2e/setup.ts), opened from disk.
export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/setup.ts',
  fullyParallel: true,
  reporter: [['list']],
  use: { trace: 'off' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], browserName: 'chromium' } }
  ]
});
