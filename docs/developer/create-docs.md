# create-docs

`@mondarth/create-docs` adds a documentation set to a repository, and keeps it up to date. Run from the repository's
root, where its `package.json` is:

```shell
pnpm create @mondarth/docs --dir packages/extension/docs
```

It asks for what it is not given: the set's product and name (its address on docs.mondarth.com,
`/<product>/<set>/<version>/`), its title, its audience, and the JSON file with the version it documents: the package's `package.json`, or a Foundry VTT
module's `module.json`, whose releases' tags it is then told (`--tag-prefix`). `--yes` asks
nothing, and takes the defaults; `--help` lists the options.

## What it writes

| File | Whose |
| --- | --- |
| `<dir>/mondarth-docs.json`, the set's manifest | the set's: written once |
| `<dir>/conf.py`: `configure(globals())`, from the theme | the set's: written once |
| `<dir>/index.md`, the first page | the set's: written once |
| `<dir>/compose.yaml`: the toolchain image, `ghcr.io/mondarth/sphinx:0` | generated |
| `<dir>/.gitignore`: the build | generated |
| `.github/workflows/docs-<product>-<set>.yml` | generated |
| `package.json` scripts: `docs:<name>:dev`, `docs:<name>:build`, `docs:<name>:check` | generated |
| `package.json` devDependency: `@mondarth/create-docs` | added once |
| `<dir>/.create-docs-lock.json`: what it wrote, and how the set is laid out | create-docs' own |

The scripts' name is the set's, unless another set's scripts have it, when it is the product's and the set's
(`docs:aide-extension:build`); `--name` chooses it.

## What git does not keep

A set's pages may need what git does not keep, as EMMA's extension guide needs the store screenshots its releases
carry. The repository's own script `docs:<name>:prepare`, if it has one, fetches or makes it: the set's build and
preview scripts run it first, and its workflow before every build, with the workflow's `GITHUB_TOKEN` as `GH_TOKEN`, for
the GitHub CLI. create-docs writes no such script: it is the repository's.

## Extensions

The toolchain image has these Sphinx extensions installed. The theme's `configure(globals())` switches on the first
three in every set; the others are there for a set to switch on, in its `conf.py`, after the call:

| Extension | Switched on | What it gives |
| --- | --- | --- |
| `myst_parser` | always | Markdown pages (MyST), with `colon_fence`, `deflist` and `substitution` |
| `sphinx.ext.todo` | always | `{todo}` notes, shown in internal sets alone |
| `sphinxcontrib.mermaid` | always | `{mermaid}` diagrams |
| `sphinx_design` | by the set | grids, cards, tabs, dropdowns and badges (`{grid}`, `{card}`, `{tab-set}`, `{dropdown}`) |
| `sphinxcontrib.youtube` | by the set | embedded videos (`{youtube}`, `{vimeo}`) |

Sphinx's own extensions (`sphinx.ext.*`), such as `sphinx.ext.intersphinx` or `sphinx.ext.autosectionlabel`, come with
it. To switch one on, add it to the set's `conf.py`:

```python
from mondarth_sphinx_theme import configure

configure(globals())

extensions += ['sphinx_design', 'sphinxcontrib.youtube']
```

An extension the image does not have is a change to the image: its `packages/sphinx-theme/requirements.txt`, pinned,
released with the theme.

## Bringing a set up to date

`pnpm exec create-docs --dir <dir>` writes the generated files again, as the installed create-docs writes them: its
devDependency, which Dependabot keeps up to date, says which. What the set owns is never written again. A generated
file changed by hand since create-docs last wrote it is kept, and the difference shown, and create-docs exits `1`;
`--force` replaces it.

## Publishing

The set's workflow builds it on each pull request that changes it, and publishes it:

Public sets, to docs.mondarth.com
: At each release of the package it documents, by the repository's release workflow calling the set's, with the
  release's tag as its ref and the set's key:

  ```yaml
  extension-docs:
    needs: release
    if: needs.release.outputs.extension-version != ''
    permissions:
      contents: read
    uses: ./.github/workflows/docs-emma-extension.yml
    with:
      ref: extension-v${{ needs.release.outputs.extension-version }}
    secrets: inherit
  ```

  The set's workflow is started by the release's tag too (`<package>-v<version>`, or `v<version>` for the repository's
  own `package.json`; `--tag-prefix` chooses), but only by a tag pushed with a token other than the default
  `GITHUB_TOKEN`, on a commit that does not say `[skip ci]`; semantic-release's release commits say it, so a repository
  released by semantic-release has its release workflow call the set's, as above. By hand, **Run workflow** publishes
  any versions, from any branch, tag or commit: a set's first publication, a correction, from the set's maintenance
  branch ({doc}`design`), or a release's documentation published after it.

Internal sets, to the repository's GitHub Pages
: At each push to their branch (`main`; `--branch` chooses) that changes the set or the package it documents, and by
  hand. Their site is their current documentation alone.

  A repository whose Pages site holds more than the set, as the catalogue's holds its Storybooks beside its
  documentation, publishes it itself: `--publish self` leaves it so, the set's workflow building it on pull requests
  alone, and the repository's own workflow building it as `pnpm docs:<name>:build` does, into the site it publishes.

## The one step on GitHub

Publishing needs one thing only the repository's maintainer can do, which create-docs says when it writes the set, and
`pnpm docs:<name>:check` checks, with the GitHub CLI:

- **A public set:** its upload key for docs.mondarth.com, as a repository secret of its own, named for the set:
  `MONDARTH_DOCS_KEY_<PRODUCT>_<SET>`, such as `MONDARTH_DOCS_KEY_EMMA_EXTENSION` (`gh secret set
  MONDARTH_DOCS_KEY_EMMA_EXTENSION`). Each key may publish its own set alone, so a repository with several public sets,
  such as EMMA's extension and module, keeps a key for each; its workflow gives `create-docs publish` its own, as the
  environment variable `MONDARTH_DOCS_KEY`.
- **An internal set:** Settings > Pages > Source: **GitHub Actions**, and the `github-pages` environment open to the
  branch that publishes it (Settings > Environments > github-pages > Deployment branches and tags): turning Pages on
  allows the default branch alone.

## Developing create-docs

`packages/create-docs`, TypeScript built into `dist/` (`pnpm --filter @mondarth/create-docs build`). Its tests write
sets into temporary repositories, check the setup against a stand-in GitHub CLI, and upload to a stand-in
docs.mondarth.com (`pnpm --filter @mondarth/create-docs test`). CI's Documentation job writes a public and an internal
set into a new repository, reads their workflows with actionlint and shellcheck, and builds the public one with the
toolchain image it has just built.
