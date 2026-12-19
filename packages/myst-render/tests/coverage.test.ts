import { spawnSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { COVERAGE, HANDLED, coveragePage } from '../src/coverage.ts';

import type { MystNode } from '../src/types.ts';

const here = import.meta.dirname;

describe('the coverage page', () => {
  it('is as src/coverage.ts writes it: run `pnpm --filter @mondarth/myst-render coverage` after changing that', async () => {
    const page = await readFile(join(here, '..', '..', '..', 'docs', 'developer', 'myst-render-coverage.md'), 'utf8');
    expect(page).toBe(coveragePage());
  });
});

describe('what the renderer handles', () => {
  it('each has a rendering of its own in Node.svelte', async () => {
    const component = await readFile(join(here, '..', 'src', 'components', 'Node.svelte'), 'utf8');
    expect([...HANDLED].filter(type => !component.includes(`'${type}'`))).toEqual([]);
  });
});

describe('what mystmd writes', () => {
  it('is all in src/coverage.ts: every node type of a page using every directive and role mystmd knows', async () => {
    const probe = join(here, 'probe');
    const myst = join(here, '..', 'node_modules', '.bin', 'myst');
    const built = spawnSync(myst, ['build', '--site'], {
      cwd: probe,
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1' },
    });
    expect(built.status, `${built.stdout}${built.stderr}`).toBe(0);
    const types = new Set<string>();
    const walk = (node: MystNode): void => {
      types.add(node.type);
      node.children?.forEach(walk);
    };
    const content = join(probe, '_build', 'site', 'content');
    for (const file of await readdir(content)) {
      walk((JSON.parse(await readFile(join(content, file), 'utf8')) as { mdast: MystNode }).mdast);
    }
    expect([...types].filter(type => !(type in COVERAGE)).sort()).toEqual([]);
    // The probe reaches most of what is listed, so a type mystmd stops writing shows here as one the probe misses.
    expect(types.size).toBeGreaterThan(60);
  }, 120_000);
});
