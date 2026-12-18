/**
 * Which of mystmd's nodes the renderer renders (components/Node.svelte), and finding those it does not, so that a
 * set's build can say what its pages show only as text.
 */
import type { MystNode } from './types.ts';

/** The nodes rendered as what they are. */
export const RENDERED: ReadonlySet<string> = new Set([
  'root',
  'block',
  'text',
  'paragraph',
  'heading',
  'strong',
  'emphasis',
  'underline',
  'delete',
  'subscript',
  'superscript',
  'smallcaps',
  'inlineCode',
  'code',
  'link',
  'crossReference',
  'list',
  'listItem',
  'table',
  'tableRow',
  'tableCell',
  'definitionList',
  'definitionTerm',
  'definitionDescription',
  'glossary',
  'admonition',
  'admonitionTitle',
  'image',
  'container',
  'caption',
  'legend',
  'mermaid',
  'blockquote',
  'break',
  'thematicBreak',
  'keyboard',
  'abbreviation',
  'footnoteReference',
  'footnoteDefinition',
  'details',
  'summary',
  'aside',
  // Nothing to show: comments, and the targets mystmd has already moved onto what they label.
  'comment',
  'mystComment',
  'mystTarget',
  'target',
]);

/**
 * The nodes rendered only in part, and so reported too: a directive or role mystmd does not know (shown as the text
 * it holds), raw HTML (left out: a page's HTML is the renderer's alone), maths (shown as its source), and tabs (shown
 * one after another).
 */
const PARTIAL: ReadonlySet<string> = new Set([
  'mystDirective',
  'mystRole',
  'raw',
  'html',
  'math',
  'inlineMath',
  'tabSet',
  'tabItem',
]);

/**
 * What in a page's content has no full rendering.
 * @param mdast - The page's content
 * @returns Each such node's type, with a directive's or role's name, once each, in the order first met
 */
export function unrenderedIn(mdast: MystNode): string[] {
  const found = new Set<string>();
  const walk = (node: MystNode): void => {
    if (PARTIAL.has(node.type) || !RENDERED.has(node.type)) {
      found.add(node.name === undefined ? node.type : `${node.type} ${node.name}`);
    }
    node.children?.forEach(walk);
  };
  walk(mdast);
  return [...found];
}
