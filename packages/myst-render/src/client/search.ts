/**
 * The search page's results: the set's search index (`myst.search.json`), fetched once, and what it finds for the
 * query in the page's address, written into the results as links, with what the page says of them (its
 * `data-found` words: `{count}` and `{query}` filled in).
 */
import { rank } from '../search-rank.ts';

import type { MystSearchIndex } from '../types.ts';

/**
 * Fills the search page's results with what the query in its address finds.
 * @param results - The results' element
 * @param root - The set's root, from the page
 */
export async function search(results: HTMLElement, root: URL): Promise<void> {
  const query = new URL(location.href).searchParams.get('q')?.trim() ?? '';
  const input = document.querySelector<HTMLInputElement>('#mdr-docs-search');
  if (input !== null) input.value = query;
  if (query === '') return;
  const index = (await (await fetch(new URL('myst.search.json', root))).json()) as MystSearchIndex;
  const found = rank(index, query);
  const list = document.createElement('ul');
  list.className = 'mdr-docs-results-list';
  for (const hit of found) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = new URL(hit.href, root).href;
    link.textContent = hit.title;
    item.append(link);
    if (hit.excerpt !== '') {
      const excerpt = document.createElement('p');
      excerpt.textContent = hit.excerpt;
      item.append(excerpt);
    }
    list.append(item);
  }
  const summary = document.createElement('p');
  summary.textContent = (results.dataset.found ?? '{count}: {query}')
    .replace('{count}', String(found.length))
    .replace('{query}', query);
  results.replaceChildren(summary, list);
}
