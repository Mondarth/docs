/**
 * Renders again the renditions an earlier renderer made, then exits: `node build/rerender.js`, run as each image of
 * the site starts, as the deployment's `rerender` service does. For each version's served revision of mystmd's site
 * output whose rendition another renderer made, it renders a new rendition beside it, serves it at once (the version's
 * `current` link switched), records it, and removes the old one. A revision it cannot render keeps the rendition it had:
 * the last good, served still; it is logged, and the job exits 1, having rendered the rest. Then it removes the themes
 * no rendition links to.
 *
 * It renders on its own thread: it answers no readers.
 */
import { and, eq, isNull, ne, or } from 'drizzle-orm';

import { connect } from '#lib/server/db/connect.js';
import { revisions, sets, versions } from '#lib/server/db/schema.js';
import { DatabaseUrl, LogLevel, StorageDir } from '#lib/server/config.js';
import { createLogger } from '#lib/server/log.js';
import { loadRenderer } from '#lib/server/renderer.js';
import { removeOtherRenditions, removeUnusedThemes, renderRevision } from '#lib/server/rendition.js';
import { serveRevision } from '#lib/server/storage.js';

import type { Database } from '#lib/server/db/database.js';
import type { Logger } from '#lib/server/log.js';
import type { Storage } from '#lib/server/storage.js';

/** What a run came to. */
export interface Rerendered {
  rendered: number;
  failed: number;
  themesRemoved: string[];
}

/**
 * Renders again every served revision of site output another renderer made.
 * @param db - The site's database
 * @param storage - The storage
 * @param log - Where to say what it did
 * @returns How many it rendered, how many it could not, and the themes it removed
 */
export async function rerender(db: Database, storage: Storage, log: Logger): Promise<Rerendered> {
  const renderer = await loadRenderer();
  const stale = await db
    .select({
      revisionId: revisions.id,
      number: revisions.number,
      version: versions.version,
      product: sets.product,
      set: sets.set,
    })
    .from(revisions)
    .innerJoin(versions, and(eq(versions.id, revisions.versionId), eq(versions.currentRevision, revisions.number)))
    .innerJoin(sets, eq(sets.id, versions.setId))
    .where(and(eq(revisions.format, 'site'), or(isNull(revisions.renderer), ne(revisions.renderer, renderer.id))));
  let rendered = 0;
  let failed = 0;
  for (const row of stale) {
    const at = { product: row.product, set: row.set, version: row.version, number: row.number };
    try {
      const { served, problems } = await renderRevision(storage, renderer, at);
      await serveRevision(storage, at, served);
      await db.update(revisions).set({ renderer: renderer.id }).where(eq(revisions.id, row.revisionId));
      await removeOtherRenditions(storage, at, served);
      rendered++;
      log.info('Rendered again', { ...at, renderer: renderer.id, ...(problems.length > 0 && { problems }) });
    } catch (error) {
      failed++;
      log.error('Could not render again: the rendition it had is served still', { ...at, error });
    }
  }
  const themesRemoved = await removeUnusedThemes(storage);
  log.info('Renditions are up to date', { renderer: renderer.id, rendered, failed, themesRemoved });
  return { rendered, failed, themesRemoved };
}

// Run as the command, not when a test imports it.
if (import.meta.main) {
  const log = createLogger({ level: LogLevel.parse(process.env.LOG_LEVEL) }).child({ process: 'rerender' });
  const connection = connect(DatabaseUrl.parse(process.env.DATABASE_URL));
  try {
    const { failed } = await rerender(connection.db, { root: StorageDir.parse(process.env.STORAGE_DIR) }, log);
    if (failed > 0) process.exitCode = 1;
  } catch (error) {
    log.error('The re-render failed', { error });
    process.exitCode = 1;
  } finally {
    await connection.close();
  }
}
