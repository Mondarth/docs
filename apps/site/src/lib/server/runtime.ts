/**
 * The site's server, wired to its environment: the database, the storage, the accounts, and the logger. Read once,
 * as it starts.
 */
import {
  ACCOUNTS_KEY,
  ACCOUNTS_SITE_URL,
  ACCOUNTS_URL,
  DATABASE_URL,
  LOG_LEVEL,
  SITE_URL,
  STORAGE_DIR,
} from '$app/env/private';
import type { Accounts } from '@mondarth/accounts-contract';
import { httpAccounts } from '@mondarth/accounts-contract/client';

import { connect } from './db/connect.js';
import { createLogger } from './log.js';

import type { Storage } from './storage.js';

export const log = createLogger({ level: LOG_LEVEL });
export const connection = connect(DATABASE_URL);
export const storage: Storage = { root: STORAGE_DIR };
export const siteUrl: string = SITE_URL;

/** The accounts, over their internal API, if the site has them: who is signed in, and signing out. */
export const accounts: Accounts | undefined =
  ACCOUNTS_URL !== undefined && ACCOUNTS_KEY !== undefined
    ? httpAccounts({ url: ACCOUNTS_URL, key: ACCOUNTS_KEY })
    : undefined;

/** The accounts' website, where readers sign in. */
export const accountsSite: string = ACCOUNTS_SITE_URL;
