import { defineConfig, devices } from '@playwright/test';

/**
 * The Mondarth theme, as a reader meets it: this repository's documentation, built with the toolchain image
 * (`pnpm build:docs`), served as a static host serves it, in Chromium, Firefox and WebKit.
 */
export default defineConfig({
  testDir: '.',
  // The renderer's tests have a configuration of their own (render.playwright.config.ts).
  testIgnore: 'render/**',
  fullyParallel: true,
  forbidOnly: process.env.CI !== undefined,
  retries: process.env.CI === undefined ? 0 : 1,
  reporter: process.env.CI === undefined ? 'list' : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:8091',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'node tests/e2e/serve.ts',
    cwd: '../..',
    url: 'http://localhost:8091/',
    reuseExistingServer: process.env.CI === undefined,
  },
});
