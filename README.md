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

These are being built in turn; see the [documentation](docs/index.md) for where they stand.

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
