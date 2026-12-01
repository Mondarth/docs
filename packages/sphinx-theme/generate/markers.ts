/**
 * The markers the shell is rendered with where each site's own values go, and the Jinja each becomes in the theme's
 * templates. Plain words, which Svelte writes as they are, in text and in attributes alike; none within another, as each
 * is replaced in turn.
 */
export const MARKERS = {
  skip: 'MDRSKIPLABEL',
  home: 'MDRHOMEURL',
  siteName: 'MDRSITENAME',
  homeLabel: 'MDRHOMELABEL',
  headerEnd: 'MDRHEADEREND',
  content: 'MDRCONTENT',
  linkHref: 'MDRLINKHREF',
  linkLabel: 'MDRLINKLABEL',
  version: 'MDRVERSION',
  versionLabel: 'MDRSAYVERSION',
  accountStart: 'MDRACCOUNTSTART',
  accountEnd: 'MDRACCOUNTEND',
  signInHref: 'MDRSIGNINURL',
  signInLabel: 'MDRSIGNINLABEL',
} as const;

/** The Jinja each marker becomes: the theme's options and the page's context, escaped. */
export const JINJA: Readonly<
  Record<Exclude<keyof typeof MARKERS, 'content' | 'headerEnd' | 'accountStart' | 'accountEnd'>, string>
> = {
  skip: "{{ _('Skip to the content') }}",
  home: '{{ theme_home_url|e }}',
  siteName: '{{ theme_site_name|e }}',
  homeLabel: '{{ theme_home_label|e }}',
  linkHref: '{{ link[1]|e }}',
  linkLabel: '{{ link[0]|e }}',
  version: '{{ release|e }}',
  versionLabel: "{{ _('Version') }} {{ release|e }}",
  signInHref: '{{ theme_sign_in_url|e }}',
  signInLabel: "{{ _('Sign in') }}",
};

/**
 * The regions of a page that docs.mondarth.com fills in as it serves the page, each between two comments: the
 * reader's account menu, and the notes on the page's version. Each holds what a page shows without the site, as when
 * it serves the stored page while the app is down: the way to sign in, for a public set, and no notes.
 */
export const REGIONS = {
  account: { start: '<!--mdr:account-->', end: '<!--/mdr:account-->' },
  versions: { start: '<!--mdr:versions-->', end: '<!--/mdr:versions-->' },
} as const;
