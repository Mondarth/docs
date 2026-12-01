import { randomUUID } from 'node:crypto';

import { sequence } from '@sveltejs/kit/hooks';

import { handleI18n } from '#lib/server/i18n.js';
import { log } from '#lib/server/runtime.js';

import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';

/** Each request gets a logger carrying its id, and is logged as it is answered. */
const handleRequest: Handle = async ({ event, resolve }) => {
  const started = performance.now();
  event.locals.log = log.child({ request: randomUUID() });
  const response = await resolve(event);
  event.locals.log.info('Answered', {
    method: event.request.method,
    path: event.url.pathname,
    status: response.status,
    ms: Math.round(performance.now() - started),
  });
  return response;
};

/** The request's logger first, then the reader's locale. */
export const handle = sequence(handleRequest, handleI18n);

/** Only what is unexpected is logged as an error: an answer the site means, such as a 404, is not. */
export const handleError: HandleServerError = ({ error, event }) => {
  event.locals.log.error('Unexpected error', { error, path: event.url.pathname });
};
