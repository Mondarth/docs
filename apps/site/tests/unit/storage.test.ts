import { mkdir, mkdtemp, readFile, readlink, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { keepRevision, serveLatest, serveRevision, stagingDir, versionDir } from '../../src/lib/server/storage.js';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })));
});

async function storage() {
  const root = await mkdtemp(join(tmpdir(), 'site-storage-'));
  roots.push(root);
  return { root };
}

async function staged(store: { root: string }, page: string): Promise<string> {
  const folder = await stagingDir(store);
  await writeFile(join(folder, 'index.html'), page);
  return folder;
}

describe('the storage', () => {
  it('keeps each revision, serves the current one through a link, and the latest version through another', async () => {
    const store = await storage();
    const at = { product: 'emma', set: 'extension', version: '0.16.2' };
    await keepRevision(store, await staged(store, 'first'), { ...at, number: 1 });
    await serveRevision(store, { ...at, number: 1 });
    await keepRevision(store, await staged(store, 'second'), { ...at, number: 2 });
    await serveRevision(store, { ...at, number: 2 });
    await serveLatest(store, at);

    const dir = join(store.root, 'emma/extension/0.16.2');
    expect(await readlink(join(dir, 'current'))).toBe('r2');
    expect(await readFile(join(dir, 'current/index.html'), 'utf8')).toBe('second');
    expect(await readFile(join(dir, 'r1/index.html'), 'utf8')).toBe('first');
    expect(await readFile(join(store.root, 'emma/extension/latest/current/index.html'), 'utf8')).toBe('second');

    // Rolled back: the current link points at the first again.
    await serveRevision(store, { ...at, number: 1 });
    expect(await readFile(join(dir, 'current/index.html'), 'utf8')).toBe('first');
  });

  it('refuses a name that would lead elsewhere', async () => {
    const store = await storage();
    expect(() => versionDir(store, '..', 'extension', '1.0.0')).toThrow();
    expect(() => versionDir(store, 'emma', 'extension', '../../etc')).toThrow();
    expect(() => versionDir(store, 'emma', 'extension', 'latest')).toThrow();
  });

  it('stages uploads out of sight, under .staging', async () => {
    const store = await storage();
    const folder = await stagingDir(store);
    expect(folder.startsWith(join(store.root, '.staging'))).toBe(true);
    await mkdir(join(folder, 'x'));
  });
});
