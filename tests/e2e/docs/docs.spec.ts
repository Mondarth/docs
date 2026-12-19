import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

/**
 * This repository's documentation, as the toolchain image builds it, served at /html/ rather than at the host's root,
 * as GitHub Pages serves it. What the renderer's own tests cover on its fixture is not repeated: these check what only
 * a set's real build shows, that its pages, their styles, scripts and search work wherever they are served from.
 */
const AT = '/html';

/**
 * What went wrong as the page loaded: what the browser reported as an error, and every request of the set's that
 * failed (a style, a script, the search index), as a page can look right and still be missing its parts.
 * @param page - The page
 * @returns The problems, as they happen
 */
function problemsOf(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('response', response => {
    if (new URL(response.url()).pathname.startsWith(`${AT}/`) && response.status() >= 400) {
      problems.push(`${String(response.status())} ${response.url()}`);
    }
  });
  page.on('requestfailed', request => problems.push(`failed ${request.url()}`));
  return problems;
}

const PAGES = ['/', '/developer/', '/developer/design/', '/developer/myst-render-coverage/', '/developer/deploy/'];

test('every page loads, styled, in the Mondarth shell, with nothing missing or failing', async ({ page }) => {
  const problems = problemsOf(page);
  for (const path of PAGES) {
    await page.goto(`${AT}${path}`);
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
    await expect(page.getByRole('link', { name: 'Mondarth Docs: home' }), path).toBeVisible();
    // The theme's stylesheet applies: the shell's design tokens are there.
    const token = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--mdr-color-surface'),
    );
    expect(token.trim(), path).not.toBe('');
  }
  const footer = page.getByRole('contentinfo');
  await expect(footer).toContainText('Version dev');
  // An internal set's: no way to sign in, as it is published to GitHub Pages.
  await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('the contents lead through the documentation, the page being read marked', async ({ page }) => {
  const problems = problemsOf(page);
  await page.goto(`${AT}/developer/`);
  await page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: 'Design' }).click();
  await expect(page).toHaveURL(/\/html\/developer\/design\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Design' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: 'Design' }),
  ).toHaveAttribute('aria-current', 'page');
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: /Next/ }).click();
  await expect(page).toHaveURL(/\/html\/developer\/myst-render\/$/);
  expect(problems).toEqual([]);
});

test('search finds a page of the documentation, and leads to it', async ({ page }) => {
  const problems = problemsOf(page);
  await page.goto(`${AT}/developer/`);
  await page.getByRole('searchbox', { name: 'Search the documentation' }).fill('SWAG');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/html\/search\/\?q=SWAG$/);
  const results = page.locator('#search-results');
  await expect(results).toContainText('Pages found for “SWAG”');
  await results
    .getByRole('link', { name: /^Deploying the site/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/html\/developer\/deploy\/(#[\w-]+)?$/);
  expect(problems).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`has no accessibility violations axe can find, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    for (const path of [...PAGES, '/search/?q=SWAG']) {
      await page.goto(`${AT}${path}`);
      if (path.startsWith('/search/')) await expect(page.locator('#search-results li').first()).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => `${path} ${id}: ${String(nodes.length)}`)).toEqual([]);
    }
  });
}
