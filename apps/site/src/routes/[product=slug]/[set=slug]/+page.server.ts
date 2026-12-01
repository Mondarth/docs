import { error } from '@sveltejs/kit';

import { connection } from '#lib/server/runtime.js';
import { setVersions } from '#lib/server/set-versions.js';

import type { PageServerLoad } from './$types';

/** A set's page: its versions, newest first. */
export const load: PageServerLoad = async ({ params }) => {
  const versions = await setVersions(connection.db, params.product, params.set);
  if (versions === undefined) error(404, 'Not found');
  return { versions };
};
