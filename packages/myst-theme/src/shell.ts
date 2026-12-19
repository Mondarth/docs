/**
 * What frames a set's every page, from its manifest (`mondarth-docs.json`) and the version being built
 * (`DOCS_VERSION`): the renderer's Mondarth shell, which docs.mondarth.com frames uploaded sets with too.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LEGAL_LINKS, SIGN_IN, mondarthShell } from '@mondarth/myst-render';

import type { ShellManifest, ShellOptions } from '@mondarth/myst-render';

export { LEGAL_LINKS, SIGN_IN };

/** The manifest's name, in the set's folder. */
export const MANIFEST = 'mondarth-docs.json';

/** What the shell reads of a set's manifest. */
export type Manifest = ShellManifest;

/**
 * The set's folder: where mystmd was run, which a template's commands are not run in (mystmd runs them in the
 * template's folder). `MONDARTH_DOCS_DIR` where it is set, as the toolchain sets it; else the shell's working folder,
 * which mystmd's commands inherit (`PWD`).
 * @param env - The environment
 * @returns The folder
 */
export function setFolder(env: NodeJS.ProcessEnv = process.env): string {
  return env.MONDARTH_DOCS_DIR ?? env.PWD ?? process.cwd();
}

/**
 * The set's manifest, where it has one.
 * @param folder - The set's folder
 * @returns The manifest; none, for a set without one, as one being tried out
 * @throws {Error} If the manifest is there but is not JSON
 */
export function readManifest(folder: string): Manifest | undefined {
  let text: string;
  try {
    text = readFileSync(join(folder, MANIFEST), 'utf8');
  } catch {
    return undefined;
  }
  try {
    return JSON.parse(text) as Manifest;
  } catch (error) {
    throw new Error(`${join(folder, MANIFEST)}: not JSON (${String(error)})`, { cause: error });
  }
}

/**
 * What frames the set's every page: the renderer's Mondarth shell (mondarthShell), for the version being built.
 * @param manifest - The set's manifest, if it has one
 * @param env - The environment: `DOCS_VERSION`, the version being built
 * @returns The shell's options
 */
export function shellOf(manifest: Manifest | undefined, env: NodeJS.ProcessEnv = process.env): ShellOptions {
  return mondarthShell(manifest, env.DOCS_VERSION);
}
