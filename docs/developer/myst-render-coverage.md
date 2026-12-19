# What the renderer covers

<!-- Written from packages/myst-render/src/coverage.ts by `pnpm --filter @mondarth/myst-render coverage`: edit
     that, not this. A test fails while the two differ. -->

Every node type mystmd writes into a page's content, and what the renderer ([](myst-render.md)) makes of it. A
test builds a page using every directive and role mystmd knows, and fails on a node type not listed here, as after a
mystmd upgrade. Whatever a page holds that is not handled is reported, for a set's build to fail on.

## Handled (70)

| Node | Written by | Rendered as | Limits |
| ---- | ---------- | ----------- | ------ |
| `root` | A page | Its content, in the article |  |
| `block` | `+++` breaks, and notebook cells | Its content, as it is | A block's metadata (`+++ {…}`) is ignored. |
| `text` | Text | The text, escaped |  |
| `paragraph` | Paragraphs | `<p>` |  |
| `heading` | `#` headings | `<h1>`–`<h6>`, with mystmd's id; the second and third levels in the page's own contents | No link to the heading beside it (¶). |
| `strong` | `**strong**` | `<strong>` |  |
| `emphasis` | `*emphasis*` | `<em>` |  |
| `underline` | `{u}`, `{underline}` | `<u>` |  |
| `delete` | `{del}`, `{strike}` | `<del>` |  |
| `subscript` | `{sub}` | `<sub>` |  |
| `superscript` | `{sup}` | `<sup>` |  |
| `smallcaps` | `{sc}` | Small capitals |  |
| `inlineCode` | `` `code` `` | `<code>` |  |
| `abbreviation` | `{abbr}`, and the frontmatter's `abbreviations` | `<abbr>` with its title |  |
| `keyboard` | `{kbd}`, `{keyboard}` | `<kbd>` |  |
| `break` | A line ending in `\` | `<br>` |  |
| `thematicBreak` | `---` | `<hr>` |  |
| `span` | `{span}`, and `{index}` entries | `<span>` with its id and class: an index entry is where `{genindex}` links to |  |
| `div` | `{div}` | `<div>` with its class |  |
| `include` | `{include}`, `{literalinclude}` | The included content, as if written in place |  |
| `link` | Links, `{doc}`, `{download}`, `{button}` | `<a>`: within the set, relative to the page; a download's file copied into the output | A `{button}` is a plain link, not a button's look. |
| `crossReference` | `[](#label)`, `{ref}`, `{numref}`, `{eq}`, `{term}`, `{prf:ref}`, `@label` | `<a>` to the target's anchor, on its page; the text mystmd gives it, or its label | No preview of the target on hover, as mystmd's book theme shows. |
| `list` | `-` and `1.` lists | `<ul>`, `<ol>` from its start; tight or spread as written |  |
| `listItem` | A list item | `<li>` | A task list's box (`- [ ]`, `- [x]`) is not shown. |
| `table` | Pipe tables, `{table}`, `{list-table}`, `{csv-table}` | `<table>`, its header rows as its head, scrolling in its own box | Cells spanning rows or columns are not merged. |
| `tableRow` | A table row | `<tr>` |  |
| `tableCell` | A table cell | `<th>`, `<td>`, aligned as written |  |
| `definitionList` | Term and `: definition` lines | `<dl>` |  |
| `definitionTerm` | A defined term | `<dt>`, with mystmd's id for a glossary's |  |
| `definitionDescription` | A term's definition | `<dd>` |  |
| `glossary` | `{glossary}` | Its definition list |  |
| `admonition` | `{note}`, `{tip}`, `{important}`, `{warning}`, `{caution}`, `{attention}`, `{danger}`, `{error}`, `{hint}`, `{seealso}`, `{admonition}` | `@mondarth/ui`'s `Notice`, with its icon | Notice's five purposes stand for MyST's ten kinds: `hint` is a tip, `attention` important, `danger` and `error` a caution, `seealso` a note. An admonition with the `dropdown` class does not collapse. |
| `admonitionTitle` | An admonition's title | Its title, strong |  |
| `blockquote` | `>` quotes, `{blockquote}` | `<blockquote>` |  |
| `aside` | `{aside}`, `{margin}`, `{sidebar}`, `{topic}` | `<aside>`, in the flow of the article | Not set in the margin, and its kind (sidebar, topic) not shown. |
| `details` | `{dropdown}` | `<details>`, closed |  |
| `summary` | A dropdown's title | `<summary>` |  |
| `code` | Fenced code, `{code}`, `{code-block}`, `{literalinclude}` | Highlighted as the page is rendered (Shiki), light and dark; in a language it does not know, plain | Line numbers (`:linenos:`), emphasised lines and a file's name are not shown. Highlighted languages: bash and its aliases, JSON, JavaScript, TypeScript, Python, YAML, Svelte, HTML, CSS, SQL, Dockerfile, diff, INI, TOML, nginx. |
| `mermaid` | `{mermaid}` | Its source, drawn by the theme's script (mermaid, fetched only by a page with a diagram) | Shown as its source where no script runs. Drawn light or dark as the page loads, not redrawn if the reader switches. |
| `image` | Images, `{image}` | `<img>`, its file copied into the output, with its alt text and width | Its alignment and height are ignored. |
| `container` | `{figure}`, and a captioned table, code block or quote | `<figure>`, with mystmd's id |  |
| `caption` | A figure's caption | `<figcaption>` |  |
| `legend` | A figure's legend | Its text, beneath the caption |  |
| `captionNumber` | A numbered figure's, table's or code block's caption | Its number ("Figure 1:"), strong, before the caption |  |
| `embed` | `{embed}` | The embedded content, as if written in place | No link back to where it is embedded from. |
| `si` | `{si}` | Its quantity as mystmd writes it ("5 m") | The unit's name is not given to screen readers. |
| `chemicalFormula` | `{chem}` | The formula, as written | Its numbers are not set as subscripts: H2O, not H₂O. |
| `mdrRedirect` | `{redirect}` (Mondarth's plugins) | A page that sends the reader on at once (`<meta http-equiv="refresh">`), its head naming where as its own address, and saying where for anyone it does not send | A target is an address on the web or within the set; anything else is no redirect. |
| `footnoteReference` | `[^name]` | Its number, raised, linking to its note |  |
| `footnoteDefinition` | `[^name]: note` | The note, with its number, where mystmd puts it | No link back to where it is referenced. |
| `comment` | `%` comments | Nothing |  |
| `mystComment` | `%` comments | Nothing |  |
| `mystTarget` | `(label)=` | Nothing: mystmd has moved the label onto what it labels |  |
| `target` | `(label)=` | Nothing: mystmd has moved the label onto what it labels |  |
| `math` | `$$`, `{math}` | A formula set apart, rendered as the page is (KaTeX): HTML in its stylesheet and fonts, and MathML for screen readers, its number at its right | TeX KaTeX cannot read fails the build. |
| `inlineMath` | `$x$`, `{math}` | A formula in its text, rendered as a set-apart one is |  |
| `iframe` | `{iframe}` | A video of YouTube (from youtube-nocookie.com) or Vimeo (without tracking), framed at 16:9, loaded only as the reader reaches it, its caption the figure's | Any other address fails the build: a page frames no other site. Its height, alignment and placeholder image are ignored. |
| `cite` | `{cite}`, `@key` | Its text, as mystmd gives it ("Knuth (1984)"), linked to its reference |  |
| `citeGroup` | Several citations together, `[@a; @b]` | Its citations, each linked, in brackets where they are parenthetical: (Knuth, 1984; Lamport, 1994) |  |
| `bibliography` | `{bibliography}` | The page's references, as mystmd formats them from the set's bibliography (`myst.yml`'s `project.bibliography`); a page that cites without one has them at its end, under References | A reference's formatting is mystmd's: its italics, bold and links to https addresses are kept, anything else is its text. |
| `toc` | `{toc}` | The contents, or the page's sections, as mystmd writes them in its place: a list of links | One mystmd cannot work out (no sections to list) is a warning of its own, and fails the build. |
| `genindex` | `{genindex}` | The set's index entries (`{index}`), as mystmd writes them in its place: a list of terms, by letter, each linked to where it is |  |
| `tabSet` | `{tab-set}` | Tabs: one panel shown at a time, chosen from a row of tabs, by the keyboard too (the theme's script); without it, every panel, each under its tab's label as a heading one under the heading it is under |  |
| `tabItem` | `{tab-item}` | A tab and its panel, the one marked `:selected:` shown first | A tab's label is its title as text: formatting in it is not shown. |
| `card` | `{card}`, `{grid-item-card}` | A Card: its header, title, content and footer on a surface; with a `:link:`, the whole card leads there, through its title | Its title is strong text, not a heading, and plain text: formatting in it is not shown. Its image and alignment options are ignored. |
| `cardTitle` | A card's title | The Card's title |  |
| `header` | A card's `:header:` | The Card's header |  |
| `footer` | A card's `:footer:` | The Card's footer |  |
| `grid` | `{grid}` | A Grid: its columns at four widths, as `{grid} 1 2 3 4` gives them, chosen by the room the grid has (the breakpoint tokens), its pieces as tall as each row's tallest | Its gutter and class options are ignored: the gap is the design system's. |
| `grid-item` | `{grid-item}` | A piece of the Grid, holding what it holds |  |

## Not handled yet (12)

| Node | Written by | A page shows |
| ---- | ---------- | ------------ |
| `inlineExpression` | `{eval}` | Nothing: its value needs a kernel to work out |
| `outputs` | A `{code-cell}`'s outputs | Nothing |
| `output` | A `{code-cell}`'s output | Nothing |
| `anywidget` | `{anywidget}` | Nothing |
| `proof` | `{prf:theorem}`, `{prf:lemma}` and the other proofs | Its title and content, without a box, its kind or its number |
| `exercise` | `{exercise}` | Its title and content, without a box or its number |
| `solution` | `{solution}` | Its title ("Solution to Exercise 1") and content, without a box |
| `raw` | `{raw}`, `{raw:latex}`, `{raw:typst}` | Nothing: a page's HTML is the renderer's alone |
| `html` | HTML written in Markdown | Nothing: a page's HTML is the renderer's alone |
| `mystDirective` | A directive mystmd does not know (a plugin wanted) | What it holds |
| `mystRole` | A role mystmd does not know (a plugin wanted) | What it holds |
| `mystDirectiveError` | A directive mystmd could not read | What it holds |
