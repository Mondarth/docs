/**
 * An upload of a set's version, as create-docs makes it (PUT /api/v1/sets/<product>/<set>/versions/<version>): the
 * key checked, the archive unpacked out of sight, then kept as the version's next revision and served, the set's
 * latest moved to it if it is now the newest stable version. Answered as the contract in the design says.
 *
 * The archive is a set's built HTML, served as it is, or mystmd's site output, which is rendered (rendition.ts), off
 * the server's main thread, before the revision is served: its pages in the Mondarth shell, as the site's renderer
 * renders them now, and again when it changes (rerender.ts).
 */
import { and, desc, eq } from 'drizzle-orm';

import { ArchiveError, unpack } from './archive.js';
import { revisions, versions } from './db/schema.js';
import { verifyKey } from './keys.js';
import { renderOffThread } from './render-thread.js';
import { discard, keepRevision, keepSource, serveLatest, serveRevision, stagingDir } from './storage.js';
import { VERSION, isPrerelease, latestOf } from './versions.js';

import type { Database } from './db/database.js';
import type { Logger } from './log.js';
import type { Storage } from './storage.js';

/** How much an upload may be: gzipped, as sent, and unpacked. */
export interface UploadLimits {
  /** Bytes of the request's body. */
  sent: number;
  files: number;
  /** Bytes of its files, unpacked. */
  bytes: number;
}

/** Megabytes, in bytes. */
const MB = 1024 * 1024;

/** The limits a deployment has: more than any of Mondarth's sets needs, and less than would fill its disk. */
export const LIMITS: UploadLimits = { sent: 200 * MB, files: 50_000, bytes: 1024 * MB };

/** What an upload is taken with: the database, the storage, the site's address, its limits, and the log. */
export interface UploadContext {
  db: Database;
  storage: Storage;
  /** The site's address, for the answer's `url`. */
  siteUrl: string;
  limits: UploadLimits;
  log: Logger;
}

/** An upload, as its request gives it. */
export interface UploadRequest {
  product: string;
  set: string;
  version: string;
  authorization: string | null;
  body: AsyncIterable<Uint8Array>;
}

/** The answer: its status, and its JSON. */
export interface UploadAnswer {
  status: number;
  body: { revision: number; url: string } | { message: string };
}

/** The body, counted as it streams: a too-large archive refused once it passes the limit, not after. */
async function* limited(body: AsyncIterable<Uint8Array>, limit: number): AsyncGenerator<Uint8Array> {
  let sent = 0;
  for await (const chunk of body) {
    sent += chunk.length;
    if (sent > limit) throw new ArchiveError(`The upload is larger than ${limit} bytes`, true);
    yield chunk;
  }
}

const refused = (status: number, message: string): UploadAnswer => ({ status, body: { message } });

/** Takes an upload, and says what became of it. */
export async function upload(context: UploadContext, request: UploadRequest): Promise<UploadAnswer> {
  const { db, storage, limits, log } = context;
  const { product, set, version } = request;

  const key = await verifyKey(db, request.authorization);
  if (key === undefined) return refused(401, 'Not a key, or a key revoked');
  if (key.product !== product || key.set !== set)
    return refused(403, `The key may upload ${key.product}/${key.set} alone`);
  if (!VERSION.test(version)) return refused(422, `${version} is not a version (1.2.3, 1.2.3-beta.1)`);

  const staged = await stagingDir(storage);
  let unpacked;
  try {
    unpacked = await unpack(limited(request.body, limits.sent), staged, limits);
  } catch (error) {
    await discard(staged);
    if (error instanceof ArchiveError) return refused(error.tooLarge ? 413 : 422, error.message);
    throw error;
  }

  let kept: string | undefined;
  try {
    const number = await db.transaction(async tx => {
      await tx
        .insert(versions)
        .values({ setId: key.setId, version, prerelease: isPrerelease(version), currentRevision: 0 })
        .onConflictDoNothing();
      // The version, held until this upload is recorded, so that two uploads of it take a revision each.
      const [held] = await tx
        .select({ id: versions.id })
        .from(versions)
        .where(and(eq(versions.setId, key.setId), eq(versions.version, version)))
        .for('update');
      if (held === undefined) throw new Error(`${product}/${set} ${version} was not recorded`);
      const [last] = await tx
        .select({ number: revisions.number })
        .from(revisions)
        .where(eq(revisions.versionId, held.id))
        .orderBy(desc(revisions.number))
        .limit(1);
      const next = (last?.number ?? 0) + 1;
      const at = { product, set, version, number: next };

      // mystmd's site output is kept as the revision's source, and rendered; a set's built HTML is served as it is.
      let served: string | undefined;
      let renderer: string | undefined;
      if (unpacked.format === 'site') {
        kept = await keepSource(storage, staged, at);
        const rendition = await renderOffThread(storage, at);
        ({ served } = rendition.rendered);
        renderer = rendition.renderer;
        if (rendition.rendered.problems.length > 0) {
          log.warn('Rendered, but not all of it in full', { ...at, problems: rendition.rendered.problems });
        }
      } else {
        kept = await keepRevision(storage, staged, at);
      }
      await tx
        .insert(revisions)
        .values({ versionId: held.id, number: next, keyId: key.keyId, ...unpacked, ...(renderer && { renderer }) });
      await tx.update(versions).set({ currentRevision: next }).where(eq(versions.id, held.id));
      await serveRevision(storage, at, served);
      const all = await tx.select({ version: versions.version }).from(versions).where(eq(versions.setId, key.setId));
      const latest = latestOf(all.map(row => row.version));
      if (latest === version) await serveLatest(storage, { product, set, version });
      return next;
    });
    log.info('Uploaded', { product, set, version, revision: number, ...unpacked });
    return { status: 201, body: { revision: number, url: `${context.siteUrl}/${product}/${set}/${version}/` } };
  } catch (error) {
    // Nothing recorded: neither what was staged, nor a revision moved into place, is kept.
    await discard(staged);
    if (kept !== undefined) await discard(kept);
    throw error;
  }
}
