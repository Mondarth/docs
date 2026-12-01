import { error } from '@sveltejs/kit';

import { productOf } from '#lib/server/catalog.js';
import { connection } from '#lib/server/runtime.js';

import type { PageServerLoad } from './$types';

/** A product's page: its documentation sets. */
export const load: PageServerLoad = async ({ params }) => {
  const product = await productOf(connection.db, params.product);
  if (product === undefined) error(404, 'Not found');
  return { product };
};
