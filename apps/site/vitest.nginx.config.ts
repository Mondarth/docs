import { defineConfig } from 'vitest/config';

/**
 * The nginx tests: the site's locations (deploy/nginx) in real nginx, in front of the built app (`pnpm build` first)
 * and PostgreSQL, both in Docker, with the app answering and stopped. `pnpm test:nginx`.
 */
export default defineConfig({
  test: {
    include: ['tests/nginx/**/*.test.ts'],
    environment: 'node',
    hookTimeout: 120_000,
    testTimeout: 30_000,
    expect: { requireAssertions: true },
  },
});
