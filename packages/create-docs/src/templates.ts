import type { Manifest } from './manifest.js';

/**
 * What create-docs writes. A set owns its manifest, conf.py and pages, written once; the rest is generated, and
 * brought up to date each time create-docs runs (scaffold.ts).
 */

/**
 * The toolchain image: Sphinx, MyST and the Mondarth theme, at the newest release of its major version, so that a
 * set takes the theme's fixes and features without a change of its own. `DOCS_IMAGE` replaces it, as CI does to build
 * a set with the image it has just built.
 */
export const TOOLCHAIN_IMAGE = 'ghcr.io/mondarth/sphinx:0';

/** The actions the generated workflow uses, pinned as this repository's own workflows pin them (a test holds them so). */
export const ACTIONS = {
  checkout: 'actions/checkout@v7',
  pnpm: 'pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1',
  node: 'actions/setup-node@v7',
  configurePages: 'actions/configure-pages@v6',
  uploadPages: 'actions/upload-pages-artifact@v5',
  deployPages: 'actions/deploy-pages@v5',
} as const;

/** The environment variable `create-docs publish` reads a set's upload key from. */
export const KEY_VARIABLE = 'MONDARTH_DOCS_KEY';

/**
 * The repository secret a public set's upload key is kept in: its own, named for it, as a key uploads its own set alone
 * and a repository may hold several sets, such as `MONDARTH_DOCS_KEY_EMMA_EXTENSION` for emma/extension.
 */
export function keySecretOf(manifest: Pick<Manifest, 'product' | 'set'>): string {
  return `${KEY_VARIABLE}_${manifest.product}_${manifest.set}`.toUpperCase().replaceAll('-', '_');
}

/** Who publishes an internal set to GitHub Pages. */
export const PUBLISHERS = ['workflow', 'self'] as const;
export type Publisher = (typeof PUBLISHERS)[number];

/** How a set is laid out in its repository: what its generated files are written from, beside its manifest. */
export interface SetLayout {
  manifest: Manifest;
  /** The set's folder, from the repository's root. */
  dir: string;
  /** Its scripts' middle name: `docs:<name>:build`. */
  name: string;
  /** The start of the documented package's release tags, which publish a public set. */
  tagPrefix: string;
  /** The branch whose pushes publish an internal set. */
  branch: string;
  /**
   * Who publishes an internal set to GitHub Pages: its workflow (`workflow`), or the repository itself (`self`), as one
   * whose Pages site holds more than the set, whose workflow then builds the set on pull requests alone.
   */
  publish: Publisher;
}

/** The generated workflow's file, from the repository's root. */
export function workflowPath(manifest: Manifest): string {
  return `.github/workflows/docs-${manifest.product}-${manifest.set}.yml`;
}

/** The line that heads each generated file, saying what wrote it and how to bring it up to date. */
function header(layout: SetLayout): string {
  return [
    `# Written by @mondarth/create-docs for the documentation set ${layout.manifest.product}/${layout.manifest.set}. To`,
    `# bring it up to date, run \`pnpm exec create-docs --dir ${layout.dir}\`: a change made here by hand is kept, and`,
    '# shown, unless it is given --force.',
  ].join('\n');
}

/** The command that builds the set's HTML into `<dir>/_build/html`, in the toolchain image, warnings failing it. */
export function buildCommand(dir: string): string {
  return `DOCS_UID=$(id -u) DOCS_GID=$(id -g) docker compose -f ${dir}/compose.yaml run --rm --no-deps -T docs mondarth-docs html`;
}

/** The package.json scripts of the set, by name. */
export function scriptsOf(layout: SetLayout): Record<string, string> {
  const { dir, name } = layout;
  return {
    [`docs:${name}:build`]: buildCommand(dir),
    [`docs:${name}:dev`]: `DOCS_UID=$(id -u) DOCS_GID=$(id -g) docker compose -f ${dir}/compose.yaml run --rm --service-ports docs mondarth-docs livehtml`,
    [`docs:${name}:check`]: `create-docs check --dir ${dir}`,
  };
}

/** The set's conf.py: the theme's configuration, from the manifest. The set's own, to add to. */
export function confPy(manifest: Manifest): string {
  return `"""Sphinx configuration for ${manifest.title}: its manifest, mondarth-docs.json, and the Mondarth theme's settings."""

from mondarth_sphinx_theme import configure

configure(globals())

# The set's own settings follow, and override the theme's: an extension, say, \`extensions.append('sphinx.ext.autodoc')\`.
`;
}

/** The set's first page. */
export function indexMd(manifest: Manifest): string {
  return `# ${manifest.title}

Start here. Each page is Markdown (MyST): add one beside this, and list it in the contents below.

\`\`\`{toctree}
:maxdepth: 2
\`\`\`
`;
}

/** What git leaves out of the set's folder: the build. */
export function gitignore(layout: SetLayout): string {
  return `${header(layout)}\n_build/\n`;
}

/** The set's Docker setup: the toolchain image, building as the calling user, the preview on DOCS_PORT. */
export function composeYaml(layout: SetLayout): string {
  const { product, set } = layout.manifest;
  return `${header(layout)}
#
#   pnpm docs:${layout.name}:build   build the HTML into ${layout.dir}/_build/html
#   pnpm docs:${layout.name}:dev     live preview on http://localhost:8000 (DOCS_PORT)
#
# The toolchain image is the newest of its major version: \`docker compose -f ${layout.dir}/compose.yaml pull\` fetches it.
name: docs-${product}-${set}

services:
  docs:
    image: \${DOCS_IMAGE:-${TOOLCHAIN_IMAGE}}
    # Build as the calling user, so that the output is not owned by root.
    user: '\${DOCS_UID:-1000}:\${DOCS_GID:-1000}'
    volumes:
      - .:/docs
    environment:
      # The version the documentation describes; a release build sets it.
      DOCS_VERSION: \${DOCS_VERSION:-dev}
    ports:
      - '\${DOCS_PORT:-8000}:8000'
`;
}

/** The job that builds the set on a pull request that changes it, so that a broken page fails review. */
function buildJob(layout: SetLayout): string {
  return `  build:
    name: Build ${layout.manifest.title}
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: ${ACTIONS.checkout}
      - name: Build the documentation
        run: ${buildCommand(layout.dir)}`;
}

/** The steps that check out what is published and install create-docs, from the repository's devDependencies. */
function setupSteps(): string {
  return `      - uses: ${ACTIONS.checkout}
        with:
          ref: \${{ inputs.ref || github.ref }}
      - uses: ${ACTIONS.pnpm}
      - uses: ${ACTIONS.node}
        with:
          node-version: 24
          cache: pnpm
      - name: Install create-docs
        run: pnpm install --frozen-lockfile`;
}

/** The workflow of a public set: built on pull requests, uploaded to docs.mondarth.com at a release or by hand. */
function publicWorkflow(layout: SetLayout): string {
  const { manifest, dir, tagPrefix } = layout;
  const file = workflowPath(manifest);
  return `${header(layout)}
#
# ${manifest.title}, published to docs.mondarth.com, at /${manifest.product}/${manifest.set}/<version>/:
#
#   - at each release of the package it documents (${manifest.version.from}), when the release's tag is pushed
#     (${tagPrefix}<version>), or when the release workflow calls this one (a tag pushed with the default
#     GITHUB_TOKEN starts no workflow);
#   - by hand (Actions > ${'Docs: ' + manifest.title} > Run workflow): any versions, from any branch, tag or commit, as
#     a correction to a version already released, built from its documentation maintenance branch, or the
#     documentation of a release published after it. Each upload is a revision of its version: the newest is served.
#
# Pull requests that change the set build it.
name: 'Docs: ${manifest.title}'

on:
  pull_request:
    paths:
      - '${dir}/**'
      - '${file}'
  push:
    tags:
      - '${tagPrefix}*'
  workflow_call:
    inputs:
      versions:
        description: The versions to publish as, separated by spaces (blank, the package's own)
        type: string
        default: ''
      ref:
        description: The branch, tag or commit to build (blank, the one this run is for)
        type: string
        default: ''
    secrets:
      ${keySecretOf(manifest)}:
        required: true
  workflow_dispatch:
    inputs:
      versions:
        description: The versions to publish as, separated by spaces (blank, the package's own)
        required: false
      ref:
        description: The branch, tag or commit to build (blank, the one this run is started on)
        required: false

permissions:
  contents: read

jobs:
${buildJob(layout)}

  publish:
    name: Publish ${manifest.title}
    if: github.event_name != 'pull_request'
    runs-on: ubuntu-latest
    steps:
${setupSteps()}
      # Each version is built on its own, as each page's footer names its version, then uploaded.
      - name: Build and publish each version
        run: |
          versions="\${VERSIONS:-$(pnpm exec create-docs version --dir ${dir})}"
          for version in \${versions}; do
            rm -rf ${dir}/_build
            DOCS_VERSION="\${version}" ${buildCommand(dir)}
            pnpm exec create-docs publish --dir ${dir} --version "\${version}"
          done
        env:
          VERSIONS: \${{ inputs.versions }}
          ${KEY_VARIABLE}: \${{ secrets.${keySecretOf(manifest)} }}
`;
}

/** The workflow of an internal set: built on pull requests, published to GitHub Pages from its branch. */
function internalWorkflow(layout: SetLayout): string {
  const { manifest, dir, branch } = layout;
  const file = workflowPath(manifest);
  return `${header(layout)}
#
# ${manifest.title}, published to this repository's GitHub Pages: its current documentation, not versioned.
# Published when a push to ${branch} changes it, or the package it documents (${manifest.version.from}), or by hand
# (Actions > ${'Docs: ' + manifest.title} > Run workflow). Pull requests that change the set build it.
#
# Settings > Pages > Source must be GitHub Actions, and the github-pages environment must allow ${branch}
# (\`pnpm docs:${layout.name}:check\` checks both).
name: 'Docs: ${manifest.title}'

on:
  pull_request:
    paths:
      - '${dir}/**'
      - '${file}'
  push:
    branches: [${branch}]
    paths:
      - '${dir}/**'
      - '${manifest.version.from}'
      - '${file}'
  workflow_call:
    inputs:
      ref:
        description: The branch, tag or commit to build (blank, the one this run is for)
        type: string
        default: ''
  workflow_dispatch:
    inputs:
      ref:
        description: The branch, tag or commit to build (blank, the one this run is started on)
        required: false

permissions:
  contents: read

# One deployment at a time; the newest waits for the one before it, rather than cancelling it.
concurrency:
  group: docs-${manifest.product}-${manifest.set}-pages
  cancel-in-progress: false

jobs:
${buildJob(layout)}

  publish:
    name: Publish ${manifest.title}
    if: github.event_name != 'pull_request'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pages: write
      id-token: write
      # To see the uploaded artifact listed before deploying it (below).
      actions: read
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url || steps.retry.outputs.page_url }}
    steps:
      - uses: ${ACTIONS.checkout}
        with:
          ref: \${{ inputs.ref || github.ref }}
      - name: Build the documentation
        run: |
          version="$(node -p "require('./${manifest.version.from}').version")"
          DOCS_VERSION="\${version}" ${buildCommand(dir)}
      - uses: ${ACTIONS.configurePages}
      # A re-run deploys an artifact of its own: GitHub Pages names a deployment after its commit.
      - uses: ${ACTIONS.uploadPages}
        with:
          name: github-pages-\${{ github.run_attempt }}
          path: ${dir}/_build/html
      # GitHub lists a new artifact a moment after its upload, and deploy-pages looks once, so this waits for it.
      - name: Wait for the artifact to be listed
        run: |
          for _ in $(seq 24); do
            gh api "repos/\${GITHUB_REPOSITORY}/actions/runs/\${GITHUB_RUN_ID}/artifacts?name=\${ARTIFACT}" \\
              --jq '.total_count' | grep -qv '^0$' && exit 0
            sleep 5
          done
          echo "::warning::\${ARTIFACT} was not listed within two minutes; deploying all the same"
        env:
          GH_TOKEN: \${{ github.token }}
          ARTIFACT: github-pages-\${{ github.run_attempt }}
      - name: Deploy
        id: deployment
        continue-on-error: true
        uses: ${ACTIONS.deployPages}
        with:
          artifact_name: github-pages-\${{ github.run_attempt }}
      # GitHub Pages' own deployment can fail for a moment ("Deployment failed, try again later"): once more.
      - name: Wait before deploying again
        if: steps.deployment.outcome == 'failure'
        run: sleep 30
      - name: Deploy again
        id: retry
        if: steps.deployment.outcome == 'failure'
        uses: ${ACTIONS.deployPages}
        with:
          artifact_name: github-pages-\${{ github.run_attempt }}
`;
}

/** The workflow of an internal set its repository publishes itself: built on pull requests that change it, alone. */
function selfPublishedWorkflow(layout: SetLayout): string {
  const { manifest, dir } = layout;
  const file = workflowPath(manifest);
  return `${header(layout)}
#
# ${manifest.title}, which this repository publishes to its GitHub Pages itself, with what else its site holds. Pull
# requests that change the set build it, as it is published: \`pnpm docs:${layout.name}:build\`.
name: 'Docs: ${manifest.title}'

on:
  pull_request:
    paths:
      - '${dir}/**'
      - '${file}'

permissions:
  contents: read

jobs:
${buildJob(layout)}
`;
}

/** The set's workflow, as its audience is published, and by whom. */
export function workflowYaml(layout: SetLayout): string {
  if (layout.manifest.audience === 'public') return publicWorkflow(layout);
  return layout.publish === 'self' ? selfPublishedWorkflow(layout) : internalWorkflow(layout);
}
