/**
 * The reader's account, as the site shows it: who is signed in, by the session cookie every Mondarth site shares, as
 * the accounts tell it; and the account menu, @mondarth/ui's own, as every Mondarth site has it in its header, which
 * the site puts in a set's pages, and its own.
 */
import { UserMenu, type TopBarAccount, type TopBarLink } from '@mondarth/ui';
import { render } from 'svelte/server';

import { m } from '#lib/paraglide/messages.js';

import type { Accounts, AccountUser } from '@mondarth/accounts-contract';
import type { Logger } from './log.js';

/**
 * Who is signed in, if anyone, by the request's `Cookie` header. Should the accounts not answer, no one is: the site's
 * pages need no one signed in, and the failure is logged.
 */
export async function readerOf(
  accounts: Accounts | undefined,
  cookie: string | null,
  log: Logger,
): Promise<AccountUser | null> {
  if (accounts === undefined || cookie === null || cookie === '') return null;
  try {
    return (await accounts.userOfSession(cookie)) ?? null;
  } catch (error) {
    log.warn('The accounts could not say who is signed in', { error });
    return null;
  }
}

/** The account menu's entries: the reader's menu, or the way to sign in, back to the page they are on. */
export function accountMenu(
  reader: AccountUser | null,
  { accountsSite, page }: { accountsSite: string; page: URL },
): { account: TopBarAccount | null; signIn: TopBarLink } {
  const here = encodeURIComponent(page.href);
  const signIn = { href: `${accountsSite}/?next=${here}`, label: m.sign_in_register() };
  if (reader === null) return { account: null, signIn };
  const name = reader.nickname ?? reader.handle;
  // The way back from the accounts' pages, to this one.
  const back = `?next=${here}&from=docs`;
  return {
    account: {
      name,
      label: m.profile_button_label({ name }),
      items: [
        { href: `${accountsSite}/profile${back}`, label: m.profile_link() },
        { href: `${accountsSite}/subscription${back}`, label: m.subscription_link() },
        ...(reader.role === 'admin' ? [{ href: `${accountsSite}/admin`, label: m.admin_link() }] : []),
        { action: `/sign-out?next=${encodeURIComponent(page.pathname)}`, label: m.sign_out() },
      ],
    },
    signIn,
  };
}

/**
 * The account menu as HTML, for a set's page's account region: with its styles, as the theme's stylesheet has
 * @mondarth/ui's at the theme's version, whose class names may not be this one's.
 */
export function accountHtml(menu: { account: TopBarAccount | null; signIn: TopBarLink }): string {
  const { head, body } = render(UserMenu, { props: menu });
  return `${head}${body}`;
}

/** Where a reader is sent once signed out: back to the site's page they were on, never elsewhere. */
export function afterSignOut(next: string | null): string {
  return next !== null && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/';
}
