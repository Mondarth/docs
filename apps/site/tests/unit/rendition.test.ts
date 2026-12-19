import { mkdir, mkdtemp, readFile, readdir, readlink, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { rerender } from '../../src/rerender.js';
import { revisions } from '../../src/lib/server/db/schema.js';
import { createKey } from '../../src/lib/server/keys.js';
import { createLogger } from '../../src/lib/server/log.js';
import { locate } from '../../src/lib/server/pages.js';
import { loadRenderer } from '../../src/lib/server/renderer.js';
import { switchLink, themeRoot } from '../../src/lib/server/storage.js';
import { type UploadContext, upload } from '../../src/lib/server/uploads.js';
import { testDatabase } from './support/pglite.js';
import { chunked, systemTarOf } from './support/tar.js';

import type { Database } from '../../src/lib/server/db/database.js';

/** mystmd's site output for a set of two pages, as `myst build --site` writes it, with the set's manifest beside it. */
function siteOutput(words = 'Hello from the set'): Record<string, string> {
  const page = (slug: string, title: string, text: string) =>
    JSON.stringify({
      slug,
      frontmatter: { title },
      mdast: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', value: text }] }] },
    });
  return {
    'config.json': JSON.stringify({
      projects: [
        { title: 'EMMA browser extension', index: 'index', pages: [{ slug: 'guide', title: 'Guide', level: 1 }] },
      ],
    }),
    'content/index.json': page('index', 'EMMA browser extension', words),
    'content/guide.json': page('guide', 'Guide', 'The guide.'),
    'myst.search.json': JSON.stringify({ version: '1', records: [] }),
    'mondarth-docs.json': JSON.stringify({ audience: 'public', source: 'https://github.com/Mondarth/EMMA' }),
  };
}

let context: UploadContext;
let db: Database;
let close: () => Promise<void>;
let key: string;
const quiet = createLogger({ level: 'error', write: () => undefined });

beforeEach(async () => {
  const database = await testDatabase();
  ({ db, close } = database);
  const root = await mkdtemp(join(tmpdir(), 'site-renditions-'));
  context = {
    db,
    storage: { root },
    siteUrl: 'https://docs.example',
    limits: { sent: 10_000_000, files: 1000, bytes: 10_000_000 },
    log: quiet,
  };
  ({ key } = await createKey(db, { product: 'emma', set: 'extension', title: 'EMMA browser extension' }));
});
afterEach(async () => {
  await close();
  await rm(context.storage.root, { recursive: true, force: true });
});

async function put(version: string, files: Record<string, string>) {
  return upload(context, {
    product: 'emma',
    set: 'extension',
    version,
    authorization: `Bearer ${key}`,
    body: chunked(await systemTarOf(files)),
  });
}

const stored = (path: string) => readFile(join(context.storage.root, 'emma/extension', path), 'utf8');

describe("an upload of mystmd's site output", () => {
  it('is rendered, in the Mondarth shell, the set’s manifest framing it, and served as its version', async () => {
    const renderer = await loadRenderer();
    expect(await put('0.16.2', siteOutput())).toEqual({
      status: 201,
      body: { revision: 1, url: 'https://docs.example/emma/extension/0.16.2/' },
    });
    expect(await readlink(join(context.storage.root, 'emma/extension/0.16.2/current'))).toBe(`r1/html-${renderer.id}`);
    const index = await stored('0.16.2/current/index.html');
    expect(index).toContain('Hello from the set');
    expect(index).toContain('Version 0.16.2');
    expect(index).toContain('href="https://github.com/Mondarth/EMMA"');
    // A public set: the way to sign in, in the region the site fills in.
    expect(index).toContain('<!--mdr:account--><a');
    expect(await stored('latest/current/guide/index.html')).toContain('The guide.');
    // Its source is kept, for the site to render again.
    expect(await stored('0.16.2/r1/site/config.json')).toContain('EMMA browser extension');
  });

  it("links its pages to the renderer's theme, kept once for all its renditions", async () => {
    const renderer = await loadRenderer();
    await put('0.16.2', siteOutput());
    await put('0.16.3', siteOutput());
    expect(await stored('0.16.2/current/assets/mondarth.css')).toContain('--mdr-');
    expect(await readdir(themeRoot(context.storage))).toEqual([renderer.themeHash]);
  });

  it('is recorded as site output, with the renderer that rendered it', async () => {
    const renderer = await loadRenderer();
    await put('0.16.2', siteOutput());
    const [row] = await db.select().from(revisions);
    expect(row).toMatchObject({ format: 'site', renderer: renderer.id });
  });

  it("keeps a set's built HTML, as before, recorded as HTML", async () => {
    await put('0.16.2', { 'index.html': 'built' });
    expect(await stored('0.16.2/current/index.html')).toBe('built');
    const [row] = await db.select().from(revisions);
    expect(row).toMatchObject({ format: 'html', renderer: null });
  });
});

describe('a rendered version, as readers find it', () => {
  const at = (path: string, pathname: string) => ({
    product: 'emma',
    set: 'extension',
    version: '0.16.2',
    path,
    pathname,
  });

  it('sends an address Sphinx gave a page to its folder', async () => {
    await put('0.16.2', siteOutput());
    expect(await locate(context.storage, at('guide.html', '/emma/extension/0.16.2/guide.html'))).toEqual({
      kind: 'redirect',
      location: '/emma/extension/0.16.2/guide/',
    });
    expect(await locate(context.storage, at('index.html', '/emma/extension/0.16.2/index.html'))).toMatchObject({
      kind: 'file',
    });
    expect(await locate(context.storage, at('nowhere.html', '/emma/extension/0.16.2/nowhere.html'))).toEqual({
      kind: 'missing',
    });
  });

  it('serves the theme its pages link to, from where it is kept, and nothing else outside the set', async () => {
    await put('0.16.2', siteOutput());
    expect(
      await locate(context.storage, at('assets/mondarth.css', '/emma/extension/0.16.2/assets/mondarth.css')),
    ).toMatchObject({ kind: 'file', type: 'text/css; charset=utf-8' });
    expect(await locate(context.storage, at('../../../.theme', '/x'))).toEqual({ kind: 'missing' });
  });
});

describe('the re-render job', () => {
  /** Makes the served rendition of 0.16.2 one an earlier renderer made. */
  async function staled(): Promise<void> {
    const renderer = await loadRenderer();
    const version = join(context.storage.root, 'emma/extension/0.16.2');
    await rename(join(version, `r1/html-${renderer.id}`), join(version, 'r1/html-earlier'));
    await switchLink(join(version, 'current'), 'r1/html-earlier');
    await db.update(revisions).set({ renderer: 'earlier' });
  }

  it('renders again what an earlier renderer made, serves it, records it, and removes the old', async () => {
    const renderer = await loadRenderer();
    await put('0.16.2', siteOutput());
    await staled();
    expect(await rerender(db, context.storage, quiet)).toMatchObject({ rendered: 1, failed: 0 });
    expect(await readlink(join(context.storage.root, 'emma/extension/0.16.2/current'))).toBe(`r1/html-${renderer.id}`);
    expect(await readdir(join(context.storage.root, 'emma/extension/0.16.2/r1'))).toEqual(
      [`html-${renderer.id}`, 'site'].sort(),
    );
    expect((await db.select().from(revisions))[0]?.renderer).toBe(renderer.id);
  });

  it('leaves what the renderer made already as it is', async () => {
    await put('0.16.2', siteOutput());
    expect(await rerender(db, context.storage, quiet)).toMatchObject({ rendered: 0, failed: 0 });
  });

  it('keeps serving the last good rendition of a revision it cannot render', async () => {
    await put('0.16.2', siteOutput());
    await staled();
    await writeFile(join(context.storage.root, 'emma/extension/0.16.2/r1/site/config.json'), '{ broken');
    expect(await rerender(db, context.storage, quiet)).toMatchObject({ rendered: 0, failed: 1 });
    expect(await readlink(join(context.storage.root, 'emma/extension/0.16.2/current'))).toBe('r1/html-earlier');
    expect(await stored('0.16.2/current/index.html')).toContain('Hello from the set');
    expect((await db.select().from(revisions).where(eq(revisions.number, 1)))[0]?.renderer).toBe('earlier');
  });

  it('removes the themes no rendition links to', async () => {
    const renderer = await loadRenderer();
    await put('0.16.2', siteOutput());
    await mkdir(join(themeRoot(context.storage), 'unused'), { recursive: true });
    expect((await rerender(db, context.storage, quiet)).themesRemoved).toEqual(['unused']);
    expect(await readdir(themeRoot(context.storage))).toEqual([renderer.themeHash]);
  });
});
