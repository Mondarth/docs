/**
 * Builds the renderer: the library that renders on the server (`dist/index.js`, everything it uses bundled in, so it
 * runs wherever Node.js does), and the theme's files its pages link to (`dist/assets/`): the stylesheet (Mondarth's
 * shared theme and its tokens, the documentation's own, and the components' styles) and the script, with the diagrams'
 * renderer in chunks of its own, fetched only by a page with a diagram.
 */
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { builtinModules, createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build } from 'vite';

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, 'dist');
const assets = join(dist, 'assets');

await rm(dist, { recursive: true, force: true });

// The library, rendering on the server, its components' styles emitted apart (dist/index.css), for the stylesheet.
await build({
  root,
  configFile: false,
  logLevel: 'warn',
  plugins: [svelte({ compilerOptions: { css: 'external' }, emitCss: true })],
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: true,
    ssrEmitAssets: true,
    cssCodeSplit: false,
    outDir: dist,
    emptyOutDir: false,
    target: 'node24',
    rolldownOptions: {
      input: join(root, 'src', 'index.ts'),
      external: [...builtinModules, ...builtinModules.map(name => `node:${name}`)],
      output: { entryFileNames: 'index.js', assetFileNames: 'index[extname]', codeSplitting: false },
    },
  },
});

// The theme's script, and the diagrams' renderer in chunks beside it, which it fetches relative to itself: the pages
// may be served from any address.
await build({
  root,
  base: './',
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: assets,
    emptyOutDir: false,
    target: 'es2022',
    rolldownOptions: {
      input: join(root, 'src', 'client', 'main.ts'),
      output: { entryFileNames: 'mondarth.js', chunkFileNames: 'chunks/[name]-[hash].js' },
    },
  },
});

// The stylesheet: the shared theme with its tokens, and the documentation's own, then the components' styles.
await build({
  root,
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: assets,
    emptyOutDir: false,
    rolldownOptions: {
      input: join(root, 'styles', 'index.css'),
      output: { assetFileNames: 'mondarth.css' },
    },
  },
});
const stylesheet = join(assets, 'mondarth.css');
const components = await readFile(join(dist, 'index.css'), 'utf8').catch(() => '');
if (components === '') throw new Error('The library build emitted no styles for its components');
await writeFile(
  stylesheet,
  `${await readFile(stylesheet, 'utf8')}\n/* The components' styles: @mondarth/ui's, and the renderer's. */\n${components}\n`,
);
await rm(join(dist, 'index.css'));

// KaTeX's stylesheet and fonts, for the pages with maths, in assets/katex. Its WOFF2 fonts alone, which every browser
// the documentation is read in takes: the stylesheet's older formats are left out of it too.
const katex = dirname(createRequire(import.meta.url).resolve('katex/package.json'));
const katexAssets = join(assets, 'katex');
await mkdir(join(katexAssets, 'fonts'), { recursive: true });
const katexCss = (await readFile(join(katex, 'dist', 'katex.min.css'), 'utf8')).replace(
  /,url\(fonts\/[\w-]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g,
  '',
);
if (/\.(?:woff|ttf)\)/.test(katexCss)) throw new Error("KaTeX's stylesheet names fonts other than WOFF2");
await writeFile(join(katexAssets, 'katex.css'), katexCss);
for (const font of await readdir(join(katex, 'dist', 'fonts'))) {
  if (font.endsWith('.woff2')) await copyFile(join(katex, 'dist', 'fonts', font), join(katexAssets, 'fonts', font));
}
process.stdout.write('Built the renderer: dist/index.js, and the theme in dist/assets.\n');
