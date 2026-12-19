# Mondarth docs

Mondarth's documentation tooling, and the home of Mondarth's public documentation at
[docs.mondarth.com](https://docs.mondarth.com):

- **The Mondarth Sphinx theme**: [Sphinx](https://www.sphinx-doc.org) and [MyST](https://myst-parser.readthedocs.io)
  in the Mondarth design language, its pages in the same shell as Mondarth's other sites.
- **The toolchain image**, `ghcr.io/mondarth/sphinx`: Sphinx, MyST and the theme, pinned, so a documentation project
  needs no Python of its own.
- **The project template**, `pnpm create @mondarth/docs`: a documentation set's folder, the pnpm scripts to preview
  and build it, its Docker setup and the workflow that publishes it, in a new or existing repository, monorepos too.
- **docs.mondarth.com**: each public documentation set by product, set and version (`/emma/extension/latest/`). A
  repository may hold several sets, internal ones published to its GitHub Pages instead.
- **The renderer**, `@mondarth/myst-render`: [mystmd](https://mystmd.org)'s site output as pages in the Mondarth shell,
  readable without JavaScript, for the move from Sphinx to mystmd ([developer docs](docs/developer/myst-render.md)).
- **The mystmd plugins**, `@mondarth/myst-plugins`: the roles and directives Mondarth's sets use that mystmd has not
  ([developer docs](docs/developer/myst-plugins.md)).
- **The mystmd site template**, `@mondarth/myst-theme`: the renderer for `myst start` and `myst build --html`, with
  `pnpm --filter @mondarth/myst-theme try <set>` to preview any set with it ([developer docs](docs/developer/myst-theme.md)).
- **The mystmd toolchain image**, `ghcr.io/mondarth/myst`: mystmd (from Mondarth's fork, for its preprocessors), the
  template, the renderer and the plugins, with `mondarth-docs html`, `site` and `livehtml`, so a set needs nothing of its
  own installed.

The theme and its toolchain image are built (this repository's own documentation uses them); the template and the
site follow. See the [documentation](docs/index.md).

## Developing

You need Node.js 24 or later, [pnpm](https://pnpm.io) 12 and Docker. Python is never installed on the host.

```shell
pnpm install          # also installs the git hooks
pnpm devserve:docs    # the documentation with live reload, on http://localhost:8090
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow, checks and commit messages.

## Licence

[MIT](LICENSE).

## AI Disclosure

Parts of this project, including code, tests, configuration and documentation, were produced with AI assistance. All
changes are human-reviewed before they are merged.
