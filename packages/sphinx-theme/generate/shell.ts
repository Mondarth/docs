/**
 * The Mondarth shell as the theme's templates: the HTML that `Shell.svelte` renders, with markers where each site's
 * own values go, cut where the page's content goes into what comes before it and what comes after, and its markers
 * turned into Jinja.
 */
import { JINJA, MARKERS, REGIONS } from './markers.ts';

/** The shell, as the two templates that frame a page, and the styles its components bring. */
export interface ShellTemplates {
  /** Everything before the page's content: the skip link, the header with the brand, and the main landmark's start. */
  readonly start: string;
  /** Everything after it: the main landmark's end, and the footer with its links and the version. */
  readonly end: string;
}

/**
 * Turns the rendered shell into the theme's templates.
 * @param html - The shell, rendered with the markers
 * @returns The templates
 * @throws {Error} If the rendered shell lacks a marker, as when `@mondarth/ui` changes what its pieces write
 */
export function toTemplates(html: string): ShellTemplates {
  // Svelte's marks for hydration mean nothing to a static page.
  let shell = html.replace(/<!--(?:\[!?-?\d*|\]|!|)-->/g, '');

  // The footer's one link, in a loop over the site's links.
  const link = new RegExp(
    `<li\\b[^>]*>\\s*<a\\b[^>]*href="${MARKERS.linkHref}"[^>]*>${MARKERS.linkLabel}</a>\\s*</li>`,
  );
  if (!link.test(shell)) throw new Error('The rendered shell has no footer link to repeat');
  shell = shell.replace(link, item => `{%- for link in theme_footer_links %}${item}{%- endfor %}`);

  // The header's end, where the theme adds its own: the search, and the navigation's toggle.
  if (!shell.includes(MARKERS.headerEnd)) throw new Error('The rendered shell has no end to its header');
  shell = shell.replace(MARKERS.headerEnd, '{%- include "header-end.html" %}');

  // The account's region: the way to sign in, where the set has one (a public set's), for the site to replace.
  for (const marker of [MARKERS.accountStart, MARKERS.accountEnd]) {
    if (!shell.includes(marker)) throw new Error("The rendered shell has no account's region");
  }
  shell = shell
    .replace(MARKERS.accountStart, `${REGIONS.account.start}{%- if theme_sign_in_url %}`)
    .replace(MARKERS.accountEnd, `{%- endif %}${REGIONS.account.end}`);

  for (const [key, jinja] of Object.entries(JINJA)) {
    const marker = MARKERS[key as keyof typeof JINJA];
    if (!shell.includes(marker)) throw new Error(`The rendered shell has no ${key}`);
    shell = shell.replaceAll(marker, jinja);
  }

  const at = shell.indexOf(MARKERS.content);
  if (at < 0 || shell.includes(MARKERS.content, at + 1))
    throw new Error('The rendered shell has no one place for the content');
  return { start: shell.slice(0, at), end: shell.slice(at + MARKERS.content.length) };
}

/**
 * The styles the shell's components bring, from what Svelte writes in the page's head for them.
 * @param head - The head, rendered
 * @returns Their CSS
 */
export function stylesOf(head: string): string {
  return [...head.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(([, css]) => css?.trim() ?? '').join('\n\n');
}
