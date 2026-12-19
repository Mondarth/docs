/**
 * The renderer the site renders mystmd's site output with (@mondarth/myst-render), loaded from its built files as the
 * server runs, not bundled into it: RENDERER_DIR, where the image holds them, or the workspace's package, as tests and
 * `vite dev` find it. Its id is a hash of those files, its library and its theme, so that any change to either is a
 * renderer of its own, whose renditions the re-render job makes again (rerender.ts).
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

import type * as MystRender from '@mondarth/myst-render';

/** The renderer, loaded: its library, its theme's files, and what identifies them. */
export interface Renderer {
  /** A hash of its library and its theme: a rendition records the renderer that made it by this. */
  readonly id: string;
  /** A hash of its theme's files alone: where the storage keeps them (`.theme/<hash>/`), shared by its renditions. */
  readonly themeHash: string;
  /** Its theme's folder: the stylesheet and scripts its pages link to. */
  readonly themeDir: string;
  readonly library: typeof MystRender;
}

/**
 * The folder of the renderer's built files: RENDERER_DIR, or the workspace's package's `dist/`.
 * @param env - The environment
 * @returns The folder, holding `index.js` and `assets/`
 */
export function rendererDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.RENDERER_DIR !== undefined && env.RENDERER_DIR !== '') return env.RENDERER_DIR;
  return dirname(createRequire(import.meta.url).resolve('@mondarth/myst-render'));
}

/**
 * Every file in a folder, by its path from it, in order.
 * @param dir - The folder
 * @returns Their paths
 */
async function filesIn(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter(entry => entry.isFile())
    .map(entry => relative(dir, join(entry.parentPath, entry.name)))
    .sort();
}

/**
 * A hash of files: their paths and their contents.
 * @param dir - Their folder
 * @param paths - Their paths from it
 * @returns The hash, its first 16 hexadecimal digits
 */
async function hashOf(dir: string, paths: readonly string[]): Promise<string> {
  const hash = createHash('sha256');
  for (const path of paths) {
    hash
      .update(path)
      .update('\0')
      .update(await readFile(join(dir, path)))
      .update('\0');
  }
  return hash.digest('hex').slice(0, 16);
}

let loaded: Promise<Renderer> | undefined;

/**
 * Loads the renderer, once.
 * @param dir - The folder of its built files
 * @returns The renderer
 */
export function loadRenderer(dir: string = rendererDir()): Promise<Renderer> {
  loaded ??= (async () => {
    const themeDir = join(dir, 'assets');
    const theme = await filesIn(themeDir);
    const themeHash = await hashOf(themeDir, theme);
    const id = await hashOf(dir, ['index.js', ...theme.map(path => join('assets', path))]);
    const library = (await import(/* @vite-ignore */ pathToFileURL(join(dir, 'index.js')).href)) as typeof MystRender;
    return { id, themeHash, themeDir, library };
  })();
  return loaded;
}
