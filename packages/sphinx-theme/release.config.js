import { packageRelease } from '../../release.base.js';

/**
 * Releases the theme, versioned and tagged from the commits that change it (`@mondarth/sphinx-theme-v<version>`). It
 * is not published to a registry: the release workflow builds the toolchain image, which installs it, from the
 * release's tag, and pushes it to ghcr.io/mondarth/sphinx. The version is set in pyproject.toml too, so the theme
 * Python installs says which it is.
 */
export default packageRelease({
  prepare: ['sed -i \'s/^version = ".*"/version = "${nextRelease.version}"/\' pyproject.toml'],
  output: 'theme-tag',
  assets: ['pyproject.toml'],
});
