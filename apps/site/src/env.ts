import { defineEnvVars } from '@sveltejs/kit/env';

import { DatabaseUrl, LogLevel, SiteUrl, StorageDir } from '#lib/server/config.js';

/** The site's environment, validated when the server starts. */
export const variables = defineEnvVars({
  DATABASE_URL: { description: 'The PostgreSQL connection string.', schema: DatabaseUrl },
  LOG_LEVEL: { description: 'debug, info, warn or error; info by default.', schema: LogLevel },
  SITE_URL: {
    description: "The site's address as readers reach it, such as https://docs.example.org.",
    schema: SiteUrl,
  },
  STORAGE_DIR: {
    description: 'The folder the documentation is stored in, which nginx serves it from too, such as /srv/docs.',
    schema: StorageDir,
  },
});
