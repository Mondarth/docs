/**
 * The regions of a page that docs.mondarth.com fills in as it serves the page, each between two comments: the
 * reader's account menu, and the notes on the page's version. Each holds what a page shows without the site, as when
 * it serves the stored page while the app is down: the way to sign in, for a public set, and no notes. The same
 * comments as the Sphinx theme's, so the site fills both.
 */
export const REGIONS = {
  account: { start: '<!--mdr:account-->', end: '<!--/mdr:account-->' },
  versions: { start: '<!--mdr:versions-->', end: '<!--/mdr:versions-->' },
} as const;
