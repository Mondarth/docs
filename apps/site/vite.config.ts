import { readFileSync } from 'node:fs';

import { paraglideVitePlugin } from '@inlang/paraglide-js';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  plugins: [
    sveltekit({
      compilerOptions: {
        // Runes mode throughout, except in libraries. Can be removed in Svelte 6.
        runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true),
      },
      // Everything not in `dependencies` is bundled, so the image needs no node_modules.
      adapter: adapter(),
      // The account menu, @mondarth/ui's, is put in a set's stored pages, whose stylesheet is the theme's, at its own
      // version of @mondarth/ui: rendered with its styles, so that they are this version's.
      dynamicCompileOptions: ({ filename }: { filename: string }) =>
        /[/\\]@mondarth[/\\]ui[/\\]dist[/\\]UserMenu\.svelte$/.test(filename)
          ? { css: 'injected' as const }
          : undefined,
    }),
    // Compiles the site's messages into src/lib/paraglide, as project.inlang/paraglide.config.ts says.
    paraglideVitePlugin({ project: './project.inlang' }),
  ],
  // The site's version, which the release sets in package.json, at the foot of its own pages.
  define: { __SITE_VERSION__: JSON.stringify(version) },
  // The shared UI and the design tokens are processed by Vite, not Node: their logos are SVG files they import.
  ssr: { noExternal: ['@mondarth/ui', '@mondarth/design-tokens'] },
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
