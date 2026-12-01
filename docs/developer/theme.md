# The theme

`packages/sphinx-theme` is Mondarth's Sphinx theme, `mondarth`, and the toolchain image it is installed in.

## A set's configuration

A documentation set's `conf.py` is the theme's configuration, from the set's manifest, `mondarth-docs.json`, beside
it ({doc}`design`):

```python
from mondarth_sphinx_theme import configure

configure(globals())
```

`configure` checks the manifest, saying each field it cannot use, and sets what every set shares:

| Setting | From |
| --- | --- |
| `project`, `html_title` | the manifest's `title` |
| `author`, `copyright` | its `author`, or Mondarth |
| `release`, `version` | `DOCS_VERSION`, which a release build sets; `dev` otherwise |
| `extensions` | MyST, Mermaid, and Sphinx's to-dos, shown in internal sets alone |
| `html_theme_options` | the footer's links: the manifest's `source`, when it names one, then Mondarth's terms and privacy notice |
| `templates_path`, `html_static_path` | `_templates` and `_static`, when the folder has them |
| `html_context` | `mondarth_docs`: the set's product, name and audience, for templates |

A set adds to it after the call, and what it sets then overrides the theme's: an extension of its own
(`extensions.append('sphinx.ext.autodoc')`), or its own theme options. The options the theme takes:

```python
html_theme_options = {
    'site_name': 'Docs',  # beside the logo
    'home_url': 'https://docs.mondarth.com/',  # where the logo leads
    'home_label': 'Mondarth Docs: home',
    'footer_links': [('Source', 'https://github.com/…'), ('Terms', 'https://accounts.mondarth.com/terms')],
    'navigation_depth': '3',
}
```

## How a page is made

Every page is Sphinx's basic page in the Mondarth shell. The shell is not written again for the theme: it is
`@mondarth/ui`'s own `AppShell`, `Brand` (as the documentation's site, `data-site="docs"`) and `FooterLinks`,
rendered once, at build time:

1. `generate/Shell.svelte` frames a page with them, with markers (`generate/markers.ts`) where each site's values go.
2. `generate/build.ts` renders it with Svelte's server renderer, through Vite (which processes `@mondarth/ui` and the
   design tokens' SVG logos, `ssr.noExternal`), and `generate/shell.ts` cuts it where the content goes into
   `shell-start.html` and `shell-end.html`, its markers turned into Jinja: the theme's options, the release, the
   footer's links in a loop.
3. The stylesheet, `static/mondarth.css`, is `@mondarth/ui/theme.css` (and so the design tokens, light and dark), the
   shell's components' own styles, and the documentation's (`styles/docs.css`), in the tokens alone.
4. `src/nav.ts` is built into `static/mondarth.js`: the contents' toggle on a narrow screen.

The generated parts are not committed: `pnpm --filter @mondarth/sphinx-theme build` makes them, and the toolchain
image's build does. If `@mondarth/ui` changes what its pieces write, so that a marker is lost, the build stops and
says which (`tests/shell.test.ts`).

`layout.html` puts the shell around the documentation's contents (the toctree, collapsed to the page's section), the
article, its previous and next pages, and its own contents on a wide screen. Narrower, the page's own contents go,
and then the contents open from the header, over the page. The theme also gives Sphinx's toctree captions the
heading level their role requires (`__init__.py`), which Sphinx leaves out.

## What docs.mondarth.com fills in

Two regions of each page are docs.mondarth.com's to fill as it serves the page, each between two comments, holding
what the page shows without it, as stored:

| Region | Where | As stored |
| --- | --- | --- |
| `<!--mdr:account-->` | the header's end | a public set's: the way to sign in (`sign_in_url`, which `configure` sets to Mondarth's accounts); an internal set's: nothing |
| `<!--mdr:versions-->` | the article's start | nothing |

The site puts the reader's own account menu, `@mondarth/ui`'s `UserMenu`, in the first, and the notes on the page's
version in the second: which version it is, the newer one there is, and when it was corrected ({doc}`design`). When the
site's app is down, the page is served as stored, and reads as it would anywhere else.

## The toolchain image

`packages/sphinx-theme/Dockerfile`, built from the repository's root: a Node stage builds the generated parts (on the
builder's own platform: they are the same for every platform), then Python installs the pinned Sphinx, MyST, Mermaid
and autobuild (`requirements.txt`) and the theme. This repository's documentation is built with it
(`docs/compose.yaml`); a documentation project pins a release of it, `ghcr.io/mondarth/sphinx`.

The image runs the build in the set's folder (`/docs`), with its own makefile (`toolchain/Makefile`), so a set has
none: `mondarth-docs html` builds the HTML into `_build/html`, any warning failing it, each reported first, and
`mondarth-docs livehtml` rebuilds it, and reloads the browser, on every change.

## Tests

- `pnpm --filter @mondarth/sphinx-theme test`: the shell's templates, from what `@mondarth/ui` renders.
- `pnpm test:theme`: the theme's Python, `configure` and the manifest it reads, in the toolchain image
  (`tests/python`), as CI's Documentation job runs them.
- `pnpm build:docs && pnpm test:e2e`: this documentation, built with the image, in Chromium, Firefox and WebKit: the
  shell, the contents, search, a phone's width, dark as the reader prefers, and no accessibility violations axe can
  find, light or dark.
