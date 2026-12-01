/**
 * Signs out of every Mondarth website, from docs.mondarth.com: the accounts end the session its cookie names, through
 * their internal API, and give the headers that clear the cookie, shared by every Mondarth subdomain, which this
 * response sends; the reader is sent back to the page they were on. A form here cannot post to the accounts' own
 * sign-out, a cross-site post, which the accounts refuse.
 *
 * Should the accounts not answer, the reader is sent back still signed in, and the failure logged.
 */
import { afterSignOut } from '#lib/server/account.js';
import { accounts } from '#lib/server/runtime.js';

import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
  const headers = new Headers({ location: afterSignOut(url.searchParams.get('next')) });
  const cookie = request.headers.get('cookie');
  if (accounts !== undefined && cookie !== null && cookie !== '') {
    try {
      for (const cleared of await accounts.signOut(cookie)) headers.append('set-cookie', cleared);
    } catch (error) {
      locals.log.warn('The accounts could not sign out', { error });
    }
  }
  return new Response(null, { status: 303, headers });
};
