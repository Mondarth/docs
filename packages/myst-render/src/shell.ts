/**
 * The Mondarth shell's options for a documentation set, from its manifest (`mondarth-docs.json`) and the version it
 * documents, as the Sphinx theme's `configure()` set them: the footer linking the set's source, where it names one, and
 * Mondarth's terms and privacy notice; for a public set, the way to sign in. The site template and docs.mondarth.com
 * frame a set's pages with it alike.
 */
import { ENGLISH } from './render.ts';

import type { FooterLink, ShellOptions } from './types.ts';

/** Where a public set's reader signs in: Mondarth's accounts, which every Mondarth site shares. */
export const SIGN_IN = 'https://accounts.mondarth.com/';

/** The links every set's footer ends with. */
export const LEGAL_LINKS: readonly FooterLink[] = [
  { label: 'Terms', href: 'https://accounts.mondarth.com/terms' },
  { label: 'Privacy', href: 'https://accounts.mondarth.com/privacy' },
];

/** What the shell reads of a set's manifest. */
export interface ShellManifest {
  readonly title?: string;
  readonly audience?: 'public' | 'internal';
  readonly source?: string;
}

/**
 * The shell for a set's pages.
 * @param manifest - The set's manifest, if it has one
 * @param version - The version the set documents; `dev` where none is given
 * @returns The shell's options
 */
export function mondarthShell(manifest: ShellManifest | undefined, version: string | undefined): ShellOptions {
  const source: FooterLink[] = manifest?.source === undefined ? [] : [{ label: 'Source', href: manifest.source }];
  return {
    siteName: 'Docs',
    homeUrl: 'https://docs.mondarth.com/',
    homeLabel: 'Mondarth Docs: home',
    footerLinks: [...source, ...LEGAL_LINKS],
    version: version === undefined || version === '' ? 'dev' : version,
    // A public set's pages offer the way to sign in, as stored; an internal set's, published elsewhere, none.
    ...(manifest?.audience === 'public' && { signInUrl: SIGN_IN }),
    lang: 'en',
    messages: ENGLISH,
  };
}
