/**
 * The site's configuration, read from the environment through `src/env.ts`, and by its commands (`src/migrate.ts`,
 * `src/keys.ts`): one schema for each variable.
 */
import { z } from 'zod';

/** A PostgreSQL connection string. */
export const DatabaseUrl = z.url({ protocol: /^postgres(?:ql)?$/ });

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

/** The lowest level logged. */
export const LogLevel = z.enum(LOG_LEVELS).default('info');
export type LogLevel = z.infer<typeof LogLevel>;

/** The site's address as readers reach it, without a trailing slash: the addresses an upload's answer gives. */
export const SiteUrl = z.url({ protocol: /^https?$/ }).transform(url => url.replace(/\/+$/, ''));

/** The folder the documentation is stored in, which nginx serves from too: an absolute path. */
export const StorageDir = z.string().startsWith('/', 'STORAGE_DIR must be an absolute path');

/** Text the environment may leave out; compose gives one left unset in `.env` as empty, which is none. */
const given = z
  .string()
  .optional()
  .transform(value => (value === '' ? undefined : value));

/** The accounts' internal API, on the deployment's own network; none, and no one is signed in on the site. */
export const AccountsUrl = given.pipe(z.url({ protocol: /^https?$/ }).optional());

/** The site's key to the accounts' internal API: one of the accounts' INTERNAL_API_KEYS. */
export const AccountsKey = given.pipe(z.string().min(32, 'ACCOUNTS_KEY must be at least 32 characters').optional());

/** The accounts' website, as readers reach it: where they sign in, and their profile is. */
export const AccountsSiteUrl = z
  .url({ protocol: /^https?$/ })
  .default('https://accounts.mondarth.com')
  .transform(url => url.replace(/\/+$/, ''));
