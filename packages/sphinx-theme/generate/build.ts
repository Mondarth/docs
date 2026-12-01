/**
 * Builds the theme's generated parts from `@mondarth/ui`: the shell's templates (`shell-start.html`, `shell-end.html`)
 * the theme's script (`static/mondarth.js`, from `src/nav.ts`), and its stylesheet (`static/mondarth.css`: the shared theme and its design tokens, the shell's components'
 * styles, and the documentation's own). Run by `pnpm build`, and in the toolchain image's build.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build, createServer } from 'vite';

import { stylesOf, toTemplates } from './shell.ts';

import type { Component } from 'svelte';
import type * as SvelteServer from 'svelte/server';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const theme = join(root, 'mondarth_sphinx_theme');
const svelteOptions = { compilerOptions: { css: 'injected' as const } };

// The shell, rendered on the server: Vite processes the packages, not Node, as the logos they import are SVG files.
const vite = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true },
  plugins: [svelte(svelteOptions)],
  ssr: { noExternal: ['@mondarth/ui', '@mondarth/design-tokens'] },
});
let components: string;
try {
  const { render } = (await vite.ssrLoadModule('svelte/server')) as typeof SvelteServer;
  const { default: Shell } = (await vite.ssrLoadModule('/generate/Shell.svelte')) as { default: Component };
  const { body, head } = render(Shell);
  const { start, end } = toTemplates(body);
  writeFileSync(join(theme, 'shell-start.html'), `${start}\n`);
  writeFileSync(join(theme, 'shell-end.html'), `${end}\n`);
  components = stylesOf(head);
} finally {
  await vite.close();
}

// The stylesheet: the shared theme, its tokens with it, and the documentation's own, as one file, then the components'.
const out = join(theme, 'static');
mkdirSync(out, { recursive: true });
await build({
  root,
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: out,
    emptyOutDir: false,
    rolldownOptions: {
      input: join(root, 'styles', 'index.css'),
      output: { assetFileNames: 'mondarth.css' },
    },
  },
});
// The theme's script: the contents' toggle on a narrow screen.
await build({
  root,
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: out,
    emptyOutDir: false,
    lib: { entry: join(root, 'src', 'nav.ts'), formats: ['es'], fileName: () => 'mondarth.js' },
  },
});
const css = join(out, 'mondarth.css');
writeFileSync(css, `${readFileSync(css, 'utf8')}\n/* The shell's components, from @mondarth/ui. */\n${components}\n`);
process.stdout.write('Built the theme: the shell and the stylesheet, from @mondarth/ui.\n');
