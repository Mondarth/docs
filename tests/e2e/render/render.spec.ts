import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

/**
 * The renderer's fixture (packages/myst-render/tests/fixture), as a reader meets it: served at /html/ rather than at
 * the host's root, so that every test shows its links work wherever a set is served from.
 */
const AT = '/html';

/**
 * Answers the video player's requests with an empty page, so that no test reaches YouTube, nor axe its frame.
 * @param page - The page
 */
async function stubPlayers(page: Page): Promise<void> {
  await page.route('https://www.youtube-nocookie.com/**', route =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Player</title>' }),
  );
}

/**
 * The page fails if the browser reports an error, as a page can look right and still throw.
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
  await page.goto(`${AT}/guide/writing/`);
  const brand = page.getByRole('link', { name: 'Mondarth Docs: home' });
  await expect(brand).toHaveAttribute('data-site', 'docs');
  await expect(brand).toHaveAttribute('href', 'https://docs.mondarth.com/');
  await expect(page.locator('body')).toHaveAttribute('data-site', 'docs');
  await expect(page.getByRole('link', { name: 'Skip to the content' })).toHaveAttribute('href', '#main');
  const footer = page.getByRole('contentinfo');
  for (const label of ['Source', 'Terms', 'Privacy'])
    await expect(footer.getByRole('link', { name: label })).toBeVisible();
  await expect(footer).toContainText('Version dev');
  // The fixture's set offers no way to sign in.
  await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the contents lead through the documentation, the page being read marked, its own sections beside it', async ({
  page,
}) => {
  const errors = errorsOf(page);
  await page.goto(`${AT}/`);
  const contents = page.getByRole('navigation', { name: 'Contents' });
  // Collapsed to the current section: a section's pages show once it is opened.
  await expect(contents.getByRole('link', { name: 'Writing' })).toHaveCount(0);
  await contents.getByRole('link', { name: 'Guide' }).click();
  await page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: 'Writing' }).click();
  await expect(page).toHaveURL(/\/html\/guide\/writing\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Writing' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: 'Writing' }),
  ).toHaveAttribute('aria-current', 'page');
  const onThisPage = page.getByRole('navigation', { name: 'On this page' });
  await onThisPage.getByRole('link', { name: 'Tables' }).click();
  await expect(page).toHaveURL(/#tables$/);
  // The next page, from its foot, and back.
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: /Next/ }).click();
  await expect(page).toHaveURL(/\/html\/guide\/code\/$/);
  await page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('link', { name: /Previous/ })
    .click();
  await expect(page).toHaveURL(/\/html\/guide\/writing\/$/);
  expect(errors).toEqual([]);
});

test('links within the content lead to their pages and sections', async ({ page }) => {
  await page.goto(`${AT}/guide/writing/`);
  const article = page.locator('article');
  await article.getByRole('link', { name: 'the images’ figure' }).click();
  await expect(page).toHaveURL(/\/html\/reference\/images\/#a-figure$/);
  await expect(page.getByRole('figure')).toContainText('The card, captioned.');
  await expect(page.getByRole('img', { name: 'The same card, as a figure' })).toBeVisible();
  await page.goBack();
  // A download's file is in the output.
  const download = await article.getByRole('link', { name: 'the card' }).getAttribute('href');
  expect((await page.request.get(new URL(download ?? '', page.url()).href)).status()).toBe(200);
  await article.getByRole('link', { name: 'the lists' }).click();
  await expect(page).toHaveURL(/#lists$/);
});

test('a glossary term leads to its definition', async ({ page }) => {
  await page.goto(`${AT}/reference/glossary/`);
  await page.locator('article').getByRole('link', { name: 'CI', exact: true }).click();
  await expect(page).toHaveURL(/#term-ci$/i);
  await expect(page.locator('dt:target')).toHaveText('CI');
});

test("Mondarth's plugins: programs, commands and rubrics, and the todos, listed and linked", async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto(`${AT}/guide/writing/`);
  const article = page.locator('article');
  await expect(article.locator('strong', { hasText: /^pdt$/ })).toBeVisible();
  await expect(article.locator('strong', { hasText: 'pdt build' })).toBeVisible();
  await expect(article.getByText('A rubric, with')).toBeVisible();
  // A rubric starts no section: it is not among the page's own.
  await expect(page.getByRole('navigation', { name: 'On this page' }).getByText('A rubric')).toHaveCount(0);
  await page.goto(`${AT}/reference/`);
  await page.locator('article').getByRole('link', { name: 'Highlight more languages.' }).click();
  await expect(page).toHaveURL(/\/html\/guide\/code\/#todo-guide-code-1$/);
  // The link reaches the todo itself, not just its page.
  await expect(page.locator(':target')).toContainText('Highlight more languages.');
  await expect(page.getByRole('note').filter({ hasText: 'Todo' })).toContainText('Highlight more languages.');
  expect(errors).toEqual([]);
});

test('a page that has moved sends the reader on', async ({ page }) => {
  await page.goto(`${AT}/reference/moved/`);
  await expect(page).toHaveURL(/\/html\/reference\/glossary\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Glossary' })).toBeVisible();
});

test.describe('a page that has moved, without JavaScript or the refresh', () => {
  test.use({ javaScriptEnabled: false });

  test('says where it is now', async ({ request }) => {
    const html = await (await request.get(`${AT}/reference/moved/`)).text();
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=../glossary/">');
    expect(html).toMatch(/This page has moved:\s*<a href="\.\.\/glossary\/">Glossary<\/a>/);
  });

  test('is hidden: in neither the contents nor the pages before and after', async ({ request }) => {
    const images = await (await request.get(`${AT}/reference/images/`)).text();
    expect(images).toContain('href="../glossary/"');
    expect(images).not.toContain('moved/');
  });
});

test('search finds a page, and leads to it', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto(`${AT}/guide/`);
  await page.getByRole('searchbox', { name: 'Search the documentation' }).fill('figure');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/html\/search\/\?q=figure$/);
  await expect(page.getByRole('searchbox', { name: 'Search the documentation' })).toHaveValue('figure');
  const results = page.locator('#search-results');
  await expect(results).toContainText('Pages found for “figure”');
  await results.getByRole('link', { name: 'Images › A figure' }).click();
  await expect(page).toHaveURL(/\/html\/reference\/images\/#a-figure$/);
  expect(errors).toEqual([]);
});

test('code is highlighted, in colours for the light page and the dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(`${AT}/guide/code/`);
  const token = page.locator('.mdr-docs-code .shiki span[style]').first();
  const light = await token.evaluate(element => getComputedStyle(element).color);
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await token.evaluate(element => getComputedStyle(element).color);
  expect(dark).not.toBe(light);
});

test("maths is rendered in KaTeX's own fonts, set apart with its number, or in its text", async ({ page }) => {
  const errors = errorsOf(page);
  await stubPlayers(page);
  await page.goto(`${AT}/reference/media/`);
  const formula = page.locator('.mdr-docs-math').first();
  await expect(formula.locator('.katex-html')).toBeVisible();
  await expect(formula.locator('.mdr-docs-math-number')).toHaveText('(1)');
  await expect(page.locator('.mdr-docs-math-inline .katex').first()).toBeVisible();
  // The fonts, fetched from the theme relative to the page, as the page is served one folder down.
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px KaTeX_Main'))).toBe(true);
  expect(errors).toEqual([]);
});

test("a video is framed from its host's player, titled, its caption beneath it", async ({ page }) => {
  await stubPlayers(page);
  await page.goto(`${AT}/reference/media/`);
  const video = page.locator('.mdr-docs-embed iframe');
  await expect(video).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/HwfXqIcS4vY');
  await expect(video).toHaveAttribute('title', 'A quick introduction to EMMA');
  await expect(page.locator('figure figcaption').filter({ hasText: 'EMMA, introduced.' })).toBeVisible();
  const box = await video.boundingBox();
  expect(box && Math.round((box.width / box.height) * 9)).toBe(16);
});

test('a citation leads to its reference, formatted, its link kept', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto(`${AT}/reference/sources/`);
  await expect(page.locator('article').getByText('(Knuth, 1984; Lamport, 1994)')).toBeVisible();
  await page.locator('article').getByRole('link', { name: 'Knuth (1984)' }).click();
  await expect(page).toHaveURL(/\/reference\/sources\/#cite-knuth1984$/);
  const reference = page.locator(':target');
  await expect(reference).toContainText('Literate Programming');
  await expect(reference.getByRole('link', { name: '10.1093/comjnl/27.2.97' })).toHaveAttribute(
    'href',
    'https://doi.org/10.1093/comjnl/27.2.97',
  );
  expect(errors).toEqual([]);
});

test('the index leads to each entry, where it is', async ({ page }) => {
  await page.goto(`${AT}/reference/terms/`);
  await page.locator('article').getByRole('link', { name: 'index entry' }).click();
  await expect(page).toHaveURL(/\/reference\/glossary\/#index-[\w-]+$/);
  await expect(page.locator(':target')).toHaveText('index entry');
});

test('a {toc} lists the pages, each linked', async ({ page }) => {
  await page.goto(`${AT}/`);
  await page.locator('article').getByRole('link', { name: 'Sources' }).click();
  await expect(page).toHaveURL(/\/html\/reference\/sources\/$/);
});

test("styles mystmd's dropdowns alone: a <details> the site puts in the page, as the versions' picker, is its own", async ({
  page,
}) => {
  await page.goto(`${AT}/guide/writing/`);
  const dropdown = page.locator('article details.mdr-docs-details').first();
  await expect(dropdown).toHaveCSS('border-top-style', 'solid');
  // As docs.mondarth.com fills the versions' region: its picker is a <details> of its own, in the article.
  const border = await page.locator('article').evaluate(article => {
    const picker = document.createElement('details');
    picker.innerHTML = '<summary>Version 1.0.0</summary>';
    article.prepend(picker);
    const style = getComputedStyle(picker);
    return [
      style.borderTopStyle,
      style.paddingTop,
      getComputedStyle(picker.querySelector('summary') as Element).fontWeight,
    ];
  });
  expect(border).toEqual(['none', '0px', '400']);
});

test('a tab set shows one panel, the one marked selected first, chosen by click or by the keys', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto(`${AT}/reference/layout/`);
  const tabs = page.getByRole('tablist').getByRole('tab');
  await expect(tabs).toHaveCount(3);
  await expect(page.getByRole('tab', { name: 'npm', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toHaveText(/npm install @mondarth\/ui/);
  await page.getByRole('tab', { name: 'pnpm', exact: true }).click();
  await expect(page.getByRole('tabpanel')).toHaveText(/pnpm add @mondarth\/ui/);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'Yarn' })).toBeFocused();
  await expect(page.getByRole('tabpanel')).toHaveText(/yarn add @mondarth\/ui/);
  expect(errors).toEqual([]);
});

test.describe('a tab set, without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('shows every panel, each under its heading', async ({ page }) => {
    await page.goto(`${AT}/reference/layout/`);
    await expect(page.getByRole('tablist')).toBeHidden();
    for (const name of ['pnpm', 'npm', 'Yarn']) {
      await expect(page.getByRole('heading', { level: 3, name, exact: true })).toBeVisible();
    }
    await expect(page.getByText('yarn add @mondarth/ui')).toBeVisible();
  });
});

test("a grid sets its cards out by the article's room, and a card leads where it links", async ({ page }) => {
  await page.goto(`${AT}/reference/layout/`);
  const columns = () =>
    page.locator('.mdr-docs-grid .grid').evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
  const room = await page.locator('.mdr-docs-grid').evaluate(grid => grid.clientWidth / 16);
  expect(await columns()).toBe(room >= 64 ? 3 : room >= 36 ? 2 : 1);
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await columns()).toBe(1);
  await page.getByRole('link', { name: 'The glossary' }).click();
  await expect(page).toHaveURL(/\/html\/reference\/glossary\/$/);
});

test('a diagram is drawn from its source', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto(`${AT}/guide/code/`);
  await expect(page.locator('pre.mermaid svg')).toBeVisible();
  await expect(page.locator('pre.mermaid svg')).toContainText('Build');
  expect(errors).toEqual([]);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a page reads in full: its content, its contents, and its links', async ({ page }) => {
    await page.goto(`${AT}/guide/writing/`);
    await expect(page.getByRole('heading', { level: 1, name: 'Writing' })).toBeVisible();
    await expect(page.getByRole('table')).toContainText('Apples');
    await expect(page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: 'Code' })).toBeVisible();
    await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: /Next/ }).click();
    await expect(page).toHaveURL(/\/html\/guide\/code\/$/);
    // A diagram shows as its source; code is highlighted all the same.
    await expect(page.locator('pre.mermaid')).toContainText('flowchart LR');
    await expect(page.locator('.mdr-docs-code .shiki').first()).toBeVisible();
  });

  test('the search page says what to do instead', async ({ page }) => {
    await page.goto(`${AT}/search/?q=figure`);
    await expect(page.getByText(/Searching needs JavaScript/)).toBeVisible();
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 760 } });

  test('the page fits the screen, and the contents open from the header, over it, and close again', async ({
    page,
  }) => {
    for (const path of ['/guide/writing/', '/guide/code/', '/reference/images/']) {
      await page.goto(`${AT}${path}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390);
    }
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
  await page.goto(`${AT}/`);
  const light = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(dark).not.toBe(light);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`has no accessibility violations axe can find, ${scheme}`, async ({ page }) => {
    await stubPlayers(page);
    await page.emulateMedia({ colorScheme: scheme });
    for (const path of [
      '/',
      '/guide/writing/',
      '/guide/code/',
      '/reference/glossary/',
      '/reference/images/',
      '/reference/media/',
      '/reference/sources/',
      '/reference/terms/',
      '/reference/layout/',
      '/search/?q=figure',
    ]) {
      await page.goto(`${AT}${path}`);
      if (path === '/guide/code/') await expect(page.locator('pre.mermaid svg')).toBeVisible();
      if (path.startsWith('/search/')) await expect(page.locator('#search-results li').first()).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => `${path} ${id}: ${String(nodes.length)}`)).toEqual([]);
    }
  });
}
