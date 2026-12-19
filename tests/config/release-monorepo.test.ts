import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { packageCommits, tagFormat } from '../../release-monorepo.js';

/**
 * release-monorepo.js keeps a package's release to the commits that change it, or the folders it builds from
 * (`alsoFrom`): here, in a repository of its own, with a commit to each of three packages.
 */

let root: string;
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

/** Commits a file, and gives the commit's hash. */
async function commit(path: string): Promise<{ hash: string }> {
  await mkdir(join(root, path, '..'), { recursive: true });
  await writeFile(join(root, path), path);
  git('add', path);
  git('-c', 'user.name=t', '-c', 'user.email=t@example.org', 'commit', '-q', '-m', `change ${path}`);
  return { hash: git('rev-parse', 'HEAD') };
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'release-monorepo-'));
  git('init', '-q');
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('the commits that release a package', () => {
  it('are those that change it, and those that change what it builds from', async () => {
    const theme = await commit('packages/myst-theme/src/a.ts');
    const render = await commit('packages/myst-render/src/b.ts');
    const other = await commit('packages/create-docs/src/c.ts');
    const commits = [theme, render, other];
    const dir = join(root, 'packages/myst-theme');
    await mkdir(dir, { recursive: true });
    expect(await packageCommits(commits, {}, dir)).toEqual([theme]);
    expect(await packageCommits(commits, { releaseAlsoFrom: ['packages/myst-render'] }, dir)).toEqual([theme, render]);
  });

  it('are not those of a package whose name starts the same', async () => {
    const lookalike = await commit('packages/myst-render-extra/x.ts');
    const dir = join(root, 'packages/myst-theme');
    await mkdir(dir, { recursive: true });
    expect(await packageCommits([lookalike], { releaseAlsoFrom: ['packages/myst-render'] }, dir)).toEqual([]);
  });
});

describe('the tags', () => {
  it("are the package's name and version", () => {
    // The tests run from the repository's root: its package.json is the package.
    expect(tagFormat).toBe('mondarth-docs-v${version}');
  });
});
