/**
 * The site's records: the products, their documentation sets, each set's versions and each version's revisions, as
 * uploaded, and the keys that may upload them. The documentation itself is in the storage folder (storage.ts).
 */
import { bigint, boolean, index, integer, pgTable, serial, text, timestamp, unique } from 'drizzle-orm/pg-core';

/** A product, as in /<product>/: the front page lists them. */
export const products = pgTable('products', {
  product: text().primaryKey(),
  title: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** A documentation set, as in /<product>/<set>/. */
export const sets = pgTable(
  'sets',
  {
    id: serial().primaryKey(),
    product: text()
      .notNull()
      .references(() => products.product),
    set: text().notNull(),
    title: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  table => [unique().on(table.product, table.set)],
);

/** A version of a set, as in /<product>/<set>/<version>/: published once, then corrected by later revisions. */
export const versions = pgTable(
  'versions',
  {
    id: serial().primaryKey(),
    setId: integer()
      .notNull()
      .references(() => sets.id),
    version: text().notNull(),
    /** Whether it is a pre-release (1.0.0-beta.1), which is never the set's latest. */
    prerelease: boolean().notNull(),
    /** The revision served, its `current` link's. */
    currentRevision: integer().notNull(),
    firstPublishedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  table => [unique().on(table.setId, table.version)],
);

/** An upload of a version: its first, or a correction. Each is kept, to roll back to. */
export const revisions = pgTable(
  'revisions',
  {
    id: serial().primaryKey(),
    versionId: integer()
      .notNull()
      .references(() => versions.id),
    number: integer().notNull(),
    /** The key that uploaded it. */
    keyId: integer()
      .notNull()
      .references(() => keys.id),
    files: integer().notNull(),
    bytes: bigint({ mode: 'number' }).notNull(),
    /** What was uploaded: a set's built HTML, served as it is, or mystmd's site output, which the site renders. */
    format: text().notNull().default('html'),
    /** For mystmd's site output: the renderer that made the rendition served, which a newer one renders again. */
    renderer: text(),
    uploadedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  table => [unique().on(table.versionId, table.number)],
);

/** A key that may upload a set's versions: its secret is kept as a hash alone, and found by its prefix. */
export const keys = pgTable(
  'keys',
  {
    id: serial().primaryKey(),
    setId: integer()
      .notNull()
      .references(() => sets.id),
    /** The key's public part, shown in lists, and how it is found. */
    prefix: text().notNull().unique(),
    /** The SHA-256 of its secret part. */
    hash: text().notNull(),
    /** What the key is for, as its maker said. */
    note: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp({ withTimezone: true }),
  },
  table => [index().on(table.setId)],
);
