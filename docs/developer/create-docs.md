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
| `<dir>/myst.yml`: its title, its contents (`project.toc`), the image's template and Mondarth's plugins | the set's: written once |
| `<dir>/index.md`, the first page | the set's: written once |
| `.nvmrc`, at the repository's root: the Node.js the set's workflow runs (Node.js 26) | the repository's: written only where it has none |
| `<dir>/compose.yaml`: the toolchain image, `ghcr.io/mondarth/myst:0` | generated |
| `<dir>/.gitignore`: the build | generated |
| `.github/workflows/docs-<product>-<set>.yml` | generated |
| `package.json` scripts: `docs:<name>:dev`, `docs:<name>:build`, `docs:<name>:check` | generated |
| `package.json` devDependency: `@mondarth/create-docs` | added once |
| `<dir>/.create-docs-lock.json`: what it wrote, and how the set is laid out | create-docs' own |

The set's workflow sets up Node.js from the repository's `.nvmrc` (`actions/setup-node`'s `node-version-file`), as its
other CI does, and as a version manager does on a developer's machine (fnm, nvm): one file names the Node.js every one
of them runs, so that moving to another is a change to it alone.

The scripts' name is the set's, unless another set's scripts have it, when it is the product's and the set's
(`docs:aide-extension:build`); `--name` chooses it.

## What git does not keep

A set's pages may need what git does not keep, as EMMA's extension guide needs the store screenshots its releases
carry. The repository's own script `docs:<name>:prepare`, if it has one, fetches or makes it: the set's build and
preview scripts run it first, and its workflow before every build, with the workflow's `GITHUB_TOKEN` as `GH_TOKEN`, for
the GitHub CLI. create-docs writes no such script: it is the repository's.

## Writing a set

A set is mystmd's: Markdown pages (MyST), each listed in its `myst.yml`'s contents, `project.toc`, the first its home:

```yaml
project:
  toc:
    - file: index.md
    - file: guide/index.md
      children:
        - file: guide/setup.md
    - title: Reference
      children:
        - file: reference/glossary.md
```

What mystmd reads is in [its guide](https://mystmd.org/guide); what the renderer shows of it, and does not yet, is in
[](myst-render-coverage.md). Mondarth's plugins ([](myst-plugins.md)) add `{program}`, `{command}`, `{rubric}`,
`{todo}`, `{todolist}` and `{redirect}`, and the set's substitutions: each `{{ name }}` in its pages, written as its
value, MyST, from its manifest:

```json
{
  "substitutions": { "pdt": "{program}`pdt`" }
}
```

`myst.yml` also names the toolchain image's site template and Mondarth's plugins, which its build needs: create-docs
writes them, and the image's commands say so if they are missing.

## Moving a Sphinx set

`pnpm exec create-docs migrate --dir <dir>` moves a Sphinx set to mystmd, in place, then brings its generated files up
to date for it. Bringing a Sphinx set up to date without it is refused, as its compose file would build it with the
mystmd image. It:

- writes `myst.yml`, its contents from the set's `toctree`s, from its first page down, a caption a heading over its
  pages, and removes the `toctree`s: the contents beside each page list its pages;
- rewrites `{doc}` roles as Markdown links;
- moves `conf.py`'s `myst_substitutions` into the manifest, and removes `conf.py`, saying what else it set;
- writes Sphinx's glossary syntax (terms, then their definition indented) as MyST's, a synonym pointing to its term;
- writes a page that redirected with raw HTML as Mondarth's `{redirect}`;
- labels each heading a link names by its anchor, as Sphinx made it (`(anchor)=`), so the link holds, and mystmd does
  not warn of an implicit reference; a heading whose text repeats in its page is labelled each time;
- drops `orphan` from a page's frontmatter, listing the page in the contents as `hidden: true` if no `toctree` lists
  it, as mystmd builds only the pages its contents list (a page that has moved is an orphan, mostly); and drops
  sphinxcontrib-mermaid's options, a caption written as a figure;
- says what is left to look at: a page in no `toctree` that is no orphan, a link to an anchor no heading has, `_static/` and
  `_templates/`.

A git repository keeps what was there: `git diff` shows what it changed. Build the set (`pnpm docs:<name>:build`) to see
anything mystmd reports, which fails the build.

## Bringing a set up to date

`pnpm exec create-docs --dir <dir>` writes the generated files again, as the installed create-docs writes them: its
devDependency, which Dependabot keeps up to date, says which. What the set owns is never written again. A generated
file changed by hand since create-docs last wrote it is kept, and the difference shown, and create-docs exits `1`;
`--force` replaces it.

## Publishing

The set's workflow builds it on each pull request that changes it, and publishes it:

Public sets, to docs.mondarth.com
: Its site output (`mondarth-docs site`), with its manifest, which the site renders in the Mondarth shell ([](site.md)).
  At each release of the package it documents, by the repository's release workflow calling the set's, with the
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
  branch ([](design.md)), or a release's documentation published after it.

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
  environment variable `MONDARTH_DOCS_KEY`. An administrator of docs.mondarth.com makes the key, in the site's
  container ([](deploy.md)), and it is shown once, so it goes straight into the secret:

  ```shell
  # On the docs.mondarth.com server, in the site's deployment folder
  docker compose exec site node build/keys.js create emma/extension --title "EMMA browser extension" --product-title EMMA
  # In the set's repository: paste the key when asked
  gh secret set MONDARTH_DOCS_KEY_EMMA_EXTENSION
  ```
- **An internal set:** Settings > Pages > Source: **GitHub Actions**, and the `github-pages` environment open to the
  branch that publishes it (Settings > Environments > github-pages > Deployment branches and tags): turning Pages on
  allows the default branch alone.

## Developing create-docs

`packages/create-docs`, TypeScript built into `dist/` (`pnpm --filter @mondarth/create-docs build`). Its tests write
sets into temporary repositories, migrate a Sphinx set, check the setup against a stand-in GitHub CLI, and upload to a
stand-in docs.mondarth.com (`pnpm --filter @mondarth/create-docs test`). CI's toolchain image job writes a public and
an internal set into a new repository, reads their workflows with actionlint and shellcheck, and builds the public one,
a substitution with it, with the image it has just built.
