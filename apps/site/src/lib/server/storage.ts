/**
 * Where the documentation is kept, as nginx serves it:
 *
 *   <root>/<product>/<set>/<version>/r<n>/   each revision of a version, as uploaded: a set's built HTML, or
 *                                             mystmd's site output, kept in r<n>/site/ and rendered into
 *                                             r<n>/html-<renderer>/ (rendition.ts)
 *   <root>/<product>/<set>/<version>/current  a link to what is served: the revision, or its rendition
 *   <root>/.theme/<hash>/                     each renderer's theme, which its renditions link to (`assets`)
 *   <root>/<product>/<set>/latest             a link to the set's latest version's folder
 *   <root>/.staging/                          uploads being unpacked, out of sight
 *
 * A link is switched at once: a new one is made beside it and renamed over it, so a reader is served the old revision
 * or the new, never neither. A version is rolled back by pointing its `current` at an earlier revision.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';

import { SLUG, VERSION } from './versions.js';

/** The storage folder, and what is kept in it. */
export interface Storage {
  root: string;
}

/** The folder of a set's version, its names checked, so that no name leads elsewhere. */
export function versionDir(storage: Storage, product: string, set: string, version: string): string {
  if (!SLUG.test(product) || !SLUG.test(set) || !VERSION.test(version)) {
    throw new Error(`Not a set's version: ${product}/${set}/${version}`);
  }
  return join(storage.root, product, set, version);
}

/** A new, empty folder to unpack an upload into, out of sight, on the storage's own file system. */
export async function stagingDir(storage: Storage): Promise<string> {
  const folder = join(storage.root, '.staging', randomUUID());
  await mkdir(folder, { recursive: true });
  return folder;
}

/** Removes what an upload left in staging, or a revision that was not recorded. */
export async function discard(folder: string): Promise<void> {
  await rm(folder, { recursive: true, force: true });
}

/** Points the link at the target, relative to the link's folder, at once: made beside it, then renamed over it. */
export async function switchLink(link: string, target: string): Promise<void> {
  const beside = `${link}.${randomUUID()}`;
  await symlink(target, beside);
  try {
    await rename(beside, link);
  } catch (error) {
    await rm(beside, { force: true });
    throw error;
  }
}

/** The folder each renderer's theme is kept in, by its hash, which renditions link to. */
export function themeRoot(storage: Storage): string {
  return join(storage.root, '.theme');
}

/** The folder of a version's revision. */
export function revisionDir(
  storage: Storage,
  at: { product: string; set: string; version: string; number: number },
): string {
  return join(versionDir(storage, at.product, at.set, at.version), `r${at.number}`);
}

/**
 * Moves an unpacked upload of mystmd's site output into place as the version's revision `number`, in its `site/`
 * folder, for the site to render; returns the revision's folder.
 */
export async function keepSource(
  storage: Storage,
  staged: string,
  at: { product: string; set: string; version: string; number: number },
): Promise<string> {
  const revision = revisionDir(storage, at);
  await mkdir(revision, { recursive: true });
  await rename(staged, join(revision, 'site'));
  return revision;
}

/** Moves an unpacked upload into place as the version's revision `number`, and returns its folder. */
export async function keepRevision(
  storage: Storage,
  staged: string,
  at: { product: string; set: string; version: string; number: number },
): Promise<string> {
  const dir = versionDir(storage, at.product, at.set, at.version);
  await mkdir(dir, { recursive: true });
  const revision = join(dir, `r${at.number}`);
  await rename(staged, revision);
  return revision;
}

/**
 * Serves the version's revision `number`: as uploaded, or its rendition, `served`, a folder in the revision
 * (`html-<renderer>`).
 */
export function serveRevision(
  storage: Storage,
  at: { product: string; set: string; version: string; number: number },
  served?: string,
): Promise<void> {
  const target = served === undefined ? `r${at.number}` : `r${at.number}/${served}`;
  return switchLink(join(versionDir(storage, at.product, at.set, at.version), 'current'), target);
}

/** Makes the version the set's latest. */
export function serveLatest(storage: Storage, at: { product: string; set: string; version: string }): Promise<void> {
  const dir = versionDir(storage, at.product, at.set, at.version);
  return switchLink(join(dir, '..', 'latest'), at.version);
}
