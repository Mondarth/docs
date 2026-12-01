/**
 * The site's server, wired to its environment: the database, the storage, and the logger. Read once, as it starts.
 */
import { DATABASE_URL, LOG_LEVEL, SITE_URL, STORAGE_DIR } from '$app/env/private';

import { connect } from './db/connect.js';
import { createLogger } from './log.js';

import type { Storage } from './storage.js';

export const log = createLogger({ level: LOG_LEVEL });
export const connection = connect(DATABASE_URL);
export const storage: Storage = { root: STORAGE_DIR };
export const siteUrl: string = SITE_URL;
