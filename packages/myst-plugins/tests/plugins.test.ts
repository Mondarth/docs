import { spawnSync } from 'node:child_process';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { COVERAGE } from '@mondarth/myst-render/coverage';
import { beforeAll, describe, expect, it } from 'vitest';

import type { Node } from '../src/types.ts';

/**
 * The plugins as a set meets them: tests/project, using every one, built by mystmd with the built plugin file
 * (`pnpm test` builds it first), for a set of each audience.
 */
const project = join(import.meta.dirname, 'project');
const myst = join(import.meta.dirname, '..', 'node_modules', '.bin', 'myst');

interface Built {
  readonly log: string;
  page(slug: string): Promise<Node>;
}

/**
 * Builds the project, for an audience.
 * @param audience - Who the set is for
 * @returns mystmd's log, and each page's content
 */
async function build(audience: 'internal' | 'public'): Promise<Built> {
  await rm(join(project, '_build'), { recursive: true, force: true });
  const built = spawnSync(myst, ['build', '--site'], {
    cwd: project,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1', MONDARTH_DOCS_AUDIENCE: audience },
  });
  expect(built.status, `${built.stdout}${built.stderr}`).toBe(0);
  const content = join(project, '_build', 'site', 'content');
  return {
    log: `${built.stdout}\n${built.stderr}`,
    page: async slug => (JSON.parse(await readFile(join(content, `${slug}.json`), 'utf8')) as { mdast: Node }).mdast,
  };
}

/**
 * Every node in a tree, in order.
 * @param node - The tree
 * @returns Its nodes
 */
function nodesOf(node: Node): Node[] {
  return [node, ...(node.children ?? []).flatMap(nodesOf)];
}

/**
 * The text of a node and all it holds.
 * @param node - The node
 * @returns Its text
 */
function textOf(node: Node): string {
  return node.value ?? (node.children ?? []).map(textOf).join('');
}

describe('in an internal set', () => {
  let built: Built;
  beforeAll(async () => {
    built = await build('internal');
  }, 120_000);

  it('builds with no warning or error from mystmd', () => {
    expect(built.log.split('\n').filter(line => /⚠️|⛔/u.test(line))).toEqual([]);
    expect(built.log).toContain('Mondarth');
  });

  it('sets programs and commands strong', async () => {
    const strong = nodesOf(await built.page('index'))
      .filter(node => node.type === 'strong')
      .map(textOf);
    expect(strong).toContain('pdt');
    expect(strong).toContain('pdt build --all');
  });

  it('writes a rubric as a strong paragraph, its inline MyST read, in no contents', async () => {
    const rubric = nodesOf(await built.page('index')).find(node => node.class === 'rubric');
    expect(rubric?.type).toBe('paragraph');
    expect(rubric?.children?.[0]?.type).toBe('strong');
    expect(
      nodesOf(rubric ?? { type: 'none' }).some(node => node.type === 'inlineCode' && node.value === 'docker'),
    ).toBe(true);
    expect(nodesOf(await built.page('index')).filter(node => node.type === 'heading')).toHaveLength(0);
  });

  it('shows each todo, labelled by its page and place there', async () => {
    const todos = nodesOf(await built.page('guide.setup')).filter(node => node.class === 'todo');
    expect(todos.map(todo => todo.identifier)).toEqual(['todo-guide-setup-1', 'todo-guide-setup-2']);
    expect(textOf(todos[0] ?? { type: 'none' })).toContain('Write the first thing.');
  });

  it("lists every todo in the set's todolist, each linking to it on its page", async () => {
    const list = nodesOf(await built.page('index')).find(node => node.class === 'todolist');
    const refs = nodesOf(list ?? { type: 'none' }).filter(node => node.type === 'crossReference');
    expect(refs.map(ref => [ref.url, ref.html_id, textOf(ref)])).toEqual([
      ['/guide/setup', 'todo-guide-setup-1', 'Write the first thing.'],
      ['/guide/setup', 'todo-guide-setup-2', 'Write the second.'],
    ]);
    expect(refs.every(ref => ref.resolved === true)).toBe(true);
  });

  it('writes a redirect, for the renderer', async () => {
    expect(nodesOf(await built.page('guide.moved')).find(node => node.type === 'mdrRedirect')?.url).toBe(
      '/guide/setup',
    );
  });

  it('writes only node types the renderer knows', async () => {
    const content = join(project, '_build', 'site', 'content');
    const types = new Set<string>();
    for (const file of await readdir(content)) {
      for (const node of nodesOf((JSON.parse(await readFile(join(content, file), 'utf8')) as { mdast: Node }).mdast)) {
        types.add(node.type);
      }
    }
    expect([...types].filter(type => !(type in COVERAGE))).toEqual([]);
  });
});

describe('a redirect to anywhere but the web or the set', () => {
  it('is an error mystmd reports, naming the page', async () => {
    const page = join(project, 'guide', 'moved.md');
    const kept = await readFile(page, 'utf8');
    try {
      await writeFile(page, '# Moved\n\n```{redirect} javascript:alert(1)\n```\n');
      const { log } = await build('internal');
      expect(log).toMatch(/⛔.*guide\/moved\.md.*a redirect's target/u);
    } finally {
      await writeFile(page, kept);
    }
  }, 120_000);
});

describe('in a public set', () => {
  let built: Built;
  beforeAll(async () => {
    built = await build('public');
  }, 120_000);

  it('leaves the todos and the todolist out', async () => {
    expect(nodesOf(await built.page('guide.setup')).filter(node => node.class === 'todo')).toEqual([]);
    expect(nodesOf(await built.page('index')).filter(node => node.class === 'todolist')).toEqual([]);
    expect(built.log.split('\n').filter(line => /⚠️|⛔/u.test(line))).toEqual([]);
  });
});
