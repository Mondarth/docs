/**
 * What the front pages list: the products, each with its sets; and a product's sets.
 */
import { asc, eq } from 'drizzle-orm';

import { products, sets } from './db/schema.js';

import type { Database } from './db/database.js';

/** A product, and its sets. */
export interface ProductListing {
  product: string;
  title: string;
  sets: { set: string; title: string }[];
}

/** Every product with a set, by name, each with its sets, by name. */
export async function listProducts(db: Database): Promise<ProductListing[]> {
  const rows = await db
    .select({ product: products.product, productTitle: products.title, set: sets.set, title: sets.title })
    .from(products)
    .innerJoin(sets, eq(sets.product, products.product))
    .orderBy(asc(products.title), asc(sets.title));
  const listed = new Map<string, ProductListing>();
  for (const row of rows) {
    const product = listed.get(row.product) ?? { product: row.product, title: row.productTitle, sets: [] };
    product.sets.push({ set: row.set, title: row.title });
    listed.set(row.product, product);
  }
  return [...listed.values()];
}

/** The product and its sets, or undefined if there is no such product with a set. */
export async function productOf(db: Database, product: string): Promise<ProductListing | undefined> {
  return (await listProducts(db)).find(listing => listing.product === product);
}
