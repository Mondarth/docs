import { defineConfig } from 'vitest/config';

/** The theme's build: the shell's templates from what @mondarth/ui renders. */
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
});
