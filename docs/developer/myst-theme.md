# The site template

`packages/myst-theme` (`@mondarth/myst-theme`) is a mystmd site template: a set's pages rendered by the renderer
([](myst-render.md)) in the Mondarth shell, for `myst start` and `myst build --html`. It is for previewing a set as
it is written, and for sets published as static pages, such as internal sets on GitHub Pages; docs.mondarth.com
renders a public set's uploads with the renderer itself.

A set names it in its `myst.yml`, with Mondarth's plugins ([](myst-plugins.md)):

```yaml
project:
  plugins:
    - path/to/myst-plugins/dist/mondarth.mjs
site:
  template: path/to/myst-theme
  options:
    folders: true
```

The toolchain image will hold both, and `create-docs` write those lines (110f and 110g of the move to mystmd).

## Trying a set

`try` previews any set with the template, as it is now, Sphinx sets included:

```bash
pnpm --filter @mondarth/myst-theme try ../EMMA/docs            # myst start, on http://localhost:3000
pnpm --filter @mondarth/myst-theme try ../EMMA/docs --build    # myst build --html
pnpm --filter @mondarth/myst-theme try ../EMMA/docs --host 0.0.0.0 --port 3300
```

The preview answers on localhost alone, unless `--host` says where else: `--host 0.0.0.0` lets a browser outside the
container or virtual machine it runs in reach it, at the machine's address. `--port` moves it from 3000. mystmd's
content server, which each page's reload listens to, is on the port 1000 above (4000, or 4300 with `--port 3300`), so a
port forwarded to a container needs that one too.

It copies the set into a scratch folder (`<tmp>/mondarth-docs-try/<parent>-<folder>`, as `EMMA-docs`), so nothing in
the set changes, and builds the renderer and the plugins first where they are not. A set without a `myst.yml` is given
one: its contents from its folders (`myst init --write-toc`), its pages' folders kept, and its manifest's title. Any
set's is given the template and the plugins. Its `conf.py`'s substitutions are written in place, as the toolchain's preprocessor will.
What a Sphinx set uses that mystmd does not read (`toctree`, `{doc}`, Sphinx's glossary) shows as mystmd's warnings,
for the migration to fix. Edit the set, and try it again.

## What it does

`myst build --html`
: mystmd runs the template's render command (`src/render.ts`) with the set's content on its content server. Every
  page is written at its folder (`guide/setup/index.html`), with the search page, the content's files and the theme's,
  every link relative. What a page holds that the renderer does not handle is reported as a warning line (`⚠️`), as
  mystmd's own are, for a build to fail on.

`myst start`
: mystmd runs the template's preview server (`src/start.ts`), which renders each page as it is asked for, from what the
  content server has then, so an edit shows at once. Its pages reload themselves when mystmd says the content has
  changed. A page's address ends in a slash; one without is sent to it.

Both frame the pages from the set's manifest (`mondarth-docs.json`) and the version being built (`DOCS_VERSION`, `dev`
otherwise), as the Sphinx theme did: the footer links the set's source, where the manifest names one, and Mondarth's
terms and privacy notice; a public set's header offers the way to sign in. mystmd runs a template's commands in the
template's folder, so the set's is `MONDARTH_DOCS_DIR` where it is set, as the toolchain and `try` set it, or else the
folder mystmd was run in.

## The toolchain image

`ghcr.io/mondarth/myst` builds and previews a set with nothing of its own installed, as `ghcr.io/mondarth/sphinx` did
for Sphinx sets. It is built from this package (`Dockerfile`), released with it, and holds:

- mystmd, built from Mondarth's fork (Mondarth/mystmd), for its preprocessors, at the commit `MYSTMD_COMMIT` names;
  once mystmd releases them, it is mystmd's own release;
- this template, at `/opt/mondarth/theme`, with the renderer it runs;
- Mondarth's plugins, at `/opt/mondarth/plugins/mondarth.mjs`;
- `mondarth-docs`, its commands, run in the set's folder (`/docs`), and mystmd's own, as `myst`.

A set's `myst.yml` names the template and the plugins where the image holds them:

```yaml
project:
  plugins:
    - /opt/mondarth/plugins/mondarth.mjs
site:
  template: /opt/mondarth/theme
  options:
    folders: true
```

`mondarth-docs html`
: Builds the pages into `_build/html`. Anything mystmd reports, as a warning (`⚠️`) or an error (`⛔️`), the
  renderer's warnings with them, fails the build, each reported as the whole set builds, as Sphinx's `-W --keep-going`
  did. mystmd's own `--strict` misses some (an unknown directive) and never fails on a warning: the toolchain reads its
  output instead.

`mondarth-docs site`
: Builds mystmd's site output into `_build/site`, for docs.mondarth.com to render; the same.

`mondarth-docs livehtml`
: Previews the set on port 8000, reloading as it changes; mystmd's content server, which the pages reload from, is on
  `DOCS_RELOAD_PORT` (8001). Each page names that port, so a set's compose file publishes it as the same number
  outside the container as in, as create-docs writes it. Warnings do not stop it.

The container runs as the calling user, `DOCS_VERSION` the version a release build documents, as the Sphinx image's
did:

```bash
docker build -f packages/myst-theme/Dockerfile -t mondarth-myst .
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD/docs:/docs" -e DOCS_VERSION=1.2.3 mondarth-myst mondarth-docs html
```

The image is built when this package is released, from its tag. The renderer and the plugins are built into it as
they are at that tag: a change to either reaches the image with this package's next release.

`node packages/myst-theme/scripts/test-image.ts` tests a built image as a set's build uses it, as CI does after
building it: `tests/image-set` built, each of its substitutions checked, a broken copy refused, and the preview served.

## Testing

```bash
pnpm --filter @mondarth/myst-theme test   # the tests, of the built renderer and plugins: build them first
```

The tests copy the renderer's fixture, give it the template, the plugins and a public set's manifest, and build it with
`myst build --html`, checking the pages, the shell from the manifest, the plugins' content and a warning for what is not
rendered; and preview it with `myst start`, checking a page is served with its reload script, and a missing one is not.
