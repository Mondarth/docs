import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { KEY, createKey, listKeys, parseSet, revokeKey, verifyKey } from '../../src/lib/server/keys.js';
import { run } from '../../src/keys.js';
import { testDatabase } from './support/pglite.js';

import type { Database } from '../../src/lib/server/db/database.js';

let db: Database;
let close: () => Promise<void>;
beforeEach(async () => {
  ({ db, close } = await testDatabase());
});
afterEach(() => close());

const EMMA = { product: 'emma', set: 'extension', title: 'EMMA browser extension', productTitle: 'EMMA' };

describe('a key', () => {
  it('is made for a set, the set and its product with it, and shown once', async () => {
    const { key, prefix } = await createKey(db, EMMA);
    expect(key).toMatch(KEY);
    expect(key.startsWith(`mdk_${prefix}_`)).toBe(true);
    const [listed] = await listKeys(db);
    expect(listed).toMatchObject({ prefix, product: 'emma', set: 'extension', revokedAt: null });
    expect(JSON.stringify(listed)).not.toContain(key.slice(-20));
  });

  it("needs a new set's title", async () => {
    await expect(createKey(db, { product: 'emma', set: 'module' })).rejects.toThrow(/give its --title/);
    await createKey(db, EMMA);
    await expect(createKey(db, { product: 'emma', set: 'extension' })).resolves.toMatchObject({
      prefix: expect.any(String) as string,
    });
  });

  it('authorises the upload of its set alone, until it is revoked', async () => {
    const { key, prefix } = await createKey(db, EMMA);
    expect(await verifyKey(db, `Bearer ${key}`)).toMatchObject({ product: 'emma', set: 'extension' });
    expect(await verifyKey(db, `Bearer ${key.slice(0, -1)}x`)).toBeUndefined();
    expect(await verifyKey(db, key)).toBeUndefined();
    expect(await verifyKey(db, null)).toBeUndefined();
    expect(await revokeKey(db, prefix)).toBe(true);
    expect(await revokeKey(db, prefix)).toBe(false);
    expect(await verifyKey(db, `Bearer ${key}`)).toBeUndefined();
  });

  it("is listed with its set's, or every set's", async () => {
    await createKey(db, EMMA);
    await createKey(db, { product: 'catalogue', set: 'user', title: 'Catalogue' });
    expect(await listKeys(db, { product: 'emma', set: 'extension' })).toHaveLength(1);
    expect(await listKeys(db)).toHaveLength(2);
  });

  it("set's address is <product>/<set>", () => {
    expect(parseSet('emma/extension')).toEqual({ product: 'emma', set: 'extension' });
    for (const bad of ['emma', 'emma/extension/x', 'EMMA/x', '../x']) expect(() => parseSet(bad)).toThrow();
  });
});

describe('the keys command', () => {
  it('makes, lists and revokes keys', async () => {
    const lines: string[] = [];
    const out = (line: string) => lines.push(line);
    expect(await run(db, ['create', 'emma/extension', '--title', 'EMMA browser extension', '--note', 'CI'], out)).toBe(
      0,
    );
    expect(lines[0]).toContain("keep it as its repository's secret MONDARTH_DOCS_KEY_EMMA_EXTENSION.");
    expect(lines[1]).toMatch(KEY);
    const prefix = /prefix ([0-9a-f]+)/.exec(lines[0] ?? '')?.[1] ?? '';

    lines.length = 0;
    expect(await run(db, ['list'], out)).toBe(0);
    expect(lines[0]).toContain(`${prefix}  emma/extension`);
    expect(lines[0]).toContain('in use  CI');

    expect(await run(db, ['revoke', prefix], out)).toBe(0);
    expect(await run(db, ['revoke', prefix], out)).toBe(1);
    await expect(run(db, ['frobnicate'], out)).rejects.toThrow(/keys create/);
  });
});
