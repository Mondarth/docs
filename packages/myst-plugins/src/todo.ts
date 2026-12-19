/**
 * `{todo}` and `{todolist}`, as Sphinx's todo extension was: a note of what is left to do, shown in an internal set
 * alone, and a list of every one in the set, each linking to where it is.
 *
 * A todo is an admonition (class `todo`), labelled `todo-<page>-<n>` as its page is processed, which a cross-reference
 * can then reach. A todolist is one list, the same for every `{todolist}` in the set, refilled as each page is
 * processed: mystmd processes every page (a transform's `document` stage) before it resolves any page's
 * cross-references, so the list's links are resolved as any other, to each todo's page. The list is given to each
 * todolist by the transform, not the directive: mystmd copies what a directive returns.
 */
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { DirectiveSpec, File, Node, TransformSpec } from './types.ts';

/** Who a set is for, as its manifest says (`mondarth-docs.json`). */
export type Audience = 'public' | 'internal';

/**
 * Who the set being built is for: `MONDARTH_DOCS_AUDIENCE`, else its manifest's audience, in the folder mystmd builds
 * in, else internal, as a set being written is.
 * @param dir - The folder mystmd builds in
 * @returns The audience
 */
export function audienceOf(dir: string = process.cwd()): Audience {
  const given = process.env.MONDARTH_DOCS_AUDIENCE;
  if (given === 'public' || given === 'internal') return given;
  try {
    const manifest = JSON.parse(readFileSync(join(dir, 'mondarth-docs.json'), 'utf8')) as { audience?: unknown };
    return manifest.audience === 'public' ? 'public' : 'internal';
  } catch {
    return 'internal';
  }
}

const TODO_CLASS = 'todo';
const TODOLIST_CLASS = 'todolist';

/**
 * The todo and todolist directives, and the transform that labels each todo and fills the list.
 * @param audience - Who the set is for: in a public set, both are left out
 * @param root - The folder mystmd builds in, from which each todo's page is named
 * @returns The directives and the transform
 */
export function todos(
  audience: Audience,
  root: string = process.cwd(),
): { todo: DirectiveSpec; todolist: DirectiveSpec; collect: TransformSpec } {
  const shown = audience === 'internal';
  /** Each page's todos, as list items, by the page's path. */
  const byPage = new Map<string, Node[]>();
  /** The one list every todolist is: refilled in place as each page is processed. */
  const list: Node[] = [];

  const todo: DirectiveSpec = {
    name: 'todo',
    doc: 'Something left to do: shown in an internal set alone.',
    body: { type: String, required: true, doc: 'What is left to do, in MyST.' },
    run: ({ body }, _file, { parseMyst }) =>
      shown
        ? [
            {
              type: 'admonition',
              kind: 'note',
              class: TODO_CLASS,
              children: [
                { type: 'admonitionTitle', children: [{ type: 'text', value: 'Todo' }] },
                ...(parseMyst(body ?? '').children ?? []),
              ],
            },
          ]
        : [],
  };

  const todolist: DirectiveSpec = {
    name: 'todolist',
    doc: 'Every todo in the set, each linking to where it is: in an internal set alone.',
    run: () => (shown ? [{ type: 'list', ordered: false, spread: false, class: TODOLIST_CLASS, children: [] }] : []),
  };

  const collect: TransformSpec = {
    name: 'mondarth-todos',
    doc: "Labels each of a page's todos, and lists them in the set's todolist.",
    stage: 'document',
    plugin: () => (tree: Node, file: File) => {
      const page = relative(root, file.path);
      const key = page
        .replace(/\.[^./]+$/, '')
        .replace(/[^A-Za-z0-9]+/g, '-')
        .toLowerCase();
      const items: Node[] = [];
      walk(tree, node => {
        if (node.type === 'list' && node.class === TODOLIST_CLASS) node.children = list;
        if (node.type !== 'admonition' || node.class !== TODO_CLASS) return;
        const id = `todo-${key}-${String(items.length + 1)}`;
        node.identifier = id;
        node.label = id;
        node.html_id = id;
        const what = textOf((node.children ?? []).find(child => child.type === 'paragraph')).trim() || 'Todo';
        items.push({
          type: 'listItem',
          children: [
            {
              type: 'paragraph',
              children: [
                { type: 'crossReference', identifier: id, label: id, children: [{ type: 'text', value: what }] },
                { type: 'text', value: ` (${page})` },
              ],
            },
          ],
        });
      });
      if (items.length === 0) byPage.delete(page);
      else byPage.set(page, items);
      list.splice(0, list.length, ...[...byPage.keys()].sort().flatMap(key => byPage.get(key) ?? []));
    },
  };

  return { todo, todolist, collect };
}

/**
 * Visits a node and everything it holds, in order.
 * @param node - The node
 * @param visit - What is done with each
 */
function walk(node: Node, visit: (node: Node) => void): void {
  visit(node);
  node.children?.forEach(child => {
    walk(child, visit);
  });
}

/**
 * The text of a node and all it holds.
 * @param node - The node
 * @returns Its text, its lines joined
 */
function textOf(node: Node | undefined): string {
  if (node === undefined) return '';
  return (node.value ?? (node.children ?? []).map(textOf).join('')).replace(/\s+/g, ' ');
}
