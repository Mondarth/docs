# Releases

Each package is released on its own by [semantic-release](https://semantic-release.gitbook.io), from the commits
that change it, when `dev` is merged into `main`: `feat` releases a minor version, `fix` a patch, a breaking change a
major one, and its tag is `<package name>-v<version>` (`release.base.js`).

A package that builds from another is released by the other's commits too: the folders its release names in `alsoFrom`
(`release-monorepo.js`, semantic-release-monorepo's filter widened to them). The site (`apps/site`) and the mystmd
template (`packages/myst-theme`) name the renderer, which their images hold, and the template the plugins too: a change
to the renderer alone releases both, and both images are built with it.

`release-monorepo.js` is the repository's own, so no update reaches it, and CI makes no release: after any semantic-release
major bump, run a release's dry run, which says each package's next version and its notes, without releasing:

```shell
cd packages/myst-theme
GITHUB_TOKEN=$(gh auth token) pnpm exec semantic-release --dry-run --no-ci --branches <branch>   # the bump's branch, pushed
```

The site template, `@mondarth/myst-theme`, is not published to a registry. Its release sets its version in
`package.json`, writes its changelog, and the release workflow (`.github/workflows/release.yml`) then:

1. builds the mystmd toolchain image from the release's tag, for `linux/amd64` and `linux/arm64`, and pushes it to
   `ghcr.io/mondarth/myst` as `<version>`, `<major>.<minor>`, `<major>` and `latest`;
2. brings `dev` up to date with the release commit;
3. publishes this documentation to GitHub Pages, at the template's version. GitHub lists a new artifact a moment after
   it is uploaded, and Pages' own deployment can fail for a moment, so the job waits until its artifact is listed, and
   deploys once more after a failure.

The renderer and the plugins are only tagged: the toolchain image and the site build them from this repository.

The Sphinx theme, `@mondarth/sphinx-theme`, and its image, `ghcr.io/mondarth/sphinx`, are retired: every set builds with
mystmd now. The images and tags published stay, for anything pinned to them; there are no new releases.

The site, `@mondarth/docs-site`, is not published to a registry either: when it is released, its image is built from
the release's tag, for `linux/amd64` and `linux/arm64`, and pushed to `ghcr.io/mondarth/docs-site` ([](deploy.md)).

`@mondarth/create-docs` is published to npm: its release builds it into `dist/` and publishes it with pnpm, through
npm's trusted publishing, so no token is kept, and npm records where it was built.

Nothing is released unless CI passes in full, this documentation and the renderer in the browsers with it. `pnpm release:dry-run` shows what
would be released.

## Setting up the repository

Once, before the first release:

The release App
: The release commits and pushes as this repository's own release GitHub App, apart from the catalogue's, so that
  neither can push to the other's repository. It needs Contents (read and write) and Pull requests (read and write),
  installed on this repository alone. Its client ID is the variable `RELEASE_APP_CLIENT_ID`, and a private key of it
  the secret `RELEASE_APP_PRIVATE_KEY` (Settings > Secrets and variables > Actions). Put it on the bypass list of the
  rulesets that protect `main` and `dev`.

The first tag
: semantic-release releases a package with no tag as `1.0.0`. So each package starts from a `v0.0.0` tag
  on `main`, made by hand:

  ```shell
  git tag -a @mondarth/myst-theme-v0.0.0 -m "The site template, before its first release" origin/main
  git push origin refs/tags/@mondarth/myst-theme-v0.0.0
  ```

  And so for each package: `@mondarth/create-docs-v0.0.0`, `@mondarth/docs-site-v0.0.0`,
  `@mondarth/myst-render-v0.0.0`, `@mondarth/myst-plugins-v0.0.0`.

npm, for create-docs
: npm's trusted publishing is set on a package that exists, so `@mondarth/create-docs` is published once by hand, as
  a placeholder, `0.0.0`, from `packages/create-docs`, logged in to npm as a member of the `@mondarth` organisation:

  ```shell
  pnpm --filter @mondarth/create-docs build
  cd packages/create-docs && pnpm publish --access public --no-git-checks
  ```

  Then, on npmjs.com, the package's Settings > Trusted publishing: GitHub Actions, repository `Mondarth/docs`,
  workflow `release.yml`; and Publishing access: require two-factor authentication and disallow tokens. Deprecate the
  placeholder once the first release is out: `npm deprecate @mondarth/create-docs@0.0.0 "A placeholder"`.

GitHub Pages
: Settings > Pages > Source: **GitHub Actions**. Turning Pages on creates the `github-pages` environment, limited to
  deployments from the default branch, `dev`: the release deploys from `main`, so add `main` to its deployment
  branches (Settings > Environments > github-pages > Deployment branches and tags), or the release's Pages job is
  refused before it starts.

The image's visibility
: Nothing to do: the image is labelled with this repository (`org.opencontainers.image.source`), which is public, so
  its package, `myst` under Mondarth's packages, is created public and linked to it, and documentation projects
  pull it without logging in.

## Using a release

A documentation set uses the image at its major version, `ghcr.io/mondarth/myst:0`, as `pnpm create @mondarth/docs`
writes its `compose.yaml` ([](create-docs.md)), so that it takes each release's fixes and features without a change of
its own.
