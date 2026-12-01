import { packageRelease } from '../../release.base.js';

/**
 * Releases create-docs, versioned and tagged from the commits that change it (`@mondarth/create-docs-v<version>`), and
 * publishes it to npm, built into dist/, through trusted publishing: `pnpm create @mondarth/docs` runs it.
 */
export default packageRelease({
  prepare: ['pnpm build'],
  publishCmd: 'pnpm publish --no-git-checks',
  output: 'create-docs-tag',
});
