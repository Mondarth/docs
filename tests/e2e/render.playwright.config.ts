import { defineConfig, devices } from '@playwright/test';

/**
 * The renderer, as a reader meets it: its fixture, built by mystmd and rendered (`pnpm --filter
 * @mondarth/myst-render build && pnpm --filter @mondarth/myst-render fixture`), served as a static host serves it, in
 * Chromium, Firefox and WebKit.
 */
export default defineConfig({
  testDir: 'render',
  fullyParallel: true,
  forbidOnly: process.env.CI !== undefined,
  retries: process.env.CI === undefined ? 0 : 1,
  outputDir: 'render-results',
  reporter:
    process.env.CI === undefined ? 'list' : [['list'], ['html', { open: 'never', outputFolder: 'render-report' }]],
  use: {
    baseURL: 'http://localhost:8092',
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
    // The fixture's output served one folder up, at /html/: its links are relative, so it reads the same anywhere.
    env: { PORT: '8092', DOCS_HTML: 'packages/myst-render/tests/fixture/_build' },
    url: 'http://localhost:8092/html/',
    reuseExistingServer: process.env.CI === undefined,
  },
});
