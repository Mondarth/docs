import { packageRelease } from '../../release.base.js';

/**
 * Releases the template, versioned and tagged from the commits that change it (`@mondarth/myst-theme-v<version>`). It
 * is not published to a registry: the toolchain image holds it, built from this workspace.
 */
export default packageRelease({
  output: 'theme-template-tag',
  // The toolchain image holds the renderer and the plugins, built from here: a change to either releases it.
  alsoFrom: ['packages/myst-render', 'packages/myst-plugins'],
});
