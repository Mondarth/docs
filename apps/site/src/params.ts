import { defineParams } from '@sveltejs/kit/params';

// SvelteKit loads this file with Node alone as it analyses the build, so it imports nothing of the site's own: these
// are versions.ts's SLUG and VERSION, which a test holds them to.
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** The routes' parameter matchers. */
export const params = defineParams({
  /** A product's or a set's name. */
  slug: (param: string) => (SLUG.test(param) ? param : undefined),
  /** A version of a set, or `latest`. */
  release: (param: string) => (param === 'latest' || VERSION.test(param) ? param : undefined),
});
