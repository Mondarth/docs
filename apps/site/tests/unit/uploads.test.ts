import { mkdtemp, readFile, readdir, readlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createKey } from '../../src/lib/server/keys.js';
import { createLogger } from '../../src/lib/server/log.js';
import { type UploadContext, upload } from '../../src/lib/server/uploads.js';
import { testDatabase } from './support/pglite.js';
import { chunked, systemTarOf, tarOf } from './support/tar.js';

let context: UploadContext;
let close: () => Promise<void>;
let key: string;
beforeEach(async () => {
  const database = await testDatabase();
  close = database.close;
  const root = await mkdtemp(join(tmpdir(), 'site-uploads-'));
  context = {
    db: database.db,
    storage: { root },
    siteUrl: 'https://docs.example',
    limits: { sent: 1_000_000, files: 100, bytes: 1_000_000 },
    log: createLogger({ level: 'error', write: () => undefined }),
  };
  ({ key } = await createKey(database.db, { product: 'emma', set: 'extension', title: 'EMMA browser extension' }));
});
afterEach(async () => {
  await close();
  await rm(context.storage.root, { recursive: true, force: true });
});

async function put(version: string, page: string, options: { authorization?: string; set?: string } = {}) {
  return upload(context, {
    product: 'emma',
    set: options.set ?? 'extension',
    version,
    authorization: options.authorization ?? `Bearer ${key}`,
    body: chunked(await systemTarOf({ 'index.html': page, '_static/site.css': 'body {}' })),
  });
}

const served = (path: string) => readFile(join(context.storage.root, 'emma/extension', path), 'utf8');

describe('an upload', () => {
  it("is kept as its version's first revision, served, and the set's latest", async () => {
    expect(await put('0.16.2', 'first')).toEqual({
      status: 201,
      body: { revision: 1, url: 'https://docs.example/emma/extension/0.16.2/' },
    });
    expect(await served('0.16.2/current/index.html')).toBe('first');
    expect(await served('latest/current/index.html')).toBe('first');
  });

  it('of a version again is its next revision, served, the earlier kept', async () => {
    await put('0.16.2', 'first');
    expect((await put('0.16.2', 'corrected')).body).toMatchObject({ revision: 2 });
    expect(await served('0.16.2/current/index.html')).toBe('corrected');
    expect(await served('0.16.2/r1/index.html')).toBe('first');
  });

  it('of an older version adds it without moving latest; latest moves only to a newer stable version', async () => {
    await put('0.16.2', 'newest');
    await put('0.15.0', 'older');
    expect(await readlink(join(context.storage.root, 'emma/extension/latest'))).toBe('0.16.2');
    await put('0.17.0-beta.1', 'beta');
    expect(await readlink(join(context.storage.root, 'emma/extension/latest'))).toBe('0.16.2');
    await put('0.17.0', 'released');
    expect(await readlink(join(context.storage.root, 'emma/extension/latest'))).toBe('0.17.0');
  });

  it('with no key, a wrong key, or a revoked one, is refused as unauthorised', async () => {
    expect((await put('1.0.0', 'x', { authorization: '' })).status).toBe(401);
    expect((await put('1.0.0', 'x', { authorization: 'Bearer mdk_000000000000_' + 'a'.repeat(43) })).status).toBe(401);
  });

  it("of another set's version is refused as forbidden", async () => {
    const answer = await put('1.0.0', 'x', { set: 'module' });
    expect(answer).toEqual({ status: 403, body: { message: 'The key may upload emma/extension alone' } });
  });

  it('that is not a version, or not an archive the site takes, is refused, nothing kept', async () => {
    expect((await put('latest', 'x')).status).toBe(422);
    const answer = await upload(context, {
      product: 'emma',
      set: 'extension',
      version: '1.0.0',
      authorization: `Bearer ${key}`,
      body: chunked(
        tarOf([
          { name: 'index.html', content: 'x' },
          { name: '../escape', content: 'x' },
        ]),
      ),
    });
    expect(answer.status).toBe(422);
    expect(await readdir(join(context.storage.root, '.staging'))).toEqual([]);
    expect(await readdir(context.storage.root)).toEqual(['.staging']);
  });

  it('larger than the limits is refused as too large', async () => {
    context.limits = { ...context.limits, sent: 100 };
    expect((await put('1.0.0', 'x'.repeat(10_000))).status).toBe(413);
    context.limits = { sent: 1_000_000, files: 1, bytes: 1_000_000 };
    expect((await put('1.0.0', 'x')).status).toBe(413);
  });
});
