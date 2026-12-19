/**
 * The theme's script, `assets/mondarth.js`: what a page does beyond being read, none of which it needs to be. The
 * contents' toggle on a narrow screen; tab sets, one panel shown at a time (every panel shows without it); the search
 * page's results; and the page's diagrams, drawn by mermaid, loaded only on a page that has one.
 */
import { enhanceTabs } from '@mondarth/ui/tabs';

import { contentsToggle } from './nav.ts';
import { search } from './search.ts';

/**
 * Where the set's root is from this page, as the page says (`<meta name="mdr-root">`).
 * @returns Its URL
 */
function rootOf(): URL {
  const root = document.querySelector<HTMLMetaElement>('meta[name="mdr-root"]')?.content ?? './';
  return new URL(root, document.baseURI);
}

contentsToggle(document);
enhanceTabs(document);
const results = document.getElementById('search-results');
if (results !== null) void search(results, rootOf());
const diagrams = document.querySelectorAll<HTMLElement>('pre.mermaid');
if (diagrams.length > 0) void import('./diagrams.ts').then(({ draw }) => draw(diagrams));
