import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

/**
 * The page fails if the browser reports an error, as a theme can look right and still throw.
 * @param page - The page
 * @returns The errors reported
 */
function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

test('a page is in the Mondarth shell: the documentation brand, the skip link, and the footer with the version', async ({
  page,
}) => {
  const errors = errorsOf(page);
  await page.goto('/developer/design.html');
  const brand = page.getByRole('link', { name: 'Mondarth Docs: home' });
  await expect(brand).toHaveAttribute('data-site', 'docs');
  await expect(brand).toHaveAttribute('href', 'https://docs.mondarth.com/');
  await expect(page.locator('body')).toHaveAttribute('data-site', 'docs');
  await expect(page.getByRole('link', { name: 'Skip to the content' })).toHaveAttribute('href', '#main');
  const footer = page.getByRole('contentinfo');
  for (const label of ['Source', 'Terms', 'Privacy'])
    await expect(footer.getByRole('link', { name: label })).toBeVisible();
  await expect(footer).toContainText('Version dev');
  // This documentation is an internal set's: no way to sign in, as it is published to GitHub Pages.
  await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the contents lead through the documentation, the page being read marked, its own contents beside it', async ({
  page,
}) => {
  await page.goto('/index.html');
  const contents = page.getByRole('navigation', { name: 'Contents' });
  // Collapsed to the current section: a section's pages show once it is opened.
  await expect(contents.getByRole('link', { name: 'Design' })).toHaveCount(0);
  await contents.getByRole('link', { name: 'Developers' }).click();
  await page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: 'Design' }).click();
  await expect(page).toHaveURL(/developer\/design\.html$/);
  await expect(page.getByRole('heading', { level: 1, name: /^Design/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Contents' }).locator('.current > a').last()).toHaveText('Design');
  const onThisPage = page.getByRole('navigation', { name: 'On this page' });
  await expect(onThisPage.getByRole('link', { name: 'docs.mondarth.com' })).toBeVisible();
  // The next page, from its foot, wherever it is.
  const next = page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: /Next/ });
  const href = (await next.getAttribute('href')) ?? '';
  expect(href).not.toBe('');
  await next.click();
  await expect(page).toHaveURL(new URL(href, page.url()).href);
  await expect(page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: /Previous/ })).toBeVisible();
});

test('search finds a page', async ({ page }) => {
  await page.goto('/index.html');
  await page.getByRole('searchbox', { name: 'Search the documentation' }).fill('toolchain');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/search\.html\?q=toolchain/);
  await expect(page.locator('#search-results').getByRole('link').first()).toBeVisible({ timeout: 15_000 });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 760 } });

  test('the page fits the screen, and the contents open from the header, over it, and close again', async ({
    page,
  }) => {
    await page.goto('/developer/design.html');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const toggle = page.getByRole('button', { name: 'Contents', exact: true });
    const contents = page.getByRole('navigation', { name: 'Contents' });
    await expect(contents).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(contents).toBeVisible();
    await expect(page.getByRole('button', { name: 'Close the contents' })).toBeFocused();
    await page.getByRole('button', { name: 'Close the contents' }).click();
    await expect(contents).toBeHidden();
    await expect(toggle).toBeFocused();
    // Escape closes them too.
    await toggle.click();
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});

test('the page is dark where the reader prefers it', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/index.html');
  const light = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(dark).not.toBe(light);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`has no accessibility violations axe can find, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    for (const path of ['/index.html', '/developer/design.html', '/search.html?q=theme']) {
      await page.goto(path);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => `${path} ${id}: ${String(nodes.length)}`)).toEqual([]);
    }
  });
}
