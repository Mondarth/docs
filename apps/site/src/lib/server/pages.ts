/**
 * A stored page, found for a reader's address: /<product>/<set>/<version or latest>/<path>, in the version's current
 * revision. A folder's page is its index.html, reached with a trailing slash; nothing outside the set is ever found.
 */
import { realpath, stat } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';

import { SLUG, VERSION } from './versions.js';

import type { Storage } from './storage.js';

/** What a reader's address leads to. */
export type Located =
  | { kind: 'file'; path: string; type: string; html: boolean; size: number }
  | { kind: 'redirect'; location: string }
  | { kind: 'missing' };

/** The media types of what documentation is made of; anything else is served as bytes. */
const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.pdf': 'application/pdf',
};

/** A file's media type, by its extension. */
export function typeOf(path: string): string {
  return TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * Finds the stored file the address leads to.
 * @param path - What follows the version in the address, as SvelteKit gives it: decoded, its parts joined by `/`
 * @param pathname - The address's own path, to redirect a folder's to its trailing slash
 */
export async function locate(
  storage: Storage,
  at: { product: string; set: string; version: string; path: string; pathname: string },
): Promise<Located> {
  const { product, set, version, path } = at;
  if (!SLUG.test(product) || !SLUG.test(set) || (version !== 'latest' && !VERSION.test(version))) {
    return { kind: 'missing' };
  }
  const parts = path.split('/');
  if (parts.some(part => part === '..' || part === '.' || part.includes('\\') || part.includes('\0'))) {
    return { kind: 'missing' };
  }
  // A version's own page, its index.html, is reached with a trailing slash, as its pages' relative links need.
  if (path === '' && !at.pathname.endsWith('/')) return { kind: 'redirect', location: `${at.pathname}/` };
  const setDir = join(storage.root, product, set);
  const base = join(setDir, version, 'current');
  const wanted = path === '' || path.endsWith('/') ? join(base, path, 'index.html') : join(base, path);

  let real: string;
  let size: number;
  try {
    real = await realpath(wanted);
    // Nothing outside the set: the links lead within it, and an upload holds none of its own.
    if (!real.startsWith(`${await realpath(setDir)}${sep}`)) return { kind: 'missing' };
    const found = await stat(real);
    if (found.isDirectory()) {
      return path.endsWith('/') ? { kind: 'missing' } : { kind: 'redirect', location: `${at.pathname}/` };
    }
    if (!found.isFile()) return { kind: 'missing' };
    size = found.size;
  } catch {
    return { kind: 'missing' };
  }
  const type = typeOf(real);
  return { kind: 'file', path: real, type, html: type.startsWith('text/html'), size };
}
