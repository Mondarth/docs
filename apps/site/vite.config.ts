import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    sveltekit({
      compilerOptions: {
        // Runes mode throughout, except in libraries. Can be removed in Svelte 6.
        runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true),
      },
      // Everything not in `dependencies` is bundled, so the image needs no node_modules.
      adapter: adapter(),
    }),
  ],
  // Beside the catalogue (5173) and the accounts (5174).
  server: { port: 5175, strictPort: true },
  test: {
    expect: { requireAssertions: true },
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    // A test file's first database starts PostgreSQL in-process (tests/unit/support/pglite.ts), which takes seconds.
    hookTimeout: 30_000,
    testTimeout: 20_000,
  },
});
