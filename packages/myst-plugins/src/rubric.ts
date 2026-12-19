/**
 * `{rubric}`, as Sphinx's was: a heading that starts no section of the page, and so stands in no contents. Its
 * argument may hold inline MyST (`` ~~~{rubric} Install `docker` ``): written as a strong paragraph.
 */
import type { DirectiveSpec, Node } from './types.ts';

export const rubricDirective: DirectiveSpec = {
  name: 'rubric',
  doc: 'A heading that starts no section, and so stands in no contents.',
  arg: { type: String, required: true, doc: 'The heading, in inline MyST.' },
  run: ({ arg }, _file, { parseMyst }) => {
    // The argument, parsed, is a root holding one paragraph: its words are the heading's.
    const parsed = parseMyst(arg ?? '');
    const words: Node[] =
      parsed.children?.flatMap(child => (child.type === 'paragraph' ? (child.children ?? []) : [child])) ?? [];
    return [{ type: 'paragraph', class: 'rubric', children: [{ type: 'strong', children: words }] }];
  },
};
