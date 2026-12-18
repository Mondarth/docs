import { defineConfig } from 'vitest/config';

/** The template's tests: the shell from a set's manifest, and mystmd building and serving a set with the template. */
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
