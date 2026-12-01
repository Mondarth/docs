import { describe, expect, it } from 'vitest';

import { accountMenu, afterSignOut } from '../../src/lib/server/account.js';

import type { AccountUser } from '@mondarth/accounts-contract';

const page = new URL('https://docs.example/emma/extension/latest/guide/');
const user = (role: 'user' | 'admin', nickname: string | null): AccountUser => ({
  id: 'u',
  handle: 'ada',
  nickname,
  role,
  impersonated: false,
});

describe("the reader's menu", () => {
  it('offers the way to sign in, back to the page', () => {
    const { account, signIn } = accountMenu(null, { accountsSite: 'https://accounts.example', page });
    expect(account).toBeNull();
    expect(signIn.href).toBe(`https://accounts.example/?next=${encodeURIComponent(page.href)}`);
  });

  it("is the reader's own: their name, profile, subscription and signing out, and the admin pages for an admin", () => {
    const { account } = accountMenu(user('admin', null), { accountsSite: 'https://accounts.example', page });
    expect(account?.name).toBe('ada');
    expect(account?.items.map(item => item.label)).toEqual(['Profile', 'Subscription', 'Admin', 'Sign out']);
    expect(account?.items[0]).toEqual({
      href: `https://accounts.example/profile?next=${encodeURIComponent(page.href)}&from=docs`,
      label: 'Profile',
    });
    expect(account?.items[3]).toEqual({
      action: '/sign-out?next=%2Femma%2Fextension%2Flatest%2Fguide%2F',
      label: 'Sign out',
    });
    expect(accountMenu(user('user', 'Ada'), { accountsSite: 'https://a', page }).account?.items).toHaveLength(3);
  });
});

describe('signing out', () => {
  it("sends the reader back to the site's page they were on, never elsewhere", () => {
    expect(afterSignOut('/emma/extension/latest/')).toBe('/emma/extension/latest/');
    for (const elsewhere of [null, 'https://evil.example/', '//evil.example/', '/\\evil.example', 'relative']) {
      expect(afterSignOut(elsewhere)).toBe('/');
    }
  });
});
