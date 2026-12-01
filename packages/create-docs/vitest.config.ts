import { defineConfig } from 'vitest/config';

/** create-docs: the set it writes, the setup it checks, and the upload, against a stand-in for docs.mondarth.com. */
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
});
