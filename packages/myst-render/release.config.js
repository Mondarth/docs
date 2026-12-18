import { packageRelease } from '../../release.base.js';

/**
 * Releases the renderer, versioned and tagged from the commits that change it (`@mondarth/myst-render-v<version>`). It
 * is not published to a registry: docs.mondarth.com and the toolchain image build it from this workspace.
 */
export default packageRelease({
  output: 'render-tag',
});
