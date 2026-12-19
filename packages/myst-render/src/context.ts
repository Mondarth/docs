/**
 * What every node of a page's content is rendered with: where the page is, so its links are relative, and its code
 * blocks, already highlighted.
 */
import { relative } from './site.ts';

import type { Reference } from './citations.ts';
import type { Messages, MystNode } from './types.ts';

/** What a page's content is rendered with. */
export interface RenderContext {
  /** The page's address within the set. */
  readonly address: string;
  /** The link from the page to an address from the set's root. */
  link(to: string): string;
  /** The link from the page to one of the content's files, as mystmd addresses them (`/shot-<hash>.png`). */
  asset(url: string): string;
  /** Each code block's highlighted HTML, by its node. */
  readonly code: ReadonlyMap<MystNode, string>;
  /** The words the pages say, in their language. */
  readonly messages: Messages;
  /** The title of the set's page at an address (`/guide/setup`), if the set has one there. */
  titleOf(address: string): string | undefined;
  /** What the page cites, in the order its references list them. */
  readonly references: readonly Reference[];
  /** Each tab set's heading level, while every panel shows (layout.ts). */
  readonly tabLevels: ReadonlyMap<MystNode, 2 | 3 | 4 | 5 | 6>;
}

/** The folder of the output the content's files are copied into, as mystmd's own HTML build keeps them. */
export const CONTENT_FILES = 'build';

/**
 * The context for a page.
 * @param address - The page's address
 * @param code - Its code blocks, highlighted
 * @param messages - The words the pages say
 * @param titles - Each of the set's pages' titles, by its address
 * @returns The context
 */
export function contextOf(
  address: string,
  code: ReadonlyMap<MystNode, string>,
  messages: Messages,
  titles: ReadonlyMap<string, string> = new Map(),
  references: readonly Reference[] = [],
  tabLevels: ReadonlyMap<MystNode, 2 | 3 | 4 | 5 | 6> = new Map(),
): RenderContext {
  return {
    address,
    link: to => relative(address, to),
    asset: url => relative(address, `/${CONTENT_FILES}/${url.replace(/^\/+/, '')}`),
    code,
    messages,
    titleOf: to => titles.get(to.replace(/^\/+|\/+$/g, '').replace(/#.*$/, '')),
    references,
    tabLevels,
  };
}
