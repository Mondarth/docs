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
  line, not the repository's.

## docs.mondarth.com

A public set is published at `/<product>/<set>/<version>/`, with `/<product>/<set>/latest/` its newest version. Each
product has a page listing its sets, at `/<product>/`, and the front page lists the products. A set is uploaded, built,
by its repository's release workflow, with a key that may publish that set alone.

## The page shell

Every page, of every set, is complete static HTML in the shell of Mondarth's other sites: the Sphinx theme's templates
reproduce `@mondarth/ui`'s `AppShell` (the top bar, and the footer with the version at its far right) and style it with
the design tokens (`--mdr-*`), so a page looks right wherever it is served.

## The template

`pnpm create @mondarth/docs` adds a set to a new or existing repository: `--dir` chooses its folder
(`packages/extension/docs`), and it writes the manifest, the pages to start from, scripts named for the set
(`docs:extension:dev`, `docs:extension:build`) so that several sets live side by side, the Docker setup, and the
workflow that publishes the set when its package is released. Run again, it brings the files it wrote up to date.
