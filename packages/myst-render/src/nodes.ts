/**
 * Finding what in a page's content the renderer does not handle (coverage.ts), so that a set's build can say what its
 * pages show only in part.
 */
import { HANDLED } from './coverage.ts';

import type { MystNode } from './types.ts';

/**
 * What in a page's content the renderer does not handle.
 * @param mdast - The page's content
 * @returns Each such node's type, with a directive's or role's name, once each, in the order first met
 */
export function unrenderedIn(mdast: MystNode): string[] {
  const found = new Set<string>();
  const walk = (node: MystNode): void => {
    if (!HANDLED.has(node.type)) found.add(node.name === undefined ? node.type : `${node.type} ${node.name}`);
    node.children?.forEach(walk);
  };
  walk(mdast);
  return [...found];
}
