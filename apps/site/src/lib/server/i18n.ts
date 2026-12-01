/**
 * The site's localisation: what it writes is in the reader's locale (project.inlang/paraglide.config.ts), its own
 * pages' `<html lang dir>` set to match. The upload API and the health check are no page, and are passed through.
 */
import type { Handle } from '@sveltejs/kit/hooks';

import { getTextDirection } from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';

/** The `handle` hook that localises the site. */
export const handleI18n: Handle = ({ event, resolve }) => {
  const { pathname } = event.url;
  if (pathname.startsWith('/api/') || pathname === '/healthz') return resolve(event);
  return paraglideMiddleware(event.request, ({ request, locale }) =>
    resolve(
      { ...event, request },
      {
        transformPageChunk: ({ html }) =>
          html.replace('%paraglide.lang%', locale).replace('%paraglide.dir%', getTextDirection(locale)),
      },
    ),
  );
};
