import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach } from 'vitest';

import type { Manifest } from '../src/manifest.js';
import type { SetLayout } from '../src/templates.js';

/** A public set, as EMMA's browser extension's would be. */
export const PUBLIC: Manifest = {
  product: 'emma',
  set: 'extension',
  title: 'EMMA browser extension',
  audience: 'public',
  source: 'https://github.com/Mondarth/EMMA',
  version: { from: 'packages/extension/package.json' },
};

/** An internal set: a repository's developers' documentation. */
export const INTERNAL: Manifest = {
  product: 'emma',
  set: 'developer',
  title: 'EMMA developer guide',
  audience: 'internal',
  version: { from: 'package.json' },
};

export function layoutOf(manifest: Manifest, dir: string, more: Partial<SetLayout> = {}): SetLayout {
  return {
    manifest,
    dir,
    name: manifest.set,
    tagPrefix: '@mondarth/emma-extension-v',
    branch: 'main',
    publish: 'workflow',
    ...more,
  };
}

const made: string[] = [];
afterEach(async () => {
  await Promise.all(made.splice(0).map(folder => rm(folder, { recursive: true, force: true })));
});

/** A repository in a temporary folder, with the files given, from its root; removed after the test. */
export async function repository(files: Record<string, string> = {}): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'create-docs-test-'));
  made.push(root);
  const all = {
    'package.json': `${JSON.stringify({ name: 'emma', version: '0.16.0', private: true, scripts: { test: 'vitest' } }, null, 2)}\n`,
    'packages/extension/package.json': `${JSON.stringify({ name: '@mondarth/emma-extension', version: '0.16.2' })}\n`,
    ...files,
  };
  for (const [path, text] of Object.entries(all)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

export const read = (root: string, path: string): Promise<string> => readFile(join(root, path), 'utf8');

export async function packageJsonOf(root: string): Promise<{
  scripts: Record<string, string>;
  devDependencies?: Record<string, string>;
}> {
  return JSON.parse(await read(root, 'package.json')) as {
    scripts: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
}
