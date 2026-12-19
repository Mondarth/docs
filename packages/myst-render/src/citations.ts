/**
 * Citations: a page's references, as mystmd formats them from the set's bibliography (`myst.yml`'s
 * `project.bibliography`), each cited by its label in the text and listed where the page places a `{bibliography}`,
 * or else at its end.
 *
 * mystmd writes a reference as HTML (its title in italics, a link to its DOI). A page's HTML is the renderer's alone,
 * so a reference's is rebuilt from what a reference holds: italic and bold text, sub- and superscripts, and links to
 * https addresses; anything else is its text, escaped.
 */
import type { MystPage } from './types.ts';

/** A reference, as a page lists it. */
export interface Reference {
  /** The label it is cited by. */
  readonly label: string;
  /** Its anchor on the page, which its citations link to. */
  readonly anchor: string;
  /** Its text, as HTML the renderer allows. */
  readonly html: string;
}

/**
 * A reference's anchor on the page.
 * @param label - The label it is cited by
 * @returns The anchor
 */
export function citeAnchor(label: string): string {
  return `cite-${label}`;
}

/**
 * The references a page cites, in mystmd's order.
 * @param page - The page
 * @returns Its references, none where it cites nothing
 */
export function referencesOf(page: Pick<MystPage, 'references'>): Reference[] {
  const cite = page.references?.cite;
  if (cite === undefined) return [];
  return cite.order.flatMap(label => {
    const data = cite.data[label];
    return data === undefined ? [] : [{ label, anchor: citeAnchor(label), html: allowedHtml(data.html) }];
  });
}

const PLAIN = new Set(['i', 'em', 'b', 'strong', 'sub', 'sup']);

/**
 * HTML rebuilt from what a reference may hold, its text escaped.
 * @param html - mystmd's HTML
 * @returns The HTML the page may show
 */
export function allowedHtml(html: string): string {
  const out: string[] = [];
  let links = 0;
  let at = 0;
  const text = (from: number, to: number): void => {
    out.push(html.slice(from, to).replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));
  };
  for (const tag of html.matchAll(/<(\/?)([a-z][a-z0-9]*)\b([^<>]*)>/gi)) {
    text(at, tag.index);
    at = tag.index + tag[0].length;
    const [, closing, rawName = '', attributes = ''] = tag;
    const name = rawName.toLowerCase();
    if (PLAIN.has(name)) out.push(`<${closing}${name}>`);
    else if (name === 'a' && closing === '/' && links > 0) {
      links--;
      out.push('</a>');
    } else if (name === 'a' && closing === '') {
      const href = /\bhref="(https:\/\/[^"<>\s]+)"/i.exec(attributes)?.[1];
      if (href !== undefined) {
        links++;
        out.push(`<a href="${href}" rel="noreferrer">`);
      }
    }
  }
  text(at, html.length);
  out.push('</a>'.repeat(links));
  return out.join('');
}
