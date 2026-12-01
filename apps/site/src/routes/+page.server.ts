import { listProducts } from '#lib/server/catalog.js';
import { connection } from '#lib/server/runtime.js';

import type { PageServerLoad } from './$types';

/** The front page: every product, with its documentation sets. */
export const load: PageServerLoad = async () => ({ products: await listProducts(connection.db) });
