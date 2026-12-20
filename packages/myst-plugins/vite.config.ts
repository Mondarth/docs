import { defineConfig } from 'vite';

/**
 * The plugins as mystmd loads one: a single ES module file, `dist/mondarth.mjs`, depending on nothing, which a set's
 * myst.yml names in `project.plugins`.
 */
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'node26',
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: () => 'mondarth.mjs' },
    rolldownOptions: { external: [/^node:/] },
  },
});
