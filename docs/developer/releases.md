# Releases

Each package is released on its own by [semantic-release](https://semantic-release.gitbook.io), from the commits
that change it (`semantic-release-monorepo`), when `dev` is merged into `main`: `feat` releases a minor version, `fix`
a patch, a breaking change a major one, and its tag is `<package name>-v<version>` (`release.base.js`).

The theme, `@mondarth/sphinx-theme`, is not published to a registry. Its release sets its version in `package.json`
and `pyproject.toml`, writes its changelog, and the release workflow (`.github/workflows/release.yml`) then:

1. builds the toolchain image from the release's tag, for `linux/amd64` and `linux/arm64` (its Node stage on the
   builder's own platform, never emulated), and pushes it to `ghcr.io/mondarth/sphinx` as `<version>`,
   `<major>.<minor>`, `<major>` and `latest`;
2. brings `dev` up to date with the release commit;
3. publishes this documentation to GitHub Pages, at the theme's version. GitHub lists a new artifact a moment after
   it is uploaded, and Pages' own deployment can fail for a moment, so the job waits until its artifact is listed, and
   deploys once more after a failure.

Nothing is released unless CI passes in full, the theme in the browsers with it. `pnpm release:dry-run` shows what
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
: semantic-release-monorepo releases a package with no tag as `1.0.0`. So each package starts from a `v0.0.0` tag
  on `main`, made by hand:

  ```shell
  git tag -a @mondarth/sphinx-theme-v0.0.0 -m "The theme, before its first release" origin/main
  git push origin refs/tags/@mondarth/sphinx-theme-v0.0.0
  ```

GitHub Pages
: Settings > Pages > Source: **GitHub Actions**. Turning Pages on creates the `github-pages` environment, limited to
  deployments from the default branch, `dev`: the release deploys from `main`, so add `main` to its deployment
  branches (Settings > Environments > github-pages > Deployment branches and tags), or the release's Pages job is
  refused before it starts.

The image's visibility
: Nothing to do: the image is labelled with this repository (`org.opencontainers.image.source`), which is public, so
  its package, `sphinx` under Mondarth's packages, is created public and linked to it, and documentation projects
  pull it without logging in.

## Using a release

A documentation project pins the image, which Dependabot keeps up to date:

```yaml
services:
  docs:
    image: ghcr.io/mondarth/sphinx:0.1.0
```
