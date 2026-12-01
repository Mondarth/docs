import type { Logger } from '#lib/server/log.js';

declare global {
  /** The site's version, from its package.json. */
  const __SITE_VERSION__: string;

  namespace App {
    interface Locals {
      /** The request's logger, carrying its id. */
      log: Logger;
    }
  }
}

export {};
