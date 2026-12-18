/**
 * `{redirect}`: a page that has moved, as a page of its own at its old address, which sends the reader on. The
 * renderer (@mondarth/myst-render) writes it as a page that redirects (`<meta http-equiv="refresh">`) and says where
 * to, so it works wherever a set is served, GitHub Pages too, with no server's rules.
 */
import type { DirectiveSpec } from './types.ts';

/** The node a redirect is written as, which the renderer knows. */
export const REDIRECT = 'mdrRedirect';

/**
 * Whether a redirect's target is one the renderer takes: an address on the web, or one within the set (`/guide`).
 * @param url - The target
 * @returns Whether it is
 */
export function isRedirectTarget(url: string): boolean {
  return /^https?:\/\/[^\s]+$/.test(url) || /^\/[^\s/][^\s]*$|^\/$/.test(url);
}

export const redirectDirective: DirectiveSpec = {
  name: 'redirect',
  doc: 'The page has moved: it sends the reader on to where it is now, an address on the web or within the set.',
  arg: { type: String, required: true, doc: 'Where the page is now: `https://…`, or `/page` within the set.' },
  run: ({ arg }, file) => {
    const url = (arg ?? '').trim();
    if (!isRedirectTarget(url)) {
      throw new Error(
        `${file.path}: a redirect's target is an address on the web or /page within the set, not "${url}"`,
      );
    }
    return [{ type: REDIRECT, url }];
  },
};
