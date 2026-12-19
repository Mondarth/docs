/**
 * A set's pages as the renderer lays them out: where each lives, the contents leading to them, and the links between
 * them, every one relative, so that the output reads the same wherever it is served from.
 */
import type { MystConfig, MystContentsEntry } from './types.ts';

/**
 * A page's address from its slug, as mystmd makes it (myst-common's `slugToUrl`): a folder's `index` is the folder,
 * and each dot a folder, mystmd writing `developer/design.md` as `developer.design` when `site.options.folders` is set.
 * @param slug - The page's slug
 * @returns Its address within the set, without slashes at either end; '' for the set's own index
 */
export function addressOf(slug: string): string {
  return slug.replace(/(?:^|\.)index$/, '').replace(/\./g, '/');
}

/**
 * The link from a page to an address within the set.
 * @param from - The page's address, as `addressOf` gives it
 * @param to - The address linked to, from the set's root: `/developer/design#anchor`, `/build/shot.png`, or `/`
 * @returns The link, relative and as short as it can be: `../design/#anchor`, `../../build/shot.png`, or `./`
 */
export function relative(from: string, to: string): string {
  const hash = to.indexOf('#');
  const path = (hash < 0 ? to : to.slice(0, hash)).replace(/^\/+/, '');
  const fragment = hash < 0 ? '' : to.slice(hash);
  // A file keeps its name; a page is its folder.
  const file = /\.[a-z0-9]+$/i.test(path);
  const here = from === '' ? [] : from.split('/');
  const there = path
    .replace(/\/+$/, '')
    .split('/')
    .filter(part => part !== '');
  let shared = 0;
  const folders = file ? there.length - 1 : there.length;
  while (shared < here.length && shared < folders && here[shared] === there[shared]) shared++;
  const down = there.slice(shared).join('/');
  const link = `${'../'.repeat(here.length - shared)}${down}${down === '' || file ? '' : '/'}`;
  return `${link === '' ? './' : link}${fragment}`;
}

/** A page in the set, as the renderer orders them. */
export interface SitePage {
  readonly slug: string;
  readonly title: string;
  readonly address: string;
}

/** An entry of the contents: a page, or a heading over pages, with what it holds. */
export interface ContentsNode {
  readonly title: string;
  /** The page's address, or undefined for a heading. */
  readonly address: string | undefined;
  readonly children: readonly ContentsNode[];
}

/** A set's pages: in their order, and as the contents arrange them. */
export interface Site {
  readonly title: string;
  /** Every page, the set's index first, in the contents' order: the order previous and next follow. */
  readonly pages: readonly SitePage[];
  /**
   * The pages the contents list as hidden (an orphan Sphinx built, such as a page that has moved): rendered, and
   * reached by links, but out of the contents and of previous and next.
   */
  readonly hidden: readonly SitePage[];
  readonly contents: readonly ContentsNode[];
}

/**
 * The set's pages, from the site's configuration.
 * @param config - `config.json`
 * @returns The set's pages and contents
 * @throws {Error} If the configuration holds no project, or more than one, which a set never has
 */
export function siteOf(config: MystConfig): Site {
  if (config.projects.length !== 1) throw new Error(`A set has one project; this site has ${config.projects.length}`);
  const [project] = config.projects as [MystConfig['projects'][number]];
  const entries = project.pages;
  const index: SitePage = {
    slug: project.index,
    title: project.title ?? project.index,
    address: addressOf(project.index),
  };
  const pagesOf = (listed: readonly MystContentsEntry[]): SitePage[] =>
    listed.flatMap(({ slug, title }) => (slug === undefined ? [] : [{ slug, title, address: addressOf(slug) }]));
  return {
    title: index.title,
    pages: [index, ...pagesOf(entries)],
    hidden: pagesOf(project.hiddenPages ?? []),
    contents: treeOf(entries),
  };
}

/**
 * Every page of the set: those in its contents, in order, then the hidden ones.
 * @param site - The set
 * @returns Its pages
 */
export function allPagesOf(site: Site): SitePage[] {
  return [...site.pages, ...site.hidden];
}

/**
 * The contents as a tree: each entry holds those after it one level deeper, up to the next at its own level or above.
 * @param entries - The contents, in order, each with its level
 * @returns The tree
 */
function treeOf(entries: readonly MystContentsEntry[]): ContentsNode[] {
  interface Building {
    title: string;
    address: string | undefined;
    children: Building[];
  }
  const top: Building[] = [];
  const open: { level: number; node: Building }[] = [];
  for (const { title, slug, level } of entries) {
    const node: Building = { title, address: slug === undefined ? undefined : addressOf(slug), children: [] };
    while (open.length > 0 && (open.at(-1)?.level ?? 0) >= level) open.pop();
    (open.at(-1)?.node.children ?? top).push(node);
    open.push({ level, node });
  }
  return top;
}

/**
 * Whether a contents entry is the page at an address, or holds it.
 * @param node - The entry
 * @param address - The page's address
 * @returns Whether it is, or holds it
 */
export function leadsTo(node: ContentsNode, address: string): boolean {
  return node.address === address || node.children.some(child => leadsTo(child, address));
}

/**
 * The pages before and after one, in the set's order.
 * @param site - The set
 * @param address - The page's address
 * @returns The previous and next pages, where there are
 */
export function neighboursOf(site: Site, address: string): { previous?: SitePage; next?: SitePage } {
  const at = site.pages.findIndex(page => page.address === address);
  if (at < 0) return {};
  const previous = site.pages[at - 1];
  const next = site.pages[at + 1];
  return { ...(previous && { previous }), ...(next && { next }) };
}
