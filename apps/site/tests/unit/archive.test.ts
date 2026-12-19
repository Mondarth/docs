import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { afterEach, describe, expect, it } from 'vitest';

import { ArchiveError, safePath, unpack } from '../../src/lib/server/archive.js';
import { chunked, systemTarOf, tarOf } from './support/tar.js';

const LIMITS = { files: 100, bytes: 1_000_000 };
const folders: string[] = [];
afterEach(async () => {
  await Promise.all(folders.splice(0).map(folder => rm(folder, { recursive: true, force: true })));
});

async function into(archive: Buffer, limits = LIMITS) {
  const folder = await mkdtemp(join(tmpdir(), 'site-unpack-'));
  folders.push(folder);
  return { folder, unpacked: unpack(chunked(archive, 777), folder, limits) };
}

const LONG = `${'deep/'.repeat(30)}page.html`;

describe('unpacking an upload', () => {
  it.each(['gnu', 'pax'] as const)('takes what tar writes (%s), long names too', async format => {
    const files = { 'index.html': '<h1>Home</h1>', '_static/mondarth.css': 'body {}', [LONG]: 'deep' };
    const { folder, unpacked } = await into(await systemTarOf(files, format));
    expect(await unpacked).toEqual({ files: 3, bytes: 13 + 7 + 4, format: 'html' });
    expect(await readFile(join(folder, 'index.html'), 'utf8')).toBe('<h1>Home</h1>');
    expect(await readFile(join(folder, LONG), 'utf8')).toBe('deep');
  });

  it("takes mystmd's site output, as what it is", async () => {
    const files = { 'config.json': '{}', 'content/index.json': '{}', 'public/shot.png': 'png' };
    const { unpacked } = await into(await systemTarOf(files));
    expect(await unpacked).toEqual({ files: 3, bytes: 7, format: 'site' });
  });

  it('takes a ustar name with its prefix, and folders', async () => {
    const archive = tarOf([
      { name: 'guide', type: '5' },
      { name: 'page.html', prefix: 'guide', content: 'page' },
      { name: 'index.html', content: 'home' },
    ]);
    const { folder, unpacked } = await into(archive);
    await unpacked;
    expect(await readFile(join(folder, 'guide/page.html'), 'utf8')).toBe('page');
  });

  const INDEX = { name: 'index.html', content: 'ok' };
  it.each([
    ['a link', [INDEX, { name: 'evil', type: '2', linkname: '/etc/passwd' }], /not a file or a folder/],
    ['a hard link', [INDEX, { name: 'evil', type: '1', linkname: 'index.html' }], /not a file or a folder/],
    ['a device', [INDEX, { name: 'evil', type: '3' }], /not a file or a folder/],
    ['a path out of it', [INDEX, { name: '../escape.html', content: 'x' }], /leading out of it/],
    ['a deep path out of it', [INDEX, { name: 'a/../../escape.html', content: 'x' }], /leading out of it/],
    ['an absolute path', [INDEX, { name: '/tmp/escape.html', content: 'x' }], /absolute path/],
    ['a backslash', [INDEX, { name: '..\\escape.html', content: 'x' }], /may not/],
    ['a name twice', [INDEX, { name: './index.html', content: 'b' }], /twice/],
    [
      'a file and a folder of one name',
      [INDEX, { name: 'guide', content: 'x' }, { name: 'guide/page.html', content: 'x' }],
      /file and a folder/,
    ],
    ['no index.html', [{ name: 'page.html', content: 'x' }], /no index.html/],
    ['index.html as a folder', [{ name: 'index.html', type: '5' }], /no index.html/],
    ['a bad checksum', [{ ...INDEX, checksum: 'wrong' as const }], /not a tar archive/],
    ['a size in base 256', [{ name: 'index.html', size: '\x80\0\0\0\0\0\0\0\0\0\0\x01' }], /too large/],
  ])('refuses %s', async (_, entries, message) => {
    await expect((await into(tarOf(entries))).unpacked).rejects.toThrow(message);
  });

  it('writes nothing outside its folder, whatever it refuses', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'site-parent-'));
    folders.push(parent);
    const folder = join(parent, 'inner');
    await (await import('node:fs/promises')).mkdir(folder);
    await expect(unpack(chunked(tarOf([{ name: '../escape.html', content: 'x' }])), folder, LIMITS)).rejects.toThrow(
      ArchiveError,
    );
    expect(await readdir(parent)).toEqual(['inner']);
  });

  it('refuses more files, or bytes, than the limits, as too large', async () => {
    const many = tarOf([
      { name: 'index.html', content: 'x' },
      { name: 'a.html', content: 'x' },
      { name: 'b.html', content: 'x' },
    ]);
    const files = await into(many, { files: 2, bytes: 1000 });
    await expect(files.unpacked).rejects.toMatchObject({
      tooLarge: true,
      message: expect.stringContaining('2 files') as string,
    });
    const big = await into(tarOf([{ name: 'index.html', content: 'x'.repeat(2000) }]), { files: 10, bytes: 1000 });
    await expect(big.unpacked).rejects.toMatchObject({ tooLarge: true });
  });

  it('refuses what is not gzipped, or ends too soon', async () => {
    await expect((await into(Buffer.from('not gzip at all'))).unpacked).rejects.toThrow(/not gzipped/);
    await expect((await into(tarOf([{ name: 'index.html', content: 'x' }], { end: false }))).unpacked).rejects.toThrow(
      /ends without its end/,
    );
    await expect((await into(gzipSync(Buffer.alloc(100)))).unpacked).rejects.toThrow(/ends within a header/);
  });
});

describe('a path in an archive', () => {
  it('is relative to the folder, its dots and empty parts dropped', () => {
    expect(safePath('./a//b/./c.html')).toBe('a/b/c.html');
    expect(safePath('./')).toBe('');
  });
});
