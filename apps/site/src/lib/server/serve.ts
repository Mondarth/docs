/**
 * A reader's page, as the site serves it: the stored file, and, for an HTML page, the notes on its version put in the
 * theme's region. Should the database fail, the page is served as stored, as nginx serves it while the app is down.
 */
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';

import { render } from 'svelte/server';

import VersionNotes from '#lib/components/VersionNotes.svelte';

import { locate } from './pages.js';
import { fill } from './regions.js';
import { type SetVersions, setVersions } from './set-versions.js';

import type { Database } from './db/database.js';
import type { Logger } from './log.js';
import type { Storage } from './storage.js';

/** The notes on the version, as HTML with their styles, or nothing if the version is not one the set has. */
export function versionNotes(versions: SetVersions, shown: string): string {
  if (!versions.versions.some(entry => entry.version === shown)) return '';
  const { head, body } = render(VersionNotes, { props: { versions, shown } });
  return `${head}${body}`;
}

/** What the site answers for a reader's address, or undefined if it leads to nothing. */
export async function servePage(
  context: { db: Database; storage: Storage; log: Logger },
  at: { product: string; set: string; version: string; path: string; pathname: string; search: string },
): Promise<Response | undefined> {
  const located = await locate(context.storage, at);
  if (located.kind === 'missing') return undefined;
  if (located.kind === 'redirect') {
    return new Response(null, { status: 308, headers: { location: `${located.location}${at.search}` } });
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
  return new Response(html, { headers: { 'content-type': located.type, 'cache-control': 'no-cache' } });
}
