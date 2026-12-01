import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { locate, typeOf } from '../../src/lib/server/pages.js';
import { fill } from '../../src/lib/server/regions.js';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'site-pages-'));
  const revision = join(root, 'emma/extension/1.0.0/r1');
  await mkdir(join(revision, 'guide'), { recursive: true });
  await writeFile(join(revision, 'index.html'), '<h1>Home</h1>');
  await writeFile(join(revision, 'guide/index.html'), '<h1>Guide</h1>');
  await writeFile(join(revision, 'guide/page.html'), '<h1>Page</h1>');
  await writeFile(join(revision, 'site.css'), 'body {}');
  await symlink('r1', join(root, 'emma/extension/1.0.0/current'));
  await symlink('1.0.0', join(root, 'emma/extension/latest'));
  await writeFile(join(root, 'secret.txt'), 'outside');
});
afterEach(() => rm(root, { recursive: true, force: true }));

const at = (version: string, path: string, pathname = `/emma/extension/${version}/${path}`) =>
  locate({ root }, { product: 'emma', set: 'extension', version, path, pathname });

describe("a reader's address", () => {
  it("leads to the version's current revision, or the latest's, a folder's page its index.html", async () => {
    expect(await at('1.0.0', '')).toMatchObject({
      kind: 'file',
      html: true,
      path: expect.stringContaining('r1/index.html') as string,
    });
    expect(await at('latest', 'guide/page.html')).toMatchObject({ kind: 'file', html: true });
    expect(await at('1.0.0', 'guide/')).toMatchObject({
      kind: 'file',
      path: expect.stringContaining('guide/index.html') as string,
    });
    expect(await at('1.0.0', 'site.css')).toMatchObject({
      kind: 'file',
      html: false,
      type: 'text/css; charset=utf-8',
      size: 7,
    });
  });

  it('to a folder without its trailing slash is redirected to it', async () => {
    expect(await at('1.0.0', 'guide')).toEqual({ kind: 'redirect', location: '/emma/extension/1.0.0/guide/' });
    expect(await at('1.0.0', '', '/emma/extension/1.0.0')).toEqual({
      kind: 'redirect',
      location: '/emma/extension/1.0.0/',
    });
  });

  it('leads nowhere outside the set, nor to what is not there', async () => {
    for (const path of [
      '../../../secret.txt',
      'guide/../../r1/index.html',
      'nothing.html',
      'a\\b',
      'guide/./page.html',
    ]) {
      expect(await at('1.0.0', path), path).toEqual({ kind: 'missing' });
    }
    expect(await at('2.0.0', '')).toEqual({ kind: 'missing' });
    expect(
      await locate({ root }, { product: '..', set: 'extension', version: '1.0.0', path: '', pathname: '/' }),
    ).toEqual({ kind: 'missing' });
  });

  it('is served as its extension says, bytes when it says nothing known', () => {
    expect(typeOf('a.HTML')).toBe('text/html; charset=utf-8');
    expect(typeOf('objects.inv')).toBe('application/octet-stream');
  });
});

describe('a region of a page', () => {
  const page =
    '<header><!--mdr:account--><a>Sign in</a><!--/mdr:account--></header><!--mdr:versions--><!--/mdr:versions-->';

  it('is filled, its comments kept, the rest of the page as it was', () => {
    expect(fill(page, 'versions', '<p>Notes</p>')).toBe(
      '<header><!--mdr:account--><a>Sign in</a><!--/mdr:account--></header><!--mdr:versions--><p>Notes</p><!--/mdr:versions-->',
    );
    expect(fill(page, 'account', '<b>Ada</b>')).toContain('<!--mdr:account--><b>Ada</b><!--/mdr:account-->');
  });

  it('leaves a page without the region as it is', () => {
    expect(fill('<p>Old theme</p>', 'versions', 'x')).toBe('<p>Old theme</p>');
  });
});
