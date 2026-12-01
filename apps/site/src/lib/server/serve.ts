/**
 * A reader's page, as the site serves it: the stored file, and, for an HTML page, the reader's account menu and the
 * notes on its version put in the theme's regions. Should the database fail, the page is served as stored, as nginx serves it while the app is down.
 */
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';

import { render } from 'svelte/server';

import VersionNotes from '#lib/components/VersionNotes.svelte';

import { accountHtml, accountMenu, readerOf } from './account.js';
import { locate } from './pages.js';
import { fill } from './regions.js';
import { type SetVersions, setVersions } from './set-versions.js';

import type { Accounts } from '@mondarth/accounts-contract';
import type { Database } from './db/database.js';
import type { Logger } from './log.js';
import type { Storage } from './storage.js';

/** The notes on the version, as HTML with their styles, or nothing if the version is not one the set has. */
export function versionNotes(versions: SetVersions, shown: string): string {
  if (!versions.versions.some(entry => entry.version === shown)) return '';
  const { head, body } = render(VersionNotes, { props: { versions, shown } });
  return `${head}${body}`;
}

/** What a page is served with: the site's records and storage, and the accounts, if it has them. */
export interface ServeContext {
  db: Database;
  storage: Storage;
  log: Logger;
  accounts: Accounts | undefined;
  accountsSite: string;
}

/** What the site answers for a reader's address, or undefined if it leads to nothing. */
export async function servePage(
  context: ServeContext,
  at: { product: string; set: string; version: string; path: string; url: URL; cookie: string | null },
): Promise<Response | undefined> {
  const located = await locate(context.storage, { ...at, pathname: at.url.pathname });
  if (located.kind === 'missing') return undefined;
  if (located.kind === 'redirect') {
    return new Response(null, { status: 308, headers: { location: `${located.location}${at.url.search}` } });
  }
  if (!located.html) {
    const stream = Readable.toWeb(createReadStream(located.path)) as ReadableStream<Uint8Array>;
    return new Response(stream, {
      headers: {
        'content-type': located.type,
        'content-length': String(located.size),
        'cache-control': 'public, max-age=300',
      },
    });
  }

  let html = await readFile(located.path, 'utf8');
  try {
    const versions = await setVersions(context.db, at.product, at.set);
    if (versions !== undefined) {
      const shown = at.version === 'latest' ? versions.latest : at.version;
      if (shown !== undefined) html = fill(html, 'versions', versionNotes(versions, shown));
    }
  } catch (error) {
    context.log.warn('The version notes could not be made: the page is served as stored', { error });
  }

  // The reader's menu: the way to sign in, back here, or their own. A page with their own is theirs alone.
  const reader = await readerOf(context.accounts, at.cookie, context.log);
  html = fill(html, 'account', accountHtml(accountMenu(reader, { accountsSite: context.accountsSite, page: at.url })));
  return new Response(html, {
    headers: { 'content-type': located.type, 'cache-control': reader === null ? 'no-cache' : 'private, no-cache' },
  });
}
