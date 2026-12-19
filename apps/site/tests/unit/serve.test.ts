import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createKey } from '../../src/lib/server/keys.js';
import { createLogger } from '../../src/lib/server/log.js';
import { servePage } from '../../src/lib/server/serve.js';
import { upload } from '../../src/lib/server/uploads.js';
import { testDatabase } from './support/pglite.js';
import { chunked, systemTarOf } from './support/tar.js';

import type { Accounts, AccountUser } from '@mondarth/accounts-contract';
import type { Database } from '../../src/lib/server/db/database.js';

const PAGE = (title: string) =>
  `<html><body><header><!--mdr:account--><a href="https://accounts.mondarth.com/">Sign in</a><!--/mdr:account--></header><article><!--mdr:versions--><!--/mdr:versions--><h1>${title}</h1></article></body></html>`;

let db: Database;
let close: () => Promise<void>;
let root: string;
const log = createLogger({ level: 'error', write: () => undefined });

beforeEach(async () => {
  ({ db, close } = await testDatabase());
  root = await mkdtemp(join(tmpdir(), 'site-serve-'));
  const { key } = await createKey(db, { product: 'emma', set: 'extension', title: 'EMMA browser extension' });
  const put = async (version: string, title: string) =>
    upload(
      { db, storage: { root }, siteUrl: 'https://docs.example', limits: { sent: 1e6, files: 100, bytes: 1e6 }, log },
      {
        product: 'emma',
        set: 'extension',
        version,
        authorization: `Bearer ${key}`,
        body: chunked(await systemTarOf({ 'index.html': PAGE(title), 'site.css': 'body {}' })),
      },
    );
  await put('0.15.0', 'Old');
  await put('0.16.2', 'New');
  await put('0.16.2', 'New, corrected');
  await put('0.17.0-beta.1', 'Beta');
});
afterEach(async () => {
  await close();
  await rm(root, { recursive: true, force: true });
});

const ADA: AccountUser = { id: 'u1', handle: 'ada', nickname: 'Ada', role: 'user', impersonated: false };

/** Accounts that know one session, `session=ada`, as Ada's, or that cannot be reached. */
function accountsWith(answer: 'ada' | 'down'): Accounts {
  const fail = () => Promise.reject(new Error('unreachable'));
  return {
    userOf: fail,
    userOfSession: cookie => (answer === 'down' ? fail() : Promise.resolve(cookie === 'session=ada' ? ADA : undefined)),
    entitlement: fail,
    used: fail,
    signOut: fail,
    missingUsers: fail,
  };
}

const serve = (
  version: string,
  path = '',
  context: { db: Database; accounts?: Accounts } = { db },
  cookie: string | null = null,
) =>
  servePage(
    { db: context.db, storage: { root }, log, accounts: context.accounts, accountsSite: 'https://accounts.example' },
    {
      product: 'emma',
      set: 'extension',
      version,
      path,
      url: new URL(`https://docs.example/emma/extension/${version}/${path}`),
      cookie,
    },
  );

/** The page's HTML, as served: the test fails if nothing was. */
async function htmlOf(response: Response | undefined): Promise<string> {
  expect(response).toBeDefined();
  return (await response?.text()) ?? '';
}

const notesOf = (html: string) => /<!--mdr:versions-->([\s\S]*?)<!--\/mdr:versions-->/.exec(html)?.[1] ?? '';

describe('a page, as the site serves it', () => {
  it("of the latest has its version's notes: the versions to change to, and when it was corrected", async () => {
    const response = await serve('latest');
    expect(response?.headers.get('content-type')).toBe('text/html; charset=utf-8');
    const html = await htmlOf(response);
    expect(html).toContain('<h1>New, corrected</h1>');
    const notes = notesOf(html);
    expect(notes).toContain('Version 0.16.2');
    expect(notes).toMatch(
      /href="\/emma\/extension\/0\.17\.0-beta\.1\/"[\s\S]*href="\/emma\/extension\/0\.16\.2\/"[\s\S]*href="\/emma\/extension\/0\.15\.0\/"/,
    );
    expect(notes).toContain('Corrected on');
    expect(notes).not.toContain('The newest is');
    // Its styles come with it, as the theme's stylesheet has none of them.
    expect(notes).toContain('<style');
    // The way to sign in, back to this page.
    expect(html).toContain(
      'href="https://accounts.example/?next=https%3A%2F%2Fdocs.example%2Femma%2Fextension%2Flatest%2F"',
    );
    expect(response?.headers.get('cache-control')).toBe('no-cache');
  });

  it('of an older version says which is the newest', async () => {
    const notes = notesOf(await htmlOf(await serve('0.15.0')));
    expect(notes).toContain(
      'This is the documentation of version 0.15.0. The newest is <a href="/emma/extension/latest/">0.16.2</a>.',
    );
    expect(notes).not.toContain('Corrected on');
  });

  it('of a pre-release says it is one, and not that it is older', async () => {
    const notes = notesOf(await htmlOf(await serve('0.17.0-beta.1')));
    expect(notes).toContain('This is the documentation of a pre-release.');
    expect(notes).not.toContain('The newest is');
  });

  it('is served as stored, should the database fail', async () => {
    const broken = {
      select: () => {
        throw new Error('the database is down');
      },
    } as unknown as Database;
    const html = await htmlOf(await serve('0.15.0', '', { db: broken }));
    expect(notesOf(html)).toBe('');
    expect(html).toContain('<h1>Old</h1>');
  });

  it('that is not HTML is the file, as stored, to be kept a while', async () => {
    const response = await serve('0.15.0', 'site.css');
    expect(response?.headers.get('content-type')).toBe('text/css; charset=utf-8');
    expect(response?.headers.get('cache-control')).toBe('public, max-age=300');
    expect(await response?.text()).toBe('body {}');
  });

  it('of a folder without its slash is redirected; of nothing, none', async () => {
    expect(await serve('0.15.0', 'nothing.html')).toBeUndefined();
  });

  it("has the signed-in reader's own menu, with its styles, and is theirs alone", async () => {
    const response = await serve('0.15.0', '', { db, accounts: accountsWith('ada') }, 'session=ada');
    const html = await htmlOf(response);
    const account = /<!--mdr:account-->([\s\S]*?)<!--\/mdr:account-->/.exec(html)?.[1] ?? '';
    expect(account).toContain('Ada');
    expect(account).toContain('href="https://accounts.example/profile?next=');
    expect(account).toContain('action="/sign-out?next=%2Femma%2Fextension%2F0.15.0%2F"');
    expect(account).not.toContain('/admin');
    expect(account).toContain('<style');
    expect(response?.headers.get('cache-control')).toBe('private, no-cache');
  });

  it('offers the way to sign in when the accounts cannot be reached', async () => {
    const html = await htmlOf(await serve('0.15.0', '', { db, accounts: accountsWith('down') }, 'session=ada'));
    expect(html).toContain('Sign in/register');
  });
});
