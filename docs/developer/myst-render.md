# The renderer

`packages/myst-render` (`@mondarth/myst-render`) renders mystmd's site output as HTML pages in the Mondarth shell. It
renders each set's upload on docs.mondarth.com ([](site.md)), and the site template wraps it for `myst start` and
`myst build --html` ([](myst-theme.md)).

## What it renders

mystmd builds a set into `_build/site` (`myst build --site`): `config.json` (the set's contents), `content/<slug>.json`
(each page's content, as mdast), `myst.search.json` (the search index), and the content's files under `public/`. The
renderer reads those and writes, for each page, a complete HTML document:

- the shell from `@mondarth/ui` (`AppShell`, `Brand`, `UserMenu`, `FooterLinks`), the same as the apps';
- the set's contents beside the article, collapsed to the section of the page being read, which is marked;
- the article: the page's content, the previous and next pages at its foot, and docs.mondarth.com's regions for the
  reader's account and the version notes (`<!--mdr:account-->`, `<!--mdr:versions-->`), as the theme writes them;
- the page's own sections beside it, from its second- and third-level headings.

A page the contents list as `hidden` (`config.json`'s `hiddenPages`) is rendered the same, but is in neither the contents
nor any page's previous and next: a page that has moved, say, reached by its old address.

A page reads in full without JavaScript. Code is highlighted as it is rendered (Shiki), in colours for a light page and
a dark one, which the stylesheet chooses between. The theme's script (`assets/mondarth.js`) only adds to a page: the
contents' toggle on a narrow screen, the search page's results, and the diagrams, drawn by mermaid, which a page with
none never fetches.

Maths is rendered as it is rendered too (KaTeX, `src/math.ts`): HTML, and MathML for screen readers, a numbered
formula's number at its right. A page with maths links KaTeX's stylesheet and fonts (`assets/katex/`, its WOFF2 fonts
alone); a page without never fetches them. TeX that KaTeX cannot read is reported, and fails the build.

A video (`{iframe}`) is framed from its host's player alone, YouTube's from youtube-nocookie.com and Vimeo's without
tracking, at 16:9, loaded as the reader reaches it, sandboxed (`src/embeds.ts`). Any other address is reported, and
fails the build: a page frames no other site.

Citations (`{cite}`, `@key`) link to their references, which a page lists where it places a `{bibliography}`, or else
at its end under References, as mystmd formats them from the set's bibliography (`project.bibliography` in its
`myst.yml`; `src/citations.ts`). A reference's HTML is rebuilt from what a reference holds: italics, bold, sub- and
superscripts, and links to https addresses. A `{toc}` and a `{genindex}` are written by mystmd in their place, as
lists of links, which render as any list does.

Tab sets, cards and grids are `@mondarth/ui`'s Tabs, Card and Grid. A tab set shows one panel at a time once the theme's
script has run (`enhanceTabs`, from `@mondarth/ui/tabs`); without it, every panel shows, each under its tab's label as
a heading one under the heading the tab set is under (`src/layout.ts`), so that the page reads in full and its headings
keep their order. A grid's columns are mystmd's, chosen by the room the grid has, not the window's (the design tokens'
breakpoints); a card with a `:link:` leads there, through its title.

Every link is relative, so a rendered set reads the same wherever it is served from. A page is a folder:
`guide/writing.md` becomes `guide/writing/index.html`, linked as `guide/writing/`. mystmd keeps a set's folders only
with `site.options.folders: true` in its `myst.yml`; without it, it flattens every page into the root.

## Content it renders

Everything Mondarth's sets use, and more: [](myst-render-coverage.md) lists every node type mystmd writes, what the
renderer makes of those it handles and where it falls short, and what a page shows for those it does not yet.
`src/components/Node.svelte` renders each.

That page is written from `src/coverage.ts`, the one record of the renderer's coverage: change that, with the
rendering, then run `pnpm --filter @mondarth/myst-render coverage`. Tests fail while the page differs from it, while
a type it calls handled has no rendering in `Node.svelte`, and on any node type mystmd writes that it does not list:
a probe (`tests/probe`) uses every directive and role mystmd knows, so an upgrade that brings a new one shows.

Whatever a page holds that is not handled is shown as best it can be, as the coverage page says, and reported. Raw
HTML is left out, as a page's HTML is the renderer's alone. `renderSite` returns what it reported for each page, for
a set's build to fail on.

## Using it

```typescript
import { ENGLISH, directorySink, directorySource, renderSite } from '@mondarth/myst-render';

const report = await renderSite(directorySource('docs/_build/site'), directorySink('docs/_build/html'), {
  siteName: 'Docs',
  homeUrl: 'https://docs.mondarth.com/',
  homeLabel: 'Mondarth Docs: home',
  footerLinks: [{ label: 'Source', href: 'https://github.com/Mondarth/docs' }],
  version: '1.2.3',
  lang: 'en',
  messages: ENGLISH,
});
```

`renderSite` reads from mystmd's output on disk (`directorySource`) or its content server (`serverSource`, as a theme
is given one in `CONTENT_CDN`), and writes the pages, the search page, the content's files, the search index, and the
theme's files (`assets/`). `renderPage` renders one page, for docs.mondarth.com to render each upload's pages as it
stores them. Rendering takes some 20 ms a page: a whole set is work for a worker, not a server's main thread.

## Building and testing

```bash
pnpm --filter @mondarth/myst-render build     # dist/index.js, and the theme in dist/assets
pnpm --filter @mondarth/myst-render test      # unit tests
pnpm --filter @mondarth/myst-render check     # svelte-check
pnpm --filter @mondarth/myst-render fixture   # build and render the fixture
pnpm test:e2e:render                          # the fixture in Chromium, Firefox and WebKit
```

The fixture (`tests/fixture`) is a small set using every element above, built by the mystmd the package pins. Its build
fails on anything mystmd warns of, or the renderer does not fully render. The end-to-end tests serve it one folder down
(`/html/`), so that each shows the links work away from a host's root, and check the shell, the contents, search, the
diagrams, the page without JavaScript, the phone layout, dark mode, and axe, light and dark.
