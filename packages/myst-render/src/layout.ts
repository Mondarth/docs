/**
 * What the renderer works out of a page before rendering it, for the layout's components: the heading level each tab
 * set's panels take while every panel shows (before the theme's script runs, or without it), one under the heading the
 * tab set is under, so that the page's headings keep their order.
 */
import type { MystNode } from './types.ts';

/**
 * Each tab set's heading level, by its node.
 * @param mdast - The page's content, its title the first level
 * @returns The levels
 */
export function tabLevelsOf(mdast: MystNode): Map<MystNode, 2 | 3 | 4 | 5 | 6> {
  const levels = new Map<MystNode, 2 | 3 | 4 | 5 | 6>();
  let under = 1;
  const walk = (node: MystNode): void => {
    if (node.type === 'heading') under = node.depth ?? under;
    if (node.type === 'tabSet') levels.set(node, Math.min(Math.max(under + 1, 2), 6) as 2 | 3 | 4 | 5 | 6);
    node.children?.forEach(walk);
  };
  walk(mdast);
  return levels;
}

/**
 * A node's words, as plain text: a card's title, which a Card takes as text.
 * @param node - The node
 * @returns Its text
 */
export function textOf(node: MystNode | undefined): string {
  if (node === undefined) return '';
  return node.value ?? (node.children ?? []).map(textOf).join('');
}
