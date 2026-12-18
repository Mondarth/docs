import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

/** The renderer's unit tests: its Svelte components rendered on the server, as the build renders them. */
export default defineConfig({
  plugins: [svelte()],
  ssr: { noExternal: ['@mondarth/ui', '@mondarth/design-tokens'] },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
