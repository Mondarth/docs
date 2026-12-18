import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { isRedirectTarget, redirectDirective } from '../src/redirect.ts';
import { audienceOf } from '../src/todo.ts';

const file = { path: '/set/page.md' };
const context = { parseMyst: () => ({ type: 'root', children: [] }) };

describe('isRedirectTarget', () => {
  it('takes an address on the web, or one within the set', () => {
    expect(isRedirectTarget('https://docs.mondarth.com/emma/module/latest/')).toBe(true);
    expect(isRedirectTarget('/guide/setup')).toBe(true);
    expect(isRedirectTarget('/')).toBe(true);
  });

  it('refuses anything else', () => {
    for (const url of ['', 'guide', '//elsewhere.org', 'javascript:alert(1)', 'https://a b', 'ftp://x.org']) {
      expect(isRedirectTarget(url), url).toBe(false);
    }
  });
});

describe('the redirect directive', () => {
  it('refuses a target the renderer would not take, naming the page', () => {
    expect(() => redirectDirective.run({ name: 'redirect', arg: 'javascript:alert(1)' }, file, context)).toThrow(
      /\/set\/page\.md: a redirect's target/,
    );
  });
});

describe('audienceOf', () => {
  let dir: string | undefined;
  afterEach(async () => {
    delete process.env.MONDARTH_DOCS_AUDIENCE;
    if (dir !== undefined) await rm(dir, { recursive: true, force: true });
  });

  it("is the set's manifest's", async () => {
    dir = await mkdtemp(join(tmpdir(), 'audience-'));
    await writeFile(join(dir, 'mondarth-docs.json'), JSON.stringify({ audience: 'public' }));
    expect(audienceOf(dir)).toBe('public');
  });

  it('is internal without a manifest, as for a set being written', async () => {
    dir = await mkdtemp(join(tmpdir(), 'audience-'));
    expect(audienceOf(dir)).toBe('internal');
  });

  it('is MONDARTH_DOCS_AUDIENCE, where it is set', async () => {
    dir = await mkdtemp(join(tmpdir(), 'audience-'));
    await writeFile(join(dir, 'mondarth-docs.json'), JSON.stringify({ audience: 'internal' }));
    process.env.MONDARTH_DOCS_AUDIENCE = 'public';
    expect(audienceOf(dir)).toBe('public');
  });
});
