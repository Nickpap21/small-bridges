import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests run against the built app, the same files a tablet would
 * get. Every test runs at two sizes: the child's tablet and the parent's
 * phone, both with touch.
 *
 * CHROMIUM_PATH lets a machine with its own Chromium use it; CI installs the
 * browser that matches this Playwright version and leaves it unset.
 */
const chromium = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'el-GR',
    timezoneId: 'Europe/Athens',
    hasTouch: true,
    trace: 'off',
    screenshot: 'only-on-failure',
    // The browser's own stand-in for a microphone, so the recording tests need no real one and no one to say yes.
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'], ...(chromium ? { executablePath: chromium } : {}) },
  },
  projects: [
    { name: 'tablet', use: { browserName: 'chromium', viewport: { width: 1180, height: 820 } } },
    { name: 'phone', use: { browserName: 'chromium', viewport: { width: 390, height: 844 } } },
  ],
  webServer: [
    // The real API on a database inside its own process, with mail kept in memory (apps/api/src/e2e-server.ts).
    {
      command: 'pnpm --filter @small-bridges/api e2e-server',
      url: 'http://127.0.0.1:8788/health',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm preview',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
