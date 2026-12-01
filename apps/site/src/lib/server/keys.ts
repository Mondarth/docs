/**
 * Upload keys: each may upload one set's versions. A key is `mdk_<prefix>_<secret>`: the prefix finds it, and is shown
 * in lists; the secret is kept as its SHA-256 alone, so the key is shown once, as it is made, and never again.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { and, asc, eq, isNull } from 'drizzle-orm';

import { keys, products, sets } from './db/schema.js';
import { SLUG } from './versions.js';

import type { Database } from './db/database.js';

/** A key, as the uploads' `Authorization: Bearer` gives it. */
export const KEY = /^mdk_([0-9a-f]{12})_([A-Za-z0-9_-]{43})$/;

/** What cannot be done with keys, said for the command line to print. */
export class KeyError extends Error {
  override name = 'KeyError';
}

/** The SHA-256 of a key's secret, as it is kept. */
export function hashOf(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

/** A set, by its address: `<product>/<set>`. */
export function parseSet(address: string): { product: string; set: string } {
  const [product = '', set = '', ...rest] = address.split('/');
  if (!SLUG.test(product) || !SLUG.test(set) || rest.length > 0) {
    throw new KeyError(`${address}: a set's address, <product>/<set>, such as emma/extension`);
  }
  return { product, set };
}

/** A key to make: for which set, made with it if new, and why. */
export interface NewKey {
  product: string;
  set: string;
  /** The set's title: needed when the set is new. */
  title?: string;
  /** The product's title, when the product is new; its name otherwise. */
  productTitle?: string;
  note?: string;
}

/** Makes a key for the set, making the set, and its product, if they are new. Returns the key, to show once. */
export async function createKey(db: Database, request: NewKey): Promise<{ key: string; prefix: string }> {
  const { product, set } = request;
  return db.transaction(async tx => {
    await tx
      .insert(products)
      .values({ product, title: request.productTitle ?? product })
      .onConflictDoNothing();
    let [found] = await tx
      .select({ id: sets.id })
      .from(sets)
      .where(and(eq(sets.product, product), eq(sets.set, set)));
    if (found === undefined) {
      if (request.title === undefined || request.title.trim() === '') {
        throw new KeyError(`${product}/${set} is new: give its --title`);
      }
      [found] = await tx.insert(sets).values({ product, set, title: request.title }).returning({ id: sets.id });
    }
    if (found === undefined) throw new KeyError(`${product}/${set} could not be made`);
    const prefix = randomBytes(6).toString('hex');
    const secret = randomBytes(32).toString('base64url');
    await tx.insert(keys).values({ setId: found.id, prefix, hash: hashOf(secret), note: request.note ?? null });
    return { key: `mdk_${prefix}_${secret}`, prefix };
  });
}

/** A key, as listed: never its secret. */
export interface KeyListing {
  prefix: string;
  product: string;
  set: string;
  note: string | null;
  createdAt: Date;
  revokedAt: Date | null;
}

/** The keys, of one set or of all, oldest first. */
export async function listKeys(db: Database, of?: { product: string; set: string }): Promise<KeyListing[]> {
  return db
    .select({
      prefix: keys.prefix,
      product: sets.product,
      set: sets.set,
      note: keys.note,
      createdAt: keys.createdAt,
      revokedAt: keys.revokedAt,
    })
    .from(keys)
    .innerJoin(sets, eq(keys.setId, sets.id))
    .where(of === undefined ? undefined : and(eq(sets.product, of.product), eq(sets.set, of.set)))
    .orderBy(asc(keys.createdAt), asc(keys.id));
}

/** Revokes the key with the prefix: it uploads nothing more. False if there is no such key still in use. */
export async function revokeKey(db: Database, prefix: string, now = new Date()): Promise<boolean> {
  const revoked = await db
    .update(keys)
    .set({ revokedAt: now })
    .where(and(eq(keys.prefix, prefix), isNull(keys.revokedAt)))
    .returning({ id: keys.id });
  return revoked.length > 0;
}

/** The key an upload is authorised with, and the set it may upload: undefined for none, an unknown or revoked key. */
export async function verifyKey(
  db: Database,
  authorization: string | null,
): Promise<{ keyId: number; setId: number; product: string; set: string } | undefined> {
  const match = KEY.exec(/^Bearer (\S+)$/.exec(authorization ?? '')?.[1] ?? '');
  if (match === null) return undefined;
  const [, prefix = '', secret = ''] = match;
  const [found] = await db
    .select({ keyId: keys.id, setId: sets.id, hash: keys.hash, product: sets.product, set: sets.set })
    .from(keys)
    .innerJoin(sets, eq(keys.setId, sets.id))
    .where(and(eq(keys.prefix, prefix), isNull(keys.revokedAt)));
  if (found === undefined) return undefined;
  const given = Buffer.from(hashOf(secret), 'hex');
  const kept = Buffer.from(found.hash, 'hex');
  if (given.length !== kept.length || !timingSafeEqual(given, kept)) return undefined;
  return { keyId: found.keyId, setId: found.setId, product: found.product, set: found.set };
}
