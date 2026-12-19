import { packageRelease } from '../../release.base.js';

/**
 * Releases the site, docs.mondarth.com, versioned and tagged from the commits that change it
 * (`@mondarth/docs-site-v<version>`). It is not published to a registry: its image is built from the release's tag.
 */
export default packageRelease({
  output: 'site-tag',
  // The site's image holds the renderer, built from here: a change to it releases the site.
  alsoFrom: ['packages/myst-render'],
});
