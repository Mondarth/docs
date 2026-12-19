import { defineConfig, devices } from '@playwright/test';

/**
 * This repository's documentation, as a reader meets it: built through the toolchain image made from this repository
 * (`pnpm build:docs`: mystmd, the site template, the renderer and the plugins, as every set's build goes), served as a
 * static host serves it, in Chromium, Firefox and WebKit. The renderer's own tests (render.playwright.config.ts) build
 * its fixture without the image; these show the image's output works in a browser.
 */
export default defineConfig({
  testDir: 'docs',
  fullyParallel: true,
  forbidOnly: process.env.CI !== undefined,
  retries: process.env.CI === undefined ? 0 : 1,
  outputDir: 'docs-results',
  reporter:
    process.env.CI === undefined ? 'list' : [['list'], ['html', { open: 'never', outputFolder: 'docs-report' }]],
  use: {
    baseURL: 'http://localhost:8093',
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
    // The build served one folder down, at /html/, as GitHub Pages serves it under the repository's name.
    env: { PORT: '8093', DOCS_HTML: 'docs/_build' },
    url: 'http://localhost:8093/html/',
    reuseExistingServer: process.env.CI === undefined,
  },
});
