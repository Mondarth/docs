# Design

## Documentation sets

The unit of documentation is a **set**, not a repository. A repository, often a monorepo, may hold several, each with
its own readers, where it is published, and version:

| Repository                    | Folder                    | Set                  | Audience |
| ----------------------------- | ------------------------- | -------------------- | -------- |
| `Mondarth/EMMA`               | `docs/`                   | (EMMA's developers)  | internal |
| `Mondarth/EMMA`               | `packages/extension/docs` | `emma/extension`     | public   |
| `Mondarth/EMMA`               | `packages/module/docs`    | `emma/module`        | public   |
| `Mondarth/fvtt-package-catalogue` | `docs/`               | (its developers)     | internal |
| `Mondarth/fvtt-package-catalogue` | `apps/catalogue/docs` | `catalogue/user`     | public   |
| `Mondarth/fvtt-package-catalogue` | `apps/accounts/docs`  | `accounts/user`      | public   |

Each set's folder holds a manifest, `mondarth-docs.json`, which names it, independent of the repository and the folder:

```json
{
  "product": "emma",
  "set": "extension",
  "title": "EMMA browser extension",
  "audience": "public",
  "version": { "from": "packages/extension/package.json" }
}
```

`audience`
: `public` sets are uploaded to docs.mondarth.com; `internal` sets are published to the repository's GitHub Pages.
  Both use the same theme, toolchain and commands.

`version`
: Where the set's version comes from: the package whose release it documents, so each set follows its own release
  line, not the repository's. Any JSON file with a `version`: a `package.json`, or a Foundry VTT module's `module.json`.

## docs.mondarth.com

A public set is published at `/<product>/<set>/<version>/`, with `/<product>/<set>/latest/` its newest version. Each
product has a page listing its sets, at `/<product>/`, and the front page lists the products. A set is uploaded, built,
by its repository's release workflow, with a key that may publish that set alone.

### Serving a page

A page is the documentation as uploaded, with the reader's place in Mondarth: docs.mondarth.com's app serves each
HTML page, putting the reader's account menu (`@mondarth/ui`'s `UserMenu`, from the session every Mondarth site shares),
and the notes on the page's version, into the regions the theme leaves for them ({doc}`theme`). nginx serves
everything else (styles, scripts, images) from the stored files, and, when the app does not answer, the HTML pages too,
as stored: the way to sign in, and no notes. So the documentation stays up while the app is down.

A set's versions are kept as revisions, `<product>/<set>/<version>/r<n>/`, a version's `current` and a set's `latest`
each a link, switched at once to a new revision, or back to an earlier one. `latest` is the newest version without a
pre-release part: pre-releases are published, listed and marked, but never `latest`. The site keeps its records (sets,
versions, revisions, the keys' hashes) in its own PostgreSQL database. An administrator makes a set's upload key with a
command in the site's container, `node build/keys.js create <product>/<set>`, shown once; signed-in owners will make their own.

## Publishing a version, at any time

A set's documentation is published apart from its package's release, so that it can be corrected for a version
already released, or published after the release it belongs to:

When its package is released
: The repository's release publishes the set's documentation at the new version, as it always does.

Corrections to a version already released
: Made on a **documentation maintenance branch**, cut from the package's release tag, such as
  `docs/emma-extension/0.16.x`, so that the documentation still matches that release's code: a fix goes into it by a
  pull request, often cherry-picked from `dev`. The workflow's manual run, **Publish documentation**, then builds the
  branch and publishes it as the version, or as each of several versions the fix applies to. Its inputs are the set,
  the versions, and the ref to build; the version given overrides the one the package's `package.json` names.

Each upload of a version to docs.mondarth.com is a **revision** of it: the newest is served, the earlier ones are
kept, to roll back to, and a page corrected after its version's first upload says when. An upload for a version not
yet published adds it, even one older than `latest`; `latest` moves only to a newer version.

Internal sets are not versioned: their GitHub Pages site is their current documentation, published as their
repository's release publishes it.

## The page shell

Every page, of every set, is complete static HTML in the shell of Mondarth's other sites: the Sphinx theme's templates
reproduce `@mondarth/ui`'s `AppShell` (the top bar, and the footer with the version at its far right) and style it with
the design tokens (`--mdr-*`), so a page looks right wherever it is served.

## The template

`pnpm create @mondarth/docs` adds a set to a new or existing repository, and, run again, brings it up to date
({doc}`create-docs`). A set owns its manifest, `conf.py` and pages, written once; the rest is generated, and written
again each run, unless it was changed by hand: its `compose.yaml`, which pins the toolchain image's major version; its
workflow; and its scripts, named for the set (`docs:extension:dev`, `docs:extension:build`), so that several sets live
side by side. The theme does the configuring (`configure(globals())`), so a set's `conf.py` is three lines, and a
change to it reaches every set through the image.

A public set is published at each release of the package it documents, as its tag is pushed, or as the release
workflow calls the set's; an internal set at each push to its branch that changes it. Both may be published by hand.

## The upload

A public set's workflow uploads each version it builds with `create-docs publish`, to docs.mondarth.com:

```text
PUT /api/v1/sets/<product>/<set>/versions/<version>
Authorization: Bearer <the set's key>
Content-Type: application/gzip

<the built HTML: a gzipped tar of _build/html, index.html at its root>
```

The key may publish its set alone. `<version>` is SemVer's. The site answers `201` with what it published,
`{"revision": <n>, "url": "<where the version is served>"}`, the upload its version's revision `n`; and with a JSON
`{"message": "…"}` when it refuses: `401` an unknown key, `403` another set's, `413` too large, `422` an archive it
cannot use. Until the site takes uploads, `create-docs publish` says docs.mondarth.com is not available yet.
