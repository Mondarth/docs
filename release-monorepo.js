/**
 * semantic-release-monorepo, as each package's release extends it, with one difference: a package is released for the
 * commits that change its own folder, and also for those that change the folders it names in `alsoFrom` (the release
 * config's `releaseAlsoFrom`, set by packageRelease), which it builds from. The site and the toolchain image bundle the
 * renderer, so a change to the renderer alone releases them too, and their images are built with it.
 *
 * Its steps wrap the configured plugins' as semantic-release-monorepo's do: the commits each sees are the package's,
 * its notes and messages name the package's tag (`<name>-v<version>`), and its tags are the package's.
 *
 * It mirrors semantic-release-monorepo 8.0.2 (its index.js and only-package-commits.js), the last release when it
 * replaced it: compare against that version when looking for a fix to bring across.
 */
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { normalize, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';

import { wrapStep } from 'semantic-release-plugin-decorators';

const run = promisify(execFile);

/** The package being released: semantic-release runs in its folder (`pnpm release`). */
const { name } = JSON.parse(readFileSync('package.json', 'utf8'));

/**
 * Runs git, and gives what it wrote.
 * @param {string[]} args - Its arguments
 * @param {string} cwd - Where
 * @returns {Promise<string>} What it wrote, trimmed
 */
async function git(args, cwd) {
  const { stdout } = await run('git', args, { cwd, maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

const files = new Map();

/**
 * The files a commit changed, from the repository's root.
 * @param {string} hash - The commit
 * @param {string} cwd - A folder of the repository
 * @returns {Promise<string[]>} Their paths
 */
function filesOf(hash, cwd) {
  if (!files.has(hash)) {
    files.set(
      hash,
      git(['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', hash], cwd).then(out =>
        out === '' ? [] : out.split('\n'),
      ),
    );
  }
  return files.get(hash);
}

/**
 * Whether a path is in a folder, or is it.
 * @param {string} path - The path, from the repository's root
 * @param {string} folder - The folder, from the repository's root
 * @returns {boolean} Whether it is
 */
function within(path, folder) {
  const parts = normalize(path).split(sep);
  return folder.split(sep).every((part, at) => part === parts[at]);
}

/**
 * The commits that change the package's folder, or a folder it names in `alsoFrom`.
 * @param {{ hash: string }[]} commits - The commits since its last release
 * @param {{ releaseAlsoFrom?: string[] }} options - The release's configuration
 * @param {string} [dir] - The package's folder: where semantic-release runs, unless a test says
 * @returns {Promise<{ hash: string }[]>} Those that release it
 */
export async function packageCommits(commits, options, dir = '.') {
  const root = await git(['rev-parse', '--show-toplevel'], dir);
  const folders = [relative(root, resolve(dir)), ...(options.releaseAlsoFrom ?? []).map(folder => normalize(folder))];
  const kept = [];
  for (const commit of commits) {
    const changed = await filesOf(commit.hash, dir);
    if (changed.some(file => folders.some(folder => within(file, folder)))) kept.push(commit);
  }
  return kept;
}

/**
 * A plugin step, given the package's commits, and its release's version as the package's tag where it says one.
 * @param {boolean} tagged - Whether the step's next release's version is to be the package's tag
 * @returns {(step: Function) => Function} The step's wrapper
 */
const packageStep = tagged => step => async (pluginConfig, context) => {
  const commits = await packageCommits(context.commits ?? [], context.options ?? {});
  context.logger?.log('Found %s commits for package %s since last release', commits.length, name);
  const nextRelease =
    tagged && context.nextRelease?.version
      ? { ...context.nextRelease, version: `${name}-v${context.nextRelease.version}` }
      : context.nextRelease;
  return step(pluginConfig, { ...context, commits, ...(nextRelease && { nextRelease }) });
};

const wrapped = (stepName, tagged) => wrapStep(stepName, packageStep(tagged), { wrapperName: 'release-monorepo' });

export const analyzeCommits = wrapped('analyzeCommits', false);
export const generateNotes = wrapped('generateNotes', true);
export const success = wrapped('success', true);
export const fail = wrapped('fail', true);
export const tagFormat = `${name}-v\${version}`;
