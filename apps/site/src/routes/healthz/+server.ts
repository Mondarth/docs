/** Whether the site can answer: its database reached. The container's health check calls it. */
import { sql } from 'drizzle-orm';

import { connection } from '#lib/server/runtime.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
  await connection.db.execute(sql`select 1`);
  return new Response('ok', { headers: { 'cache-control': 'no-store' } });
};
