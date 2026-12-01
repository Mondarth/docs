import { fileURLToPath } from 'node:url';

import { defaultServerConditions, defineConfig } from 'vite';

/** Builds the keys command (`src/keys.ts`) into build/keys.js, with everything it uses bundled. */
export default defineConfig({
  resolve: { alias: { '#lib': fileURLToPath(new URL('src/lib', import.meta.url)) } },
  build: {
    ssr: 'src/keys.ts',
    outDir: 'build',
    emptyOutDir: false,
    target: 'node24',
    sourcemap: true,
    rolldownOptions: { output: { entryFileNames: 'keys.js' } },
  },
  ssr: { noExternal: true, resolve: { conditions: [...defaultServerConditions] } },
});
