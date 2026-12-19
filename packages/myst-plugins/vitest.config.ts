import { defineConfig } from 'vitest/config';

/** The plugins' tests: each directive and role on its own, and a set built by mystmd with the built plugin file. */
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
