# Mondarth docs

Mondarth's documentation tooling, and the home of Mondarth's public documentation at
[docs.mondarth.com](https://docs.mondarth.com).

It is made of four parts, each built in turn:

The Mondarth Sphinx theme
: A theme for [Sphinx](https://www.sphinx-doc.org) and [MyST](https://myst-parser.readthedocs.io) in the Mondarth
  design language. Its pages are wrapped in the same shell as Mondarth's other sites: the top bar, and the footer with
  the version at its far right.

The toolchain image
: `ghcr.io/mondarth/sphinx`: Sphinx, MyST and the theme, pinned, in a container image, so a documentation project
  needs no Python of its own.

The project template
: `pnpm create @mondarth/docs`: writes a `docs/` folder, the pnpm scripts to preview and build it, its Docker setup,
  and the workflow that publishes it, into a new or existing repository.

docs.mondarth.com
: Where each public documentation set is published, at `/<product>/<set>/<version>/`, with `latest` the newest. A
  repository may hold several sets, such as a product's user guides beside its developers' internal documentation (see
  [Design](developer/design.md)).

```{toctree}
:maxdepth: 2
:caption: Developers

developer/index
```
