import { fileURLToPath } from 'node:url';

import { defaultServerConditions, defineConfig } from 'vite';

/**
 * Builds the renditions' commands into build/: the worker thread an upload renders in (`src/render-worker.ts`,
 * render-worker.js) and the re-render job (`src/rerender.ts`, rerender.js), with everything they use bundled but the
 * renderer, which they load from its built files as they run (renderer.ts).
 */
export default defineConfig({
  resolve: { alias: { '#lib': fileURLToPath(new URL('src/lib', import.meta.url)) } },
  build: {
    ssr: true,
    outDir: 'build',
    emptyOutDir: false,
    target: 'node24',
    sourcemap: true,
    rolldownOptions: {
      input: { 'render-worker': 'src/render-worker.ts', rerender: 'src/rerender.ts' },
      output: { entryFileNames: '[name].js', chunkFileNames: 'render-chunks/[name]-[hash].js' },
    },
  },
  ssr: { noExternal: true, resolve: { conditions: [...defaultServerConditions] } },
});
