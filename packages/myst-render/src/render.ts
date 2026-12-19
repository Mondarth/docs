/**
 * Rendering mystmd's site output: each page as a complete HTML document in the Mondarth shell, needing no script to
 * be read, and a whole set, from wherever its site output is, to wherever its pages go.
 */
import { readFile, mkdir, writeFile, readdir } from 'node:fs/promises';
import { dirname, join, relative as relativePath } from 'node:path';
import { fileURLToPath } from 'node:url';

import { render } from 'svelte/server';

import PageContent from './components/PageContent.svelte';
import SearchContent from './components/SearchContent.svelte';
import { CONTENT_FILES, contextOf } from './context.ts';
import { highlightAll } from './highlight.ts';
import { unrenderedIn } from './nodes.ts';
import { REDIRECT, isRedirectTarget } from './redirect.ts';
import { referencesOf } from './citations.ts';
import { tabLevelsOf } from './layout.ts';
import { allPagesOf, relative, siteOf } from './site.ts';
import { sectionsOf } from './toc.ts';

import type { Site } from './site.ts';
import type { Messages, MystConfig, MystNode, MystPage, Problem, ShellOptions } from './types.ts';

/** The words the shell and the pages' frame say, in English. */
export const ENGLISH: Messages = {
  skip: 'Skip to the content',
  contents: 'Contents',
  closeContents: 'Close the contents',
  onThisPage: 'On this page',
  pages: 'Pages',
  previous: 'Previous',
  next: 'Next',
  search: 'Search',
  searchLabel: 'Search the documentation',
  searchTitle: 'Search',
  searchFound: 'Pages found for “{query}”: {count}',
  searchNeedsScript: 'Searching needs JavaScript, which your browser is not running. Every page is in the contents.',
  signIn: 'Sign in',
  version: 'Version',
  diagram: 'Diagram',
  moved: 'This page has moved:',
  video: 'Video',
  references: 'References',
};

/** The address of the search page within the set. */
export const SEARCH = 'search';

/** The folder of the output the theme's stylesheet and scripts go in. */
export const THEME_FILES = 'assets';

/** KaTeX's stylesheet in the theme, which a page with maths links; its fonts beside it. */
export const KATEX_STYLESHEET = 'katex/katex.css';

/** A page, rendered: its HTML, and what in it has no full rendering. */
export interface RenderedPage {
  readonly html: string;
  /** What in the page has no full rendering (nodes.ts), each once. */
  readonly unrendered: readonly string[];
}

/**
 * Svelte's marks for hydration, which mean nothing to a page no script hydrates: every comment Svelte writes (its
 * blocks' brackets, and the hashes it writes around `{@html}` while developing), and none of docs.mondarth.com's
 * regions, whose names hold a colon.
 */
const HYDRATION = /<!--(?:\[!?-?\d*|\]|!|[a-z0-9]*)-->/g;

/**
 * The page's HTML document, around what the shell rendered.
 * @param options - The document's title, description, and address, and what the shell rendered
 * @returns The document
 */
function documentOf(options: {
  readonly title: string;
  readonly description: string | undefined;
  readonly address: string;
  readonly shell: ShellOptions;
  readonly head: string;
  readonly body: string;
  /** Whether the page has maths, which then links KaTeX's stylesheet. */
  readonly maths?: boolean;
}): string {
  const { title, description, address, shell, head, body, maths = false } = options;
  const root = relative(address, '/');
  const theme = (file: string): string => relative(address, `/${THEME_FILES}/${file}`);
  return [
    '<!doctype html>',
    `<html lang="${escapeHtml(shell.lang)}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    description === undefined || description === ''
      ? ''
      : `<meta name="description" content="${escapeHtml(description)}">`,
    // Where the set's root is from this page, for the theme's script: the search index, and the diagrams' renderer.
    `<meta name="mdr-root" content="${escapeHtml(root)}">`,
    maths ? `<link rel="stylesheet" href="${theme(KATEX_STYLESHEET)}">` : '',
    `<link rel="stylesheet" href="${theme('mondarth.css')}">`,
    `<script type="module" src="${theme('mondarth.js')}"></script>`,
    head,
    '</head>',
    `<body data-site="docs">${body}</body>`,
    '</html>',
    '',
  ]
    .filter(line => line !== '')
    .join('\n')
    .replace(HYDRATION, '');
}

/**
 * The document's title: the page's, then the set's, or the set's alone on its index.
 * @param page - The page's title
 * @param site - The set
 * @returns The title
 */
function titleOf(page: string, site: Site): string {
  return page === site.title ? site.title : `${page} · ${site.title}`;
}

/**
 * Renders one page.
 * @param site - The set, from its `config.json` (siteOf)
 * @param page - The page's file, `content/<slug>.json`
 * @param shell - What frames every page of the set
 * @returns The page's HTML document, and what in it has no full rendering
 */
export async function renderPage(site: Site, page: MystPage, shell: ShellOptions): Promise<RenderedPage> {
  const entry = allPagesOf(site).find(({ slug }) => slug === page.slug);
  if (entry === undefined) throw new Error(`The set's contents have no page ${page.slug}`);
  const titles = new Map(allPagesOf(site).map(({ address, title }) => [address, title]));
  const context = contextOf(
    entry.address,
    await highlightAll(page.mdast),
    shell.messages,
    titles,
    referencesOf(page),
    tabLevelsOf(page.mdast),
  );
  const moved = redirectOf(page.mdast);
  const title = page.frontmatter.title ?? entry.title;
  const { head, body } = render(PageContent, {
    props: {
      site,
      shell,
      context,
      title,
      titled: page.frontmatter.content_includes_title === true,
      sections: sectionsOf(page.mdast),
      mdast: page.mdast,
    },
  });
  return {
    html: documentOf({
      title: titleOf(title, site),
      description: page.frontmatter.description,
      address: entry.address,
      shell,
      head: moved === undefined ? head : `${redirectHead(moved.startsWith('/') ? context.link(moved) : moved)}${head}`,
      body,
      maths: hasMaths(page.mdast),
    }),
    unrendered: unrenderedIn(page.mdast),
  };
}

/**
 * Whether a page's content has maths.
 * @param node - The content
 * @returns Whether it has
 */
function hasMaths(node: MystNode): boolean {
  return node.type === 'math' || node.type === 'inlineMath' || (node.children ?? []).some(hasMaths);
}

/**
 * Where a page that has moved sends its reader: its `{redirect}`'s target (Mondarth's plugins), if it has one.
 * @param mdast - The page's content
 * @returns The target: an address on the web, or one within the set; none, for a page that has not moved
 */
function redirectOf(mdast: MystNode): string | undefined {
  if (mdast.type === REDIRECT && typeof mdast.url === 'string' && isRedirectTarget(mdast.url)) return mdast.url;
  for (const child of mdast.children ?? []) {
    const found = redirectOf(child);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * The head of a page that has moved: it sends the reader on at once, names where as the page's own address, and is
 * kept out of search engines' indexes.
 * @param href - Where it sends the reader, as the page links to it
 * @returns The head's elements
 */
function redirectHead(href: string): string {
  const to = escapeHtml(href);
  return `<meta http-equiv="refresh" content="0; url=${to}">\n<link rel="canonical" href="${to}">\n<meta name="robots" content="noindex">\n`;
}

/**
 * Renders the set's search page: its results, which the theme's script finds in the set's search index
 * (`myst.search.json`), and what it says where no script runs.
 * @param site - The set
 * @param shell - What frames every page of the set
 * @returns The page's HTML document
 */
export function renderSearchPage(site: Site, shell: ShellOptions): string {
  const context = contextOf(
    SEARCH,
    new Map(),
    shell.messages,
    new Map(allPagesOf(site).map(({ address, title }) => [address, title])),
  );
  const { head, body } = render(SearchContent, { props: { site, shell, context } });
  return documentOf({
    title: titleOf(shell.messages.searchTitle, site),
    description: undefined,
    address: SEARCH,
    shell,
    head,
    body,
  });
}

/** Where a set's site output is read from: mystmd's `_build/site` on disk, or its content server. */
export interface SiteSource {
  /** One of the output's JSON files: `config.json`, `content/<slug>.json`, `myst.search.json`. */
  json(path: string): Promise<unknown>;
  /** One of the content's files, as a page addresses it: `/shot-<hash>.png`. */
  file(url: string): Promise<Uint8Array>;
}

/** Where a set's rendered pages and files are written. */
export interface SiteSink {
  /** Writes a file at a path from the output's root. */
  write(path: string, data: string | Uint8Array): Promise<void>;
}

/**
 * mystmd's site output on disk, as `myst build --site` writes it.
 * @param dir - The output's folder, `_build/site`
 * @returns The source
 */
export function directorySource(dir: string): SiteSource {
  return {
    json: async path => JSON.parse(await readFile(join(dir, path), 'utf8')) as unknown,
    file: async url => readFile(join(dir, 'public', safePath(url))),
  };
}

/**
 * mystmd's content server, as `myst start` and `myst build --html` run it for a theme (CONTENT_CDN).
 * @param base - The server's URL
 * @returns The source
 */
export function serverSource(base: string): SiteSource {
  const get = async (path: string): Promise<Response> => {
    const response = await fetch(new URL(path, base));
    if (!response.ok) throw new Error(`${path}: ${String(response.status)} from the content server`);
    return response;
  };
  return {
    json: async path => (await get(`/${safePath(path)}`)).json() as Promise<unknown>,
    file: async url => new Uint8Array(await (await get(`/${safePath(url)}`)).arrayBuffer()),
  };
}

/**
 * A folder on disk, for the rendered set.
 * @param dir - The folder
 * @returns The sink
 */
export function directorySink(dir: string): SiteSink {
  return {
    write: async (path, data) => {
      const file = join(dir, safePath(path));
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, data);
    },
  };
}

/**
 * A path within the output, refused if it would lead out of it.
 * @param path - The path, from the output's root
 * @returns It, without a leading slash
 * @throws {Error} If it leads out of the output
 */
function safePath(path: string): string {
  const clean = path.replace(/^\/+/, '');
  if (clean.split('/').some(part => part === '..') || clean.includes('\0')) throw new Error(`Refused path ${path}`);
  return clean;
}

/** What rendering a set came to. */
export interface SiteReport {
  readonly pages: number;
  readonly files: number;
  /** What in each page has no full rendering. */
  readonly problems: readonly Problem[];
}

/** The theme's built stylesheet and scripts, beside this module once built (dist/assets). */
const BUILT_THEME = fileURLToPath(new URL(`./${THEME_FILES}/`, import.meta.url));

/**
 * Renders a whole set: every page, at `<address>/index.html`; the search page; the content's files the pages show,
 * under `build/`; the search index; and the theme's stylesheet and scripts, under `assets/`.
 * @param source - Where the set's site output is
 * @param sink - Where the rendered set goes
 * @param shell - What frames every page of the set
 * @param options - Where the theme's built files are, or false to leave them out, as where they are served apart
 * @returns How many pages and files were written, and what had no full rendering
 */
export async function renderSite(
  source: SiteSource,
  sink: SiteSink,
  shell: ShellOptions,
  options: { readonly theme?: string | false } = {},
): Promise<SiteReport> {
  const site = siteOf((await source.json('config.json')) as MystConfig);
  const problems: Problem[] = [];
  const files = new Set<string>();
  for (const { slug, address } of allPagesOf(site)) {
    const page = (await source.json(`content/${slug}.json`)) as MystPage;
    const { html, unrendered } = await renderPage(site, page, shell);
    await sink.write(address === '' ? 'index.html' : `${address}/index.html`, html);
    problems.push(...unrendered.map(what => ({ slug, what })));
    for (const url of contentFilesOf(page.mdast)) files.add(url);
  }
  await sink.write(`${SEARCH}/index.html`, renderSearchPage(site, shell));
  for (const url of files) await sink.write(`${CONTENT_FILES}/${safePath(url)}`, await source.file(url));
  await sink.write('myst.search.json', JSON.stringify(await source.json('myst.search.json')));
  const theme = options.theme ?? BUILT_THEME;
  if (theme !== false) {
    for (const file of await readdir(theme, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue;
      const path = join(file.parentPath, file.name);
      await sink.write(`${THEME_FILES}/${relativePath(theme, path)}`, await readFile(path));
    }
  }
  return { pages: allPagesOf(site).length + 1, files: files.size, problems };
}

/**
 * The content's files a page shows or links to: its images, and its downloads, as mystmd addresses them from the
 * site's root.
 * @param mdast - The page's content
 * @returns Their URLs
 */
function contentFilesOf(mdast: MystNode): string[] {
  const urls: string[] = [];
  const walk = (node: MystNode): void => {
    const file = node.type === 'image' || (node.type === 'link' && node.static === true);
    if (file && node.url?.startsWith('/') === true) urls.push(node.url);
    node.children?.forEach(walk);
  };
  walk(mdast);
  return urls;
}

/**
 * Text, escaped for HTML, in an attribute or between tags.
 * @param text - The text
 * @returns It, escaped
 */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, c => `&#${String(c.charCodeAt(0))};`);
}
