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
} as const;

/** The Jinja each marker becomes: the theme's options and the page's context, escaped. */
export const JINJA: Readonly<Record<Exclude<keyof typeof MARKERS, 'content' | 'headerEnd'>, string>> = {
  skip: "{{ _('Skip to the content') }}",
  home: '{{ theme_home_url|e }}',
  siteName: '{{ theme_site_name|e }}',
  homeLabel: '{{ theme_home_label|e }}',
  linkHref: '{{ link[1]|e }}',
  linkLabel: '{{ link[0]|e }}',
  version: '{{ release|e }}',
  versionLabel: "{{ _('Version') }} {{ release|e }}",
};
