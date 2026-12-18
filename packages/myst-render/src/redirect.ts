/**
 * A page that has moved, as Mondarth's plugins write it (`{redirect}`, @mondarth/myst-plugins): a node naming where it
 * is now, which the renderer writes as a page that sends the reader on.
 */

/** The node a redirect is written as. */
export const REDIRECT = 'mdrRedirect';

/**
 * Whether a redirect's target is one the renderer takes, as the plugin does: an address on the web, or one within the
 * set (`/guide`). Anything else, such as a `javascript:` URL, is no redirect.
 * @param url - The target
 * @returns Whether it is
 */
export function isRedirectTarget(url: string): boolean {
  return /^https?:\/\/\S+$/.test(url) || /^\/(?:[^\s/]\S*)?$/.test(url);
}
