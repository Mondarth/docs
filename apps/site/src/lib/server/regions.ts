/**
 * The regions of a stored page that the site fills in as it serves it, as the theme leaves them, each between two
 * comments: `<!--mdr:account-->…<!--/mdr:account-->` and `<!--mdr:versions-->…<!--/mdr:versions-->`.
 */

/** The regions the theme leaves. */
export type Region = 'account' | 'versions';

/**
 * The page with what is in the region replaced, its comments kept; the page as it is if it has no such region, as a
 * page built with an older theme.
 */
export function fill(html: string, region: Region, content: string): string {
  const start = `<!--mdr:${region}-->`;
  const end = `<!--/mdr:${region}-->`;
  const from = html.indexOf(start);
  const to = from < 0 ? -1 : html.indexOf(end, from + start.length);
  if (from < 0 || to < 0) return html;
  return `${html.slice(0, from + start.length)}${content}${html.slice(to)}`;
}
