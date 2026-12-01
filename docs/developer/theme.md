# The theme

`packages/sphinx-theme` is Mondarth's Sphinx theme, `mondarth`, and the toolchain image it is installed in. A
documentation project uses it by name, in its `conf.py`:

```python
html_theme = 'mondarth'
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

## The toolchain image

`packages/sphinx-theme/Dockerfile`, built from the repository's root: a Node stage builds the generated parts (on the
builder's own platform: they are the same for every platform), then Python installs the pinned Sphinx, MyST, Mermaid
and autobuild (`requirements.txt`) and the theme. This repository's documentation is built with it
(`docs/compose.yaml`); a documentation project pins a release of it, `ghcr.io/mondarth/sphinx`.

## Tests

- `pnpm --filter @mondarth/sphinx-theme test`: the shell's templates, from what `@mondarth/ui` renders.
- `pnpm build:docs && pnpm test:e2e`: this documentation, built with the image, in Chromium, Firefox and WebKit: the
  shell, the contents, search, a phone's width, dark as the reader prefers, and no accessibility violations axe can
  find, light or dark.
