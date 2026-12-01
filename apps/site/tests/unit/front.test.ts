import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { listProducts, productOf } from '../../src/lib/server/catalog.js';
import { createKey } from '../../src/lib/server/keys.js';
import { createLogger } from '../../src/lib/server/log.js';
import { setVersions } from '../../src/lib/server/set-versions.js';
import { upload } from '../../src/lib/server/uploads.js';
import HomePage from '../../src/routes/+page.svelte';
import SetPage from '../../src/routes/[product=slug]/[set=slug]/+page.svelte';
import { testDatabase } from './support/pglite.js';
import { chunked, systemTarOf } from './support/tar.js';

import type { Database } from '../../src/lib/server/db/database.js';

let db: Database;
let close: () => Promise<void>;
let root: string;

beforeEach(async () => {
  ({ db, close } = await testDatabase());
  root = await mkdtemp(join(tmpdir(), 'site-front-'));
  const log = createLogger({ level: 'error', write: () => undefined });
  const { key } = await createKey(db, {
    product: 'emma',
    set: 'extension',
    title: 'EMMA browser extension',
    productTitle: 'EMMA',
  });
  await createKey(db, { product: 'emma', set: 'module', title: 'EMMA module' });
  await createKey(db, {
    product: 'catalogue',
    set: 'user',
    title: 'Catalogue guide',
    productTitle: 'Package catalogue',
  });
  for (const version of ['0.16.2', '0.17.0-beta.1', '0.16.2']) {
    await upload(
      { db, storage: { root }, siteUrl: 'https://docs.example', limits: { sent: 1e6, files: 100, bytes: 1e6 }, log },
      {
        product: 'emma',
        set: 'extension',
        version,
        authorization: `Bearer ${key}`,
        body: chunked(await systemTarOf({ 'index.html': 'x' })),
      },
    );
  }
});
afterEach(async () => {
  await close();
  await rm(root, { recursive: true, force: true });
});

describe('the front pages', () => {
  it('list the products by title, each with its sets', async () => {
    const products = await listProducts(db);
    expect(products.map(product => product.title)).toEqual(['EMMA', 'Package catalogue']);
    expect(products[0]?.sets.map(set => set.title)).toEqual(['EMMA browser extension', 'EMMA module']);
    expect(await productOf(db, 'catalogue')).toMatchObject({ title: 'Package catalogue' });
    expect(await productOf(db, 'nothing')).toBeUndefined();
  });

  it("render the front page's products, each set leading to its latest", async () => {
    const { body } = render(HomePage, { props: { data: { products: await listProducts(db) } } as never });
    expect(body).toContain('href="/emma/extension/latest/"');
    expect(body).toContain('Package catalogue');
    expect(render(HomePage, { props: { data: { products: [] } } as never }).body).toContain(
      'Nothing is published yet.',
    );
  });

  it("render a set's versions, newest first, latest and pre-releases marked, with when each was corrected", async () => {
    const versions = await setVersions(db, 'emma', 'extension');
    const { body } = render(SetPage, { props: { data: { versions } } as never });
    expect(body).toContain('The latest version: 0.16.2');
    expect(body.indexOf('0.17.0-beta.1')).toBeLessThan(body.indexOf('href="/emma/extension/0.16.2/"'));
    expect(body).toContain('pre-release');
    expect(body).toMatch(/corrected \w+ \d+, \d{4}/);
  });
});
