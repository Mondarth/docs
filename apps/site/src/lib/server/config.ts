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
