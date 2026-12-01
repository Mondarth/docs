/**
 * A set's versions, as its pages' notes and its own page show them: newest first, each with when it was published,
 * and, when its current revision is a correction, when it was corrected.
 */
import { and, eq } from 'drizzle-orm';

import { revisions, sets, versions } from './db/schema.js';
import { compareVersions, latestOf } from './versions.js';

import type { Database } from './db/database.js';

/** A version of a set, as published. */
export interface PublishedVersion {
  version: string;
  prerelease: boolean;
  /** The revision served: 1 for a version never corrected. */
  revision: number;
  publishedAt: Date;
  /** When the revision served was uploaded, if it is a correction. */
  correctedAt: Date | undefined;
}

/** A set, and its versions. */
export interface SetVersions {
  product: string;
  set: string;
  title: string;
  /** Newest first. */
  versions: PublishedVersion[];
  /** The newest stable version, if the set has one. */
  latest: string | undefined;
}

/** The set's versions, or undefined if there is no such set. */
export async function setVersions(db: Database, product: string, set: string): Promise<SetVersions | undefined> {
  const [found] = await db
    .select({ id: sets.id, title: sets.title })
    .from(sets)
    .where(and(eq(sets.product, product), eq(sets.set, set)));
  if (found === undefined) return undefined;
  const rows = await db
    .select({
      version: versions.version,
      prerelease: versions.prerelease,
      revision: versions.currentRevision,
      publishedAt: versions.firstPublishedAt,
      uploadedAt: revisions.uploadedAt,
    })
    .from(versions)
    .innerJoin(revisions, and(eq(revisions.versionId, versions.id), eq(revisions.number, versions.currentRevision)))
    .where(eq(versions.setId, found.id));
  const published = rows
    .map(({ uploadedAt, ...row }) => ({ ...row, correctedAt: row.revision > 1 ? uploadedAt : undefined }))
    .sort((a, b) => compareVersions(b.version, a.version));
  return {
    product,
    set,
    title: found.title,
    versions: published,
    latest: latestOf(published.map(row => row.version)),
  };
}
