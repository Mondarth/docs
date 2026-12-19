import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { LEGAL_LINKS, SIGN_IN, readManifest, setFolder, shellOf } from '../src/shell.ts';

describe('shellOf', () => {
  it("links the set's source, then the terms and privacy notice", () => {
    expect(shellOf({ source: 'https://github.com/Mondarth/EMMA' }, {}).footerLinks).toEqual([
      { label: 'Source', href: 'https://github.com/Mondarth/EMMA' },
      ...LEGAL_LINKS,
    ]);
    expect(shellOf(undefined, {}).footerLinks).toEqual(LEGAL_LINKS);
  });

  it('offers a public set’s reader the way to sign in, and an internal set’s none', () => {
    expect(shellOf({ audience: 'public' }, {}).signInUrl).toBe(SIGN_IN);
    expect(shellOf({ audience: 'internal' }, {}).signInUrl).toBeUndefined();
    expect(shellOf(undefined, {}).signInUrl).toBeUndefined();
  });

  it('is the version being built, `dev` but in a release build', () => {
    expect(shellOf(undefined, { DOCS_VERSION: '1.2.3' }).version).toBe('1.2.3');
    expect(shellOf(undefined, { DOCS_VERSION: '' }).version).toBe('dev');
    expect(shellOf(undefined, {}).version).toBe('dev');
  });
});

describe('readManifest', () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir !== undefined) await rm(dir, { recursive: true, force: true });
  });

  it("reads the set's manifest", async () => {
    dir = await mkdtemp(join(tmpdir(), 'manifest-'));
    await writeFile(join(dir, 'mondarth-docs.json'), JSON.stringify({ title: 'T', audience: 'public' }));
    expect(readManifest(dir)).toEqual({ title: 'T', audience: 'public' });
  });

  it('is none for a set without one', async () => {
    dir = await mkdtemp(join(tmpdir(), 'manifest-'));
    expect(readManifest(dir)).toBeUndefined();
  });

  it('refuses a manifest that is not JSON, naming it', async () => {
    dir = await mkdtemp(join(tmpdir(), 'manifest-'));
    await writeFile(join(dir, 'mondarth-docs.json'), '{ nope');
    expect(() => readManifest(dir ?? '')).toThrow(/mondarth-docs\.json: not JSON/);
  });
});

describe('setFolder', () => {
  it('is MONDARTH_DOCS_DIR, else the folder mystmd was run in', () => {
    expect(setFolder({ MONDARTH_DOCS_DIR: '/set', PWD: '/elsewhere' })).toBe('/set');
    expect(setFolder({ PWD: '/elsewhere' })).toBe('/elsewhere');
  });
});
