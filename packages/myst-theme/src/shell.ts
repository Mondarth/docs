/**
 * What frames a set's every page, from its manifest (`mondarth-docs.json`) and the version being built
 * (`DOCS_VERSION`), as the Sphinx theme's `configure()` set it: the set's title, its version (`dev` but in a release
 * build), its footer linking its source, where it names one, and Mondarth's terms and privacy notice, and, for a public
 * set, the way to sign in.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ENGLISH } from '@mondarth/myst-render';

import type { FooterLink, ShellOptions } from '@mondarth/myst-render';

/** The manifest's name, in the set's folder. */
export const MANIFEST = 'mondarth-docs.json';

/** Where a public set's reader signs in: Mondarth's accounts, which every Mondarth site shares. */
export const SIGN_IN = 'https://accounts.mondarth.com/';

/** The links every set's footer ends with. */
export const LEGAL_LINKS: readonly FooterLink[] = [
  { label: 'Terms', href: 'https://accounts.mondarth.com/terms' },
  { label: 'Privacy', href: 'https://accounts.mondarth.com/privacy' },
];

/** What the shell reads of a set's manifest. */
export interface Manifest {
  readonly title?: string;
  readonly audience?: 'public' | 'internal';
  readonly source?: string;
}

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
 * What frames the set's every page.
 * @param manifest - The set's manifest, if it has one
 * @param env - The environment: `DOCS_VERSION`, the version being built
 * @returns The shell's options
 */
export function shellOf(manifest: Manifest | undefined, env: NodeJS.ProcessEnv = process.env): ShellOptions {
  const version = env.DOCS_VERSION !== undefined && env.DOCS_VERSION !== '' ? env.DOCS_VERSION : 'dev';
  const source: FooterLink[] = manifest?.source === undefined ? [] : [{ label: 'Source', href: manifest.source }];
  return {
    siteName: 'Docs',
    homeUrl: 'https://docs.mondarth.com/',
    homeLabel: 'Mondarth Docs: home',
    footerLinks: [...source, ...LEGAL_LINKS],
    version,
    // A public set's pages offer the way to sign in, as stored; an internal set's, published elsewhere, none.
    ...(manifest?.audience === 'public' && { signInUrl: SIGN_IN }),
    lang: 'en',
    messages: ENGLISH,
  };
}
