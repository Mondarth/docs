/**
 * What the renderer makes of every node mystmd writes into a page's content: each node type it can emit, whether the
 * renderer handles it (and where it falls short), or, if not, what a page shows in its place.
 *
 * The one record of the renderer's coverage. The renderer's own list of what it renders (nodes.ts) is drawn from it;
 * the developer documentation's coverage page (docs/developer/myst-render-coverage.md) is written from it
 * (`pnpm --filter @mondarth/myst-render coverage`), and a test fails while the page differs; and a test builds a page
 * using every directive and role mystmd knows (tests/probe), and fails on any node type it emits that is not here, as
 * after a mystmd upgrade.
 */

/** A node type the renderer handles: how, and where it falls short. */
export interface Handled {
  readonly status: 'handled';
  /** Which mystmd syntax writes it. */
  readonly from: string;
  /** What the renderer writes for it. */
  readonly as: string;
  /** Where it falls short of what mystmd's own themes do; none, where it does not. */
  readonly limits?: string;
}

/** A node type the renderer does not handle: what a page shows in its place. It is reported (nodes.ts). */
export interface Unsupported {
  readonly status: 'unsupported';
  readonly from: string;
  /** What a page shows instead. */
  readonly shows: string;
}

export type Coverage = Handled | Unsupported;

/** Every node type mystmd writes into a page's content, by type, in the order the coverage page lists them. */
export const COVERAGE: Readonly<Record<string, Coverage>> = {
  // The page, and its text.
  root: { status: 'handled', from: 'A page', as: 'Its content, in the article' },
  block: {
    status: 'handled',
    from: '`+++` breaks, and notebook cells',
    as: 'Its content, as it is',
    limits: "A block's metadata (`+++ {…}`) is ignored.",
  },
  text: { status: 'handled', from: 'Text', as: 'The text, escaped' },
  paragraph: { status: 'handled', from: 'Paragraphs', as: '`<p>`' },
  heading: {
    status: 'handled',
    from: '`#` headings',
    as: "`<h1>`–`<h6>`, with mystmd's id; the second and third levels in the page's own contents",
    limits: 'No link to the heading beside it (¶).',
  },
  strong: { status: 'handled', from: '`**strong**`', as: '`<strong>`' },
  emphasis: { status: 'handled', from: '`*emphasis*`', as: '`<em>`' },
  underline: { status: 'handled', from: '`{u}`, `{underline}`', as: '`<u>`' },
  delete: { status: 'handled', from: '`{del}`, `{strike}`', as: '`<del>`' },
  subscript: { status: 'handled', from: '`{sub}`', as: '`<sub>`' },
  superscript: { status: 'handled', from: '`{sup}`', as: '`<sup>`' },
  smallcaps: { status: 'handled', from: '`{sc}`', as: 'Small capitals' },
  inlineCode: { status: 'handled', from: '`` `code` ``', as: '`<code>`' },
  abbreviation: {
    status: 'handled',
    from: "`{abbr}`, and the frontmatter's `abbreviations`",
    as: '`<abbr>` with its title',
  },
  keyboard: { status: 'handled', from: '`{kbd}`, `{keyboard}`', as: '`<kbd>`' },
  break: { status: 'handled', from: 'A line ending in `\\`', as: '`<br>`' },
  thematicBreak: { status: 'handled', from: '`---`', as: '`<hr>`' },
  span: {
    status: 'handled',
    from: '`{span}`, and `{index}` entries',
    as: '`<span>` with its id and class: an index entry is where `{genindex}` links to',
  },
  div: { status: 'handled', from: '`{div}`', as: '`<div>` with its class' },
  include: {
    status: 'handled',
    from: '`{include}`, `{literalinclude}`',
    as: 'The included content, as if written in place',
  },

  // Links.
  link: {
    status: 'handled',
    from: 'Links, `{doc}`, `{download}`, `{button}`',
    as: "`<a>`: within the set, relative to the page; a download's file copied into the output",
    limits: "A `{button}` is a plain link, not a button's look.",
  },
  crossReference: {
    status: 'handled',
    from: '`[](#label)`, `{ref}`, `{numref}`, `{eq}`, `{term}`, `{prf:ref}`, `@label`',
    as: "`<a>` to the target's anchor, on its page; the text mystmd gives it, or its label",
    limits: "No preview of the target on hover, as mystmd's book theme shows.",
  },

  // Lists, tables, definitions.
  list: {
    status: 'handled',
    from: '`-` and `1.` lists',
    as: '`<ul>`, `<ol>` from its start; tight or spread as written',
  },
  listItem: {
    status: 'handled',
    from: 'A list item',
    as: '`<li>`',
    limits: "A task list's box (`- [ ]`, `- [x]`) is not shown.",
  },
  table: {
    status: 'handled',
    from: 'Pipe tables, `{table}`, `{list-table}`, `{csv-table}`',
    as: '`<table>`, its header rows as its head, scrolling in its own box',
    limits: 'Cells spanning rows or columns are not merged.',
  },
  tableRow: { status: 'handled', from: 'A table row', as: '`<tr>`' },
  tableCell: { status: 'handled', from: 'A table cell', as: '`<th>`, `<td>`, aligned as written' },
  definitionList: { status: 'handled', from: 'Term and `: definition` lines', as: '`<dl>`' },
  definitionTerm: { status: 'handled', from: 'A defined term', as: "`<dt>`, with mystmd's id for a glossary's" },
  definitionDescription: { status: 'handled', from: "A term's definition", as: '`<dd>`' },
  glossary: { status: 'handled', from: '`{glossary}`', as: 'Its definition list' },

  // Blocks.
  admonition: {
    status: 'handled',
    from: '`{note}`, `{tip}`, `{important}`, `{warning}`, `{caution}`, `{attention}`, `{danger}`, `{error}`, `{hint}`, `{seealso}`, `{admonition}`',
    as: "`@mondarth/ui`'s `Notice`, with its icon",
    limits:
      "Notice's five purposes stand for MyST's ten kinds: `hint` is a tip, `attention` important, `danger` and `error` a caution, `seealso` a note. An admonition with the `dropdown` class does not collapse.",
  },
  admonitionTitle: { status: 'handled', from: "An admonition's title", as: 'Its title, strong' },
  blockquote: { status: 'handled', from: '`>` quotes, `{blockquote}`', as: '`<blockquote>`' },
  aside: {
    status: 'handled',
    from: '`{aside}`, `{margin}`, `{sidebar}`, `{topic}`',
    as: '`<aside>`, in the flow of the article',
    limits: 'Not set in the margin, and its kind (sidebar, topic) not shown.',
  },
  details: { status: 'handled', from: '`{dropdown}`', as: '`<details>`, closed' },
  summary: { status: 'handled', from: "A dropdown's title", as: '`<summary>`' },
  code: {
    status: 'handled',
    from: 'Fenced code, `{code}`, `{code-block}`, `{literalinclude}`',
    as: 'Highlighted as the page is rendered (Shiki), light and dark; in a language it does not know, plain',
    limits:
      "Line numbers (`:linenos:`), emphasised lines and a file's name are not shown. Highlighted languages: bash and its aliases, JSON, JavaScript, TypeScript, Python, YAML, Svelte, HTML, CSS, SQL, Dockerfile, diff, INI, TOML, nginx.",
  },
  mermaid: {
    status: 'handled',
    from: '`{mermaid}`',
    as: "Its source, drawn by the theme's script (mermaid, fetched only by a page with a diagram)",
    limits:
      'Shown as its source where no script runs. Drawn light or dark as the page loads, not redrawn if the reader switches.',
  },

  // Figures and images.
  image: {
    status: 'handled',
    from: 'Images, `{image}`',
    as: '`<img>`, its file copied into the output, with its alt text and width',
    limits: 'Its alignment and height are ignored.',
  },
  container: {
    status: 'handled',
    from: '`{figure}`, and a captioned table, code block or quote',
    as: "`<figure>`, with mystmd's id",
  },
  caption: { status: 'handled', from: "A figure's caption", as: '`<figcaption>`' },
  legend: { status: 'handled', from: "A figure's legend", as: 'Its text, beneath the caption' },
  captionNumber: {
    status: 'handled',
    from: "A numbered figure's, table's or code block's caption",
    as: 'Its number ("Figure 1:"), strong, before the caption',
  },
  embed: {
    status: 'handled',
    from: '`{embed}`',
    as: 'The embedded content, as if written in place',
    limits: 'No link back to where it is embedded from.',
  },
  si: {
    status: 'handled',
    from: '`{si}`',
    as: 'Its quantity as mystmd writes it ("5 m")',
    limits: "The unit's name is not given to screen readers.",
  },
  chemicalFormula: {
    status: 'handled',
    from: '`{chem}`',
    as: 'The formula, as written',
    limits: 'Its numbers are not set as subscripts: H2O, not H₂O.',
  },

  // Mondarth's own, from its plugins (@mondarth/myst-plugins).
  mdrRedirect: {
    status: 'handled',
    from: "`{redirect}` (Mondarth's plugins)",
    as: 'A page that sends the reader on at once (`<meta http-equiv="refresh">`), its head naming where as its own address, and saying where for anyone it does not send',
    limits: 'A target is an address on the web or within the set; anything else is no redirect.',
  },

  // Footnotes.
  footnoteReference: { status: 'handled', from: '`[^name]`', as: 'Its number, raised, linking to its note' },
  footnoteDefinition: {
    status: 'handled',
    from: '`[^name]: note`',
    as: 'The note, with its number, where mystmd puts it',
    limits: 'No link back to where it is referenced.',
  },

  // Nothing to show.
  comment: { status: 'handled', from: '`%` comments', as: 'Nothing' },
  mystComment: { status: 'handled', from: '`%` comments', as: 'Nothing' },
  mystTarget: { status: 'handled', from: '`(label)=`', as: 'Nothing: mystmd has moved the label onto what it labels' },
  target: { status: 'handled', from: '`(label)=`', as: 'Nothing: mystmd has moved the label onto what it labels' },

  // Maths, and video.
  math: {
    status: 'handled',
    from: '`$$`, `{math}`',
    as: 'A formula set apart, rendered as the page is (KaTeX): HTML in its stylesheet and fonts, and MathML for screen readers, its number at its right',
    limits: 'TeX KaTeX cannot read fails the build.',
  },
  inlineMath: {
    status: 'handled',
    from: '`$x$`, `{math}`',
    as: 'A formula in its text, rendered as a set-apart one is',
  },
  iframe: {
    status: 'handled',
    from: '`{iframe}`',
    as: "A video of YouTube (from youtube-nocookie.com) or Vimeo (without tracking), framed at 16:9, loaded only as the reader reaches it, its caption the figure's",
    limits:
      'Any other address fails the build: a page frames no other site. Its height, alignment and placeholder image are ignored.',
  },

  // Citations, contents and the index.
  cite: {
    status: 'handled',
    from: '`{cite}`, `@key`',
    as: 'Its text, as mystmd gives it ("Knuth (1984)"), linked to its reference',
  },
  citeGroup: {
    status: 'handled',
    from: 'Several citations together, `[@a; @b]`',
    as: 'Its citations, each linked, in brackets where they are parenthetical: (Knuth, 1984; Lamport, 1994)',
  },
  bibliography: {
    status: 'handled',
    from: '`{bibliography}`',
    as: "The page's references, as mystmd formats them from the set's bibliography (`myst.yml`'s `project.bibliography`); a page that cites without one has them at its end, under References",
    limits:
      "A reference's formatting is mystmd's: its italics, bold and links to https addresses are kept, anything else is its text.",
  },
  toc: {
    status: 'handled',
    from: '`{toc}`',
    as: "The contents, or the page's sections, as mystmd writes them in its place: a list of links",
    limits: 'One mystmd cannot work out (no sections to list) is a warning of its own, and fails the build.',
  },
  genindex: {
    status: 'handled',
    from: '`{genindex}`',
    as: "The set's index entries (`{index}`), as mystmd writes them in its place: a list of terms, by letter, each linked to where it is",
  },

  // Tabs, cards and grids, as @mondarth/ui's Tabs, Card and Grid.
  tabSet: {
    status: 'handled',
    from: '`{tab-set}`',
    as: "Tabs: one panel shown at a time, chosen from a row of tabs, by the keyboard too (the theme's script); without it, every panel, each under its tab's label as a heading one under the heading it is under",
  },
  tabItem: {
    status: 'handled',
    from: '`{tab-item}`',
    as: 'A tab and its panel, the one marked `:selected:` shown first',
    limits: "A tab's label is its title as text: formatting in it is not shown.",
  },
  card: {
    status: 'handled',
    from: '`{card}`, `{grid-item-card}`',
    as: 'A Card: its header, title, content and footer on a surface; with a `:link:`, the whole card leads there, through its title',
    limits:
      'Its title is strong text, not a heading, and plain text: formatting in it is not shown. Its image and alignment options are ignored.',
  },
  cardTitle: { status: 'handled', from: "A card's title", as: "The Card's title" },
  header: { status: 'handled', from: "A card's `:header:`", as: "The Card's header" },
  footer: { status: 'handled', from: "A card's `:footer:`", as: "The Card's footer" },
  grid: {
    status: 'handled',
    from: '`{grid}`',
    as: "A Grid: its columns at four widths, as `{grid} 1 2 3 4` gives them, chosen by the room the grid has (the breakpoint tokens), its pieces as tall as each row's tallest",
    limits: "Its gutter and class options are ignored: the gap is the design system's.",
  },
  'grid-item': { status: 'handled', from: '`{grid-item}`', as: 'A piece of the Grid, holding what it holds' },

  // Not handled.
  inlineExpression: { status: 'unsupported', from: '`{eval}`', shows: 'Nothing: its value needs a kernel to work out' },
  outputs: { status: 'unsupported', from: "A `{code-cell}`'s outputs", shows: 'Nothing' },
  output: { status: 'unsupported', from: "A `{code-cell}`'s output", shows: 'Nothing' },
  anywidget: { status: 'unsupported', from: '`{anywidget}`', shows: 'Nothing' },
  proof: {
    status: 'unsupported',
    from: '`{prf:theorem}`, `{prf:lemma}` and the other proofs',
    shows: 'Its title and content, without a box, its kind or its number',
  },
  exercise: {
    status: 'unsupported',
    from: '`{exercise}`',
    shows: 'Its title and content, without a box or its number',
  },
  solution: {
    status: 'unsupported',
    from: '`{solution}`',
    shows: 'Its title ("Solution to Exercise 1") and content, without a box',
  },
  raw: {
    status: 'unsupported',
    from: '`{raw}`, `{raw:latex}`, `{raw:typst}`',
    shows: "Nothing: a page's HTML is the renderer's alone",
  },
  html: {
    status: 'unsupported',
    from: 'HTML written in Markdown',
    shows: "Nothing: a page's HTML is the renderer's alone",
  },
  mystDirective: {
    status: 'unsupported',
    from: 'A directive mystmd does not know (a plugin wanted)',
    shows: 'What it holds',
  },
  mystRole: { status: 'unsupported', from: 'A role mystmd does not know (a plugin wanted)', shows: 'What it holds' },
  mystDirectiveError: { status: 'unsupported', from: 'A directive mystmd could not read', shows: 'What it holds' },
};

/** The node types the renderer handles. */
export const HANDLED: ReadonlySet<string> = new Set(
  Object.entries(COVERAGE).flatMap(([type, coverage]) => (coverage.status === 'handled' ? [type] : [])),
);

/**
 * Escapes a table cell's text for Markdown: its pipes.
 * @param text - The text
 * @returns It, escaped
 */
function cell(text: string): string {
  return text.replace(/\|/g, '\\|');
}

/**
 * The developer documentation's coverage page, as Markdown.
 * @returns The page
 */
export function coveragePage(): string {
  const rows = Object.entries(COVERAGE);
  const handled = rows.flatMap(([type, c]) =>
    c.status === 'handled' ? [`| \`${type}\` | ${cell(c.from)} | ${cell(c.as)} | ${cell(c.limits ?? '')} |`] : [],
  );
  const unsupported = rows.flatMap(([type, c]) =>
    c.status === 'unsupported' ? [`| \`${type}\` | ${cell(c.from)} | ${cell(c.shows)} |`] : [],
  );
  return [
    '# What the renderer covers',
    '',
    '<!-- Written from packages/myst-render/src/coverage.ts by `pnpm --filter @mondarth/myst-render coverage`: edit',
    '     that, not this. A test fails while the two differ. -->',
    '',
    "Every node type mystmd writes into a page's content, and what the renderer ([](myst-render.md)) makes of it. A",
    'test builds a page using every directive and role mystmd knows, and fails on a node type not listed here, as after a',
    "mystmd upgrade. Whatever a page holds that is not handled is reported, for a set's build to fail on.",
    '',
    `## Handled (${String(handled.length)})`,
    '',
    '| Node | Written by | Rendered as | Limits |',
    '| ---- | ---------- | ----------- | ------ |',
    ...handled,
    '',
    `## Not handled yet (${String(unsupported.length)})`,
    '',
    '| Node | Written by | A page shows |',
    '| ---- | ---------- | ------------ |',
    ...unsupported,
    '',
  ].join('\n');
}
