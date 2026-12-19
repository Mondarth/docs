/**
 * A page's diagrams, drawn by mermaid from their source, which the page shows as it is until then (and where no
 * script runs): light or dark as the reader's browser prefers, in the shell's font, each named as an image. Loaded
 * only on a page with one.
 */
import mermaid from 'mermaid';

/**
 * Draws the diagrams.
 * @param diagrams - Each diagram's source, a `<pre class="mermaid">`
 */
export async function draw(diagrams: NodeListOf<HTMLElement>): Promise<void> {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  mermaid.initialize({
    startOnLoad: false,
    theme: dark ? 'dark' : 'default',
    securityLevel: 'strict',
    fontFamily: getComputedStyle(document.body).fontFamily,
  });
  await mermaid.run({ nodes: [...diagrams] });
  // A drawn diagram is an image, which needs a name: its source's title (accTitle), or else the page's word for one.
  for (const diagram of diagrams) {
    const svg = diagram.querySelector('svg');
    if (svg !== null && svg.querySelector(':scope > title') === null && !svg.hasAttribute('aria-label')) {
      svg.setAttribute('aria-label', diagram.dataset.label ?? 'Diagram');
    }
  }
}
