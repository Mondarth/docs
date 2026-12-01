import type { Logger } from '#lib/server/log.js';

declare global {
  namespace App {
    interface Locals {
      /** The request's logger, carrying its id. */
      log: Logger;
    }
  }
}

export {};
