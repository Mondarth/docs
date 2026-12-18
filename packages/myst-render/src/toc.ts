/**
 * A page's own contents: its sections and their subsections, from its headings.
 */
import type { MystNode } from './types.ts';

/** A section of the page, and the subsections in it. */
export interface Section {
  readonly title: string;
  readonly id: string;
  readonly children: readonly Section[];
}

/**
 * The text of a node and all it holds.
 * @param node - The node
 * @returns Its text
 */
export function textOf(node: MystNode): string {
  return node.value ?? (node.children ?? []).map(textOf).join('');
}

/**
 * The page's sections, from its second- and third-level headings: those beneath the title.
 * @param mdast - The page's content
 * @returns Each section with its subsections; none, where the page has no headings beneath its title
 */
export function sectionsOf(mdast: MystNode): Section[] {
  const top: { title: string; id: string; children: Section[] }[] = [];
  const walk = (node: MystNode): void => {
    if (node.type === 'heading' && node.html_id !== undefined) {
      const entry = { title: textOf(node), id: node.html_id, children: [] };
      if (node.depth === 2) top.push(entry);
      else if (node.depth === 3) (top.at(-1)?.children ?? top).push(entry);
      return;
    }
    // Not into what holds headings of its own that are no sections of the page.
    if (node.type === 'admonition' || node.type === 'container' || node.type === 'details') return;
    node.children?.forEach(walk);
  };
  walk(mdast);
  return top;
}
