/**
 * Searching a set's search index: the records holding every word sought, a heading's words counting for more than
 * the text's, one result for each place in the set, the best first.
 */
import { relative } from './site.ts';

import type { MystSearchIndex } from './types.ts';

/** One place the search found. */
export interface Hit {
  /** Its page's title, and its section's, if it is one: `Design › Colours`. */
  readonly title: string;
  /** Its link, from the set's root. */
  readonly href: string;
  /** The text around the first word found, if any. */
  readonly excerpt: string;
}

/** The most results shown. */
const MOST = 50;

/**
 * The words of a text, to compare: in lower case, without accents.
 * @param text - The text
 * @returns Its words
 */
function wordsOf(text: string): string[] {
  return text
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}_-]+/u)
    .filter(word => word !== '');
}

/**
 * Searches the index.
 * @param index - The set's search index
 * @param query - What the reader seeks
 * @returns The places found, the best first
 */
export function rank(index: MystSearchIndex, query: string): Hit[] {
  const sought = [...new Set(wordsOf(query))];
  if (sought.length === 0) return [];
  const best = new Map<string, { score: number; hit: Hit }>();
  for (const record of index.records) {
    const headings = Object.values(record.hierarchy);
    const heading = wordsOf(headings.join(' '));
    const content = record.content ?? '';
    const text = wordsOf(content);
    let score = 0;
    for (const word of sought) {
      const inHeading = heading.filter(w => w.startsWith(word)).length;
      const inText = text.filter(w => w.startsWith(word)).length;
      if (inHeading + inText === 0) {
        score = 0;
        break;
      }
      score += inHeading * 5 + Math.min(inText, 5);
    }
    if (score === 0) continue;
    const href = relative('', record.url);
    const known = best.get(href);
    if (known !== undefined && known.score >= score) continue;
    best.set(href, { score, hit: { title: headings.join(' › '), href, excerpt: excerptOf(content, sought) } });
  }
  return [...best.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, MOST)
    .map(({ hit }) => hit);
}

/**
 * The text around the first word found in it.
 * @param content - The text
 * @param sought - The words sought
 * @returns Up to some 160 characters of it, marked where cut
 */
function excerptOf(content: string, sought: readonly string[]): string {
  const flat = content.replace(/\s+/g, ' ').trim();
  if (flat === '') return '';
  const lower = flat.toLowerCase();
  const at = Math.min(...sought.map(word => lower.indexOf(word)).filter(i => i >= 0), flat.length);
  const start = Math.max(0, (at === flat.length ? 0 : at) - 60);
  const end = Math.min(flat.length, start + 160);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}
