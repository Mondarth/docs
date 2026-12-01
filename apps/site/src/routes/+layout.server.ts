import { accountMenu, readerOf } from '#lib/server/account.js';
import { accounts, accountsSite } from '#lib/server/runtime.js';

import type { LayoutServerLoad } from './$types';

/** The reader's menu, as every page's header has it, and the accounts' site, which the footer links. */
export const load: LayoutServerLoad = async ({ request, url, locals }) => {
  const reader = await readerOf(accounts, request.headers.get('cookie'), locals.log);
  return { menu: accountMenu(reader, { accountsSite, page: url }), accountsSite };
};
