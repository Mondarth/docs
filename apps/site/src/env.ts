import { defineEnvVars } from '@sveltejs/kit/env';

import {
  AccountsKey,
  AccountsSiteUrl,
  AccountsUrl,
  DatabaseUrl,
  LogLevel,
  SiteUrl,
  StorageDir,
} from '#lib/server/config.js';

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
  ACCOUNTS_URL: {
    description:
      "The accounts' internal API, on the deployment's own network, such as http://mondarth-accounts:3000; none, and no one is signed in on the site.",
    schema: AccountsUrl,
  },
  ACCOUNTS_KEY: {
    description: "The site's key to the accounts' internal API, one of their INTERNAL_API_KEYS.",
    schema: AccountsKey,
  },
  ACCOUNTS_SITE_URL: {
    description: "The accounts' website, as readers reach it; https://accounts.mondarth.com by default.",
    schema: AccountsSiteUrl,
  },
});
