import { fileURLToPath } from 'node:url';

/**
 * Sets the release version in the package's package.json. This replaces @semantic-release/npm,
 * which runs `npm version`: the workspace requires pnpm through devEngines, so npm refuses to run
 * here. Packages are published with `pnpm publish` instead (see `publishCmd`).
 */
export const bumpVersionCmd = 'pnpm pkg set version=${nextRelease.version}';

/**
 * Releases beyond the preset's. A bump of what a package runs with, `build(deps)`, changes what it
 * does, as a new Sphinx changes what the toolchain image builds, so it is released as a patch.
 * Dependabot's bumps of development tools, `build(deps-dev)`, are not.
 */
export const RELEASE_RULES = [{ type: 'build', scope: 'deps', release: 'patch' }];

/**
 * The sections of the release notes: the preset's, with the build changes shown, so that a release
 * cut for a dependency bump says what it brings. A type is hidden both ways: by `hidden`, as the
 * preset 9 that semantic-release 25 renders with reads it, and by `effect`, as preset 10 does, so
 * that moving to semantic-release 26 (with Node.js 26) keeps the notes as they are.
 */
export const NOTE_TYPES = [
  { type: 'feat', section: 'Features' },
  { type: 'feature', section: 'Features' },
  { type: 'fix', section: 'Bug Fixes' },
  { type: 'perf', section: 'Performance Improvements' },
  { type: 'revert', section: 'Reverts' },
  { type: 'build', section: 'Build System' },
  { type: 'docs', section: 'Documentation', hidden: true, effect: 'hidden' },
  { type: 'style', section: 'Styles', hidden: true, effect: 'hidden' },
  { type: 'chore', section: 'Miscellaneous Chores', hidden: true, effect: 'hidden' },
  { type: 'refactor', section: 'Code Refactoring', hidden: true, effect: 'hidden' },
  { type: 'test', section: 'Tests', hidden: true, effect: 'hidden' },
  { type: 'ci', section: 'Continuous Integration', hidden: true, effect: 'hidden' },
];

/**
 * @typedef {object} PackageRelease
 * @property {string[]} [prepare] Commands that build what the release ships, after the version is set
 * @property {string} [publishCmd] Publishes the package to a registry; packages without one are only tagged
 * @property {string} output The release workflow's output that receives the release's tag
 * @property {{ path: string, label: string }[]} [githubAssets] Files attached to the GitHub release
 * @property {string[]} [assets] Files beyond its changelog and package.json that the release commits, as a version it
 *   sets elsewhere
 * @property {string[]} [alsoFrom] Folders of the repository, beyond its own, whose changes release it too: what it
 *   builds from, as the site and the toolchain image bundle the renderer
 */

/**
 * The semantic-release configuration of one workspace package. Each package's release.config.js
 * calls this, and semantic-release runs in the package's directory (`pnpm release`).
 *
 * release-monorepo.js, semantic-release-monorepo with `alsoFrom`, counts the commits that change
 * files in the package, or in the folders it names in `alsoFrom`, and tags each release
 * `<package name>-v<version>`. Releases are cut from `main` only; day-to-day work
 * lands on `dev`. Version numbers follow strict SemVer derived from Conventional Commits:
 * `fix` -> patch, `feat` -> minor, `BREAKING CHANGE:` / `!` -> major. A runtime dependency bump,
 * `build(deps)`, is a patch too (see {@link RELEASE_RULES}).
 *
 * semantic-release runs in the package's directory, and @semantic-release/git commits only files
 * under it, so everything a release changes must live in the package.
 *
 * @param {PackageRelease} release
 * @returns {import('semantic-release').GlobalConfig}
 */
export function packageRelease({ prepare = [], publishCmd, output, githubAssets = [], assets = [], alsoFrom = [] }) {
  return {
    // By its path: semantic-release resolves it from the package's directory.
    extends: fileURLToPath(new URL('release-monorepo.js', import.meta.url)),
    releaseAlsoFrom: alsoFrom,
    branches: ['main'],
    plugins: [
      ['@semantic-release/commit-analyzer', { preset: 'conventionalcommits', releaseRules: RELEASE_RULES }],
      [
        '@semantic-release/release-notes-generator',
        { preset: 'conventionalcommits', presetConfig: { types: NOTE_TYPES } },
      ],
      ['@semantic-release/changelog', { changelogFile: 'CHANGELOG.md' }],
      [
        '@semantic-release/exec',
        {
          // Sets the version first, so what is built carries it.
          prepareCmd: [bumpVersionCmd, ...prepare].join(' && '),
          ...(publishCmd === undefined ? {} : { publishCmd }),
          // Hands the release's tag to the later jobs of the release workflow. Not the version:
          // semantic-release-monorepo gives the whole tag as the version by this step.
          successCmd: `echo "${output}=\${nextRelease.gitTag}" >> "$GITHUB_OUTPUT"`,
        },
      ],
      [
        '@semantic-release/git',
        {
          assets: ['CHANGELOG.md', 'package.json', ...assets],
          message: 'chore(release): ${nextRelease.gitTag} [skip ci]\n\n${nextRelease.notes}',
        },
      ],
      ['@semantic-release/github', { assets: githubAssets }],
    ],
  };
}
