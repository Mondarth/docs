/** A reader's page of a set's version: the stored file, as serve.ts makes it. */
import { error } from '@sveltejs/kit';

import { connection, storage } from '#lib/server/runtime.js';
import { servePage } from '#lib/server/serve.js';

import type { RequestHandler } from './$types';

/** A page's address is as its documentation links it: a folder's with its trailing slash, which serve.ts keeps. */
export const trailingSlash = 'ignore';

export const GET: RequestHandler = async ({ params, url, locals }) => {
  const response = await servePage(
    { db: connection.db, storage, log: locals.log },
    { ...params, pathname: url.pathname, search: url.search },
  );
  if (response === undefined) error(404, 'Not found');
  return response;
};
