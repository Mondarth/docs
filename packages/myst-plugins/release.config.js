import { packageRelease } from '../../release.base.js';

/**
 * Releases the plugins, versioned and tagged from the commits that change them (`@mondarth/myst-plugins-v<version>`).
 * They are not published to a registry: the toolchain image builds them from this workspace, for each set's build.
 */
export default packageRelease({
  output: 'plugins-tag',
});
