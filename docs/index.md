# Mondarth docs

Mondarth's documentation tooling, and the home of Mondarth's public documentation at
[docs.mondarth.com](https://docs.mondarth.com).

Documentation is written in [MyST Markdown](https://mystmd.org) and built with mystmd. It is made of these parts:

The renderer and the plugins
: `@mondarth/myst-render` renders mystmd's output as pages in the Mondarth design language, wrapped in the same shell as
  Mondarth's other sites: the top bar, and the footer with the version at its far right. `@mondarth/myst-plugins`
  adds the roles and directives the sets use.

The toolchain image
: `ghcr.io/mondarth/myst`: mystmd, the site template, the renderer and the plugins, pinned, in a container image, so a
  documentation set needs nothing of its own installed.

The project template
: `pnpm create @mondarth/docs`: writes a `docs/` folder, the pnpm scripts to preview and build it, its Docker setup,
  and the workflow that publishes it, into a new or existing repository.

docs.mondarth.com
: Where each public documentation set is published, at `/<product>/<set>/<version>/`, with `latest` the newest. A
  repository may hold several sets, such as a product's user guides beside its developers' internal documentation (see
  [Design](developer/design.md)).
