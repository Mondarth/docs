import { describe, expect, it } from 'vitest';

import { ENGLISH, renderPage, renderSearchPage } from '../src/render.ts';
import { unrenderedIn } from '../src/nodes.ts';
import { siteOf } from '../src/site.ts';

import type { MystNode, MystPage, ShellOptions } from '../src/types.ts';

const SHELL: ShellOptions = {
  siteName: 'Docs',
  homeUrl: 'https://docs.mondarth.com/',
  homeLabel: 'Mondarth Docs: home',
  footerLinks: [{ label: 'Source', href: 'https://github.com/Mondarth/docs' }],
  version: '1.2.3',
  lang: 'en',
  messages: ENGLISH,
};

const SITE = siteOf({
  projects: [
    {
      title: 'Guide',
      index: 'index',
      pages: [
        { slug: 'guide.index', title: 'Writing guide', level: 1 },
        { slug: 'guide.writing', title: 'Writing', level: 2 },
        { slug: 'reference', title: 'Reference', level: 1 },
      ],
      hiddenPages: [{ slug: 'old', title: 'Old page', level: 1 }],
    },
  ],
});

/**
 * A page of the site, holding the content given.
 * @param children - The page's content
 * @param slug - Its slug
 * @param title - Its title
 * @returns The page
 */
function pageOf(children: MystNode[], slug = 'guide.writing', title = 'Writing'): MystPage {
  return { slug, frontmatter: { title }, mdast: { type: 'root', children: [{ type: 'block', children }] } };
}

const text = (value: string): MystNode => ({ type: 'text', value });

/**
 * The article of a page holding the content given.
 * @param children - The content
 * @returns The article's HTML
 */
async function articleOf(children: MystNode[]): Promise<string> {
  const { html } = await renderPage(SITE, pageOf(children), SHELL);
  return /<article class="mdr-docs-body">([\s\S]*?)<\/article>/.exec(html)?.[1] ?? '';
}

describe('renderPage', () => {
  it('writes a whole document: the language, the title with the set’s, the theme’s files relative to the page', async () => {
    const { html } = await renderPage(SITE, pageOf([text('Hi')]), SHELL);
    expect(html).toMatch(/^<!doctype html>\n<html lang="en">/);
    expect(html).toContain('<title>Writing · Guide</title>');
    expect(html).toContain('<link rel="stylesheet" href="../../assets/mondarth.css">');
    expect(html).toContain('<script type="module" src="../../assets/mondarth.js"></script>');
    expect(html).toContain('<meta name="mdr-root" content="../../">');
    expect(html).toContain('<body data-site="docs">');
  });

  it('leaves out Svelte’s hydration marks, and keeps docs.mondarth.com’s regions, empty', async () => {
    const { html } = await renderPage(SITE, pageOf([text('Hi')]), SHELL);
    expect(html).not.toMatch(/<!--(?:\[|\]|!|-->)/);
    expect(html).toContain('<!--mdr:versions--><!--/mdr:versions-->');
    expect(html).toContain('<!--mdr:account--><!--/mdr:account-->');
  });

  it('offers the way to sign in, in the account’s region, for a public set', async () => {
    const { html } = await renderPage(SITE, pageOf([]), { ...SHELL, signInUrl: 'https://accounts.mondarth.com/' });
    expect(html).toMatch(
      /<!--mdr:account--><a [^>]*href="https:\/\/accounts\.mondarth\.com\/"[\s\S]*?<!--\/mdr:account-->/,
    );
  });

  it('titles the page from its frontmatter, unless its content holds its title already', async () => {
    expect(await articleOf([])).toContain('<h1>Writing</h1>');
    const titled = await renderPage(
      SITE,
      {
        ...pageOf([{ type: 'heading', depth: 1, children: [text('Writing')] }]),
        frontmatter: { title: 'Writing', content_includes_title: true },
      },
      SHELL,
    );
    expect(titled.html.match(/<h1/g)).toHaveLength(1);
  });

  it('escapes the title and description', async () => {
    const { html } = await renderPage(
      SITE,
      { ...pageOf([]), frontmatter: { title: 'A <b> & "c"', description: 'x"y' } },
      SHELL,
    );
    expect(html).toContain('<title>A &#60;b&#62; &#38; &#34;c&#34; · Guide</title>');
    expect(html).toContain('<meta name="description" content="x&#34;y">');
  });

  it('refuses a page the contents do not hold', async () => {
    await expect(renderPage(SITE, pageOf([], 'elsewhere'), SHELL)).rejects.toThrow(/no page elsewhere/);
  });

  it('marks the page being read in the contents, its section open, the others closed', async () => {
    const { html } = await renderPage(SITE, pageOf([]), SHELL);
    const nav = /<nav id="mdr-docs-nav"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? '';
    expect(nav).toContain('<a href="./" aria-current="page">Writing</a>');
    expect(nav).toContain('<a href="../../reference/">Reference</a>');
  });

  it('leads to the pages before and after', async () => {
    const { html } = await renderPage(SITE, pageOf([]), SHELL);
    expect(html).toMatch(/<a class="mdr-docs-prev" href="\.\.\/" rel="prev"><span>Previous<\/span> Writing guide<\/a>/);
    expect(html).toMatch(/<a class="mdr-docs-next" href="\.\.\/\.\.\/reference\/" rel="next">/);
  });

  it('lists the page’s sections, and their subsections, beside it', async () => {
    const { html } = await renderPage(
      SITE,
      pageOf([
        { type: 'heading', depth: 2, html_id: 'one', children: [text('One')] },
        { type: 'heading', depth: 3, html_id: 'one-a', children: [text('One, a')] },
        { type: 'heading', depth: 2, html_id: 'two', children: [text('Two')] },
      ]),
      SHELL,
    );
    const toc = /<nav class="mdr-docs-toc"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? '';
    expect(toc).toContain('aria-label="On this page"');
    expect(toc.replace(/\s+/g, '')).toContain(
      '<li><ahref="#one">One</a><ul><li><ahref="#one-a">One,a</a></li></ul></li><li><ahref="#two">Two</a></li>',
    );
  });

  it('lists no sections for a page without', async () => {
    const { html } = await renderPage(SITE, pageOf([text('Just text')]), SHELL);
    expect(html).not.toContain('mdr-docs-toc');
  });
});

describe('the content', () => {
  it('renders text, escaped, and what marks it', async () => {
    const article = await articleOf([
      {
        type: 'paragraph',
        children: [
          text('a <b> & '),
          { type: 'strong', children: [text('strong')] },
          { type: 'emphasis', children: [text('em')] },
          { type: 'inlineCode', value: '<x>' },
          { type: 'keyboard', children: [text('Ctrl+C')] },
          { type: 'abbreviation', title: 'HyperText', children: [text('HTML')] },
          { type: 'delete', children: [text('gone')] },
          { type: 'subscript', children: [text('2')] },
          { type: 'superscript', children: [text('3')] },
        ],
      },
    ]);
    expect(article).toContain(
      '<p>a &lt;b> &amp; <strong>strong</strong><em>em</em><code>&lt;x></code><kbd>Ctrl+C</kbd><abbr title="HyperText">HTML</abbr><del>gone</del><sub>2</sub><sup>3</sup></p>',
    );
  });

  it('gives headings their ids', async () => {
    expect(await articleOf([{ type: 'heading', depth: 2, html_id: 'x', children: [text('X')] }])).toContain(
      '<h2 id="x">X</h2>',
    );
  });

  it('links within the set relative to the page, and elsewhere as given', async () => {
    const article = await articleOf([
      { type: 'link', url: '/reference', children: [text('in')] },
      { type: 'link', url: 'https://mystmd.org', children: [text('out')] },
    ]);
    expect(article).toContain('<a href="../../reference/">in</a>');
    expect(article).toContain('<a href="https://mystmd.org">out</a>');
  });

  it('links a cross-reference to its target: on the page, or on another, by its anchor', async () => {
    const article = await articleOf([
      { type: 'crossReference', identifier: 'here', html_id: 'here', kind: 'heading', children: [text('here')] },
      {
        type: 'crossReference',
        url: '/reference',
        identifier: 'there',
        html_id: 'there',
        kind: 'heading',
        children: [text('there')],
      },
      { type: 'crossReference', url: '/reference#given', identifier: 'x', html_id: 'x', children: [text('given')] },
      { type: 'crossReference', identifier: 'term-ci', html_id: 'term-ci', label: 'CI' },
    ]);
    expect(article).toContain('<a href="#here">here</a>');
    expect(article).toContain('<a href="../../reference/#there">there</a>');
    expect(article).toContain('<a href="../../reference/#given">given</a>');
    expect(article).toContain('<a href="#term-ci">CI</a>');
  });

  it('renders lists, tight or spread, numbered from where they start', async () => {
    const item = (value: string): MystNode => ({
      type: 'listItem',
      children: [{ type: 'paragraph', children: [text(value)] }],
    });
    const article = await articleOf([
      { type: 'list', children: [item('a')] },
      { type: 'list', ordered: true, start: 3, spread: true, children: [item('b')] },
    ]);
    expect(article).toContain('<ul class="mdr-docs-tight"><li><p>a</p></li></ul>');
    expect(article).toContain('<ol start="3"><li><p>b</p></li></ol>');
  });

  it('renders a table, its header rows as its head, scrolling in a box a keyboard reaches', async () => {
    const cell = (value: string, header = false, align?: 'right'): MystNode => ({
      type: 'tableCell',
      header,
      ...(align && { align }),
      children: [text(value)],
    });
    const article = await articleOf([
      {
        type: 'table',
        children: [
          { type: 'tableRow', children: [cell('Name', true), cell('Count', true)] },
          { type: 'tableRow', children: [cell('Apples'), cell('3', false, 'right')] },
        ],
      },
    ]);
    expect(article.replace(/\s+</g, '<')).toContain(
      '<div class="mdr-docs-table" tabindex="0"><table><thead><tr><th>Name</th><th>Count</th></tr></thead><tbody><tr><td>Apples</td><td style="text-align: right;">3</td></tr></tbody></table></div>',
    );
  });

  it('renders definition lists, a glossary’s terms with their ids', async () => {
    const article = await articleOf([
      {
        type: 'glossary',
        children: [
          {
            type: 'definitionList',
            children: [
              { type: 'definitionTerm', html_id: 'term-ci', children: [text('CI')] },
              { type: 'definitionDescription', children: [text('Integration')] },
            ],
          },
        ],
      },
    ]);
    expect(article).toContain('<dl><dt id="term-ci">CI</dt><dd>Integration</dd></dl>');
  });

  it('renders an admonition as a Notice of its kind, with its title', async () => {
    const article = await articleOf([
      {
        type: 'admonition',
        kind: 'warning',
        children: [
          { type: 'admonitionTitle', children: [text('Careful')] },
          { type: 'paragraph', children: [text('Body')] },
        ],
      },
      { type: 'admonition', class: 'danger', children: [text('x')] },
      { type: 'admonition', kind: 'mystery', children: [text('y')] },
    ]);
    expect(article).toMatch(/<div class="notice notice-warning notice-with-icon[^"]*" role="note">/);
    expect(article).toContain('<p class="mdr-docs-admonition-title">Careful</p>');
    expect(article).toMatch(/notice-caution/);
    expect(article).toMatch(/notice-note/);
  });

  it('highlights code in a known language, and shows other code as it is', async () => {
    const article = await articleOf([
      { type: 'code', lang: 'shell', value: 'pnpm build' },
      { type: 'code', lang: 'klingon', value: '<qapla>' },
    ]);
    expect(article).toMatch(
      /<div class="mdr-docs-code" data-lang="shell"><pre class="shiki shiki-themes [^"]*" style="[^"]*--shiki-light[^"]*"/,
    );
    expect(article).toContain('<div class="mdr-docs-code"><pre tabindex="0"><code>&lt;qapla></code></pre></div>');
  });

  it('shows a diagram’s source for the theme’s script to draw', async () => {
    expect(await articleOf([{ type: 'mermaid', value: 'flowchart LR\n  a --> b' }])).toContain(
      '<pre class="mermaid" data-label="Diagram">flowchart LR\n  a --> b</pre>',
    );
  });

  it('shows images from the content’s files, relative to the page, and figures with their captions', async () => {
    const article = await articleOf([
      {
        type: 'container',
        kind: 'figure',
        html_id: 'fig',
        children: [
          { type: 'image', url: '/shot-abc.png', alt: 'A shot', width: '50%' },
          { type: 'caption', children: [{ type: 'paragraph', children: [text('Caption')] }] },
        ],
      },
      { type: 'image', url: 'https://example.com/x.png', alt: '' },
    ]);
    expect(article).toContain(
      '<figure id="fig"><img src="../../build/shot-abc.png" alt="A shot" style="width: 50%;"/><figcaption><p>Caption</p></figcaption></figure>',
    );
    expect(article).toContain('<img src="https://example.com/x.png" alt=""/>');
  });

  it('renders footnotes, dropdowns, quotes and rules', async () => {
    const article = await articleOf([
      { type: 'footnoteReference', identifier: 'a', enumerator: '1' },
      { type: 'footnoteDefinition', identifier: 'a', enumerator: '1', children: [text('Note')] },
      { type: 'details', children: [{ type: 'summary', children: [text('More')] }, text('Hidden')] },
      { type: 'blockquote', children: [text('Quote')] },
      { type: 'thematicBreak' },
    ]);
    expect(article).toContain('<sup class="mdr-docs-footnote-ref"><a id="fnref-a" href="#fn-a">1</a></sup>');
    expect(article).toMatch(
      /<div class="mdr-docs-footnote" id="fn-a"><span class="mdr-docs-footnote-label">1<\/span>\s*Note<\/div>/,
    );
    expect(article).toContain('<details class="mdr-docs-details"><summary>More</summary>Hidden</details>');
    expect(article).toContain('<blockquote>Quote</blockquote>');
    expect(article).toContain('<hr/>');
  });

  it('renders spans and divs with their classes, numbered captions, quantities and formulae', async () => {
    const article = await articleOf([
      { type: 'span', html_id: 's', class: 'c', children: [text('span')] },
      { type: 'div', class: 'd', children: [text('div')] },
      {
        type: 'caption',
        children: [
          { type: 'paragraph', children: [{ type: 'captionNumber', children: [text('Figure 1:')] }, text('Cap')] },
        ],
      },
      { type: 'si', value: '5 m' },
      { type: 'chemicalFormula', value: 'H2O' },
      { type: 'include', children: [text('included')] },
    ]);
    expect(article).toContain('<span id="s" class="c">span</span>');
    expect(article).toContain('<div class="d">div</div>');
    expect(article).toContain('<p><strong class="mdr-docs-caption-number">Figure 1:</strong> Cap</p>');
    expect(article).toContain('<span class="mdr-docs-si">5 m</span>');
    expect(article).toContain('<span class="mdr-docs-chemicalFormula">H2O</span>');
    expect(article).toContain('included');
  });

  it('links a download to its file in the output', async () => {
    expect(await articleOf([{ type: 'link', url: '/data-abc.csv', static: true, children: [text('data')] }])).toContain(
      '<a href="../../build/data-abc.csv">data</a>',
    );
  });

  it('leaves raw HTML out, and shows what an unknown directive holds', async () => {
    const article = await articleOf([
      { type: 'raw', lang: 'html', value: '<script>alert(1)</script>' },
      { type: 'mystDirective', name: 'todo', children: [{ type: 'paragraph', children: [text('Do it')] }] },
    ]);
    expect(article).not.toContain('<script');
    expect(article).toContain('<p>Do it</p>');
  });
});

describe('labels', () => {
  it('give every block that can be labelled its id, for a cross-reference to reach', async () => {
    const block = (type: string, id: string, extra: Partial<MystNode> = {}): MystNode => ({
      type,
      html_id: id,
      ...extra,
      children: [text(id)],
    });
    const article = await articleOf([
      block('paragraph', 'p1'),
      block('admonition', 'a1', { kind: 'note' }),
      block('list', 'l1'),
      block('table', 't1'),
      block('blockquote', 'q1'),
      block('aside', 's1'),
      block('details', 'd1'),
      block('div', 'v1'),
      { type: 'code', html_id: 'c1', lang: 'shell', value: 'x' },
      { type: 'code', html_id: 'c2', lang: 'klingon', value: 'x' },
      { type: 'mermaid', html_id: 'm1', value: 'graph LR; a-->b' },
    ]);
    for (const id of ['p1', 'a1', 'l1', 't1', 'q1', 's1', 'd1', 'v1', 'c1', 'c2', 'm1']) {
      expect(article, id).toContain(`id="${id}"`);
    }
  });
});

describe('a page that has moved', () => {
  it('sends the reader on to its page in the set, its head naming it, and says where for anyone it does not', async () => {
    const { html, unrendered } = await renderPage(SITE, pageOf([{ type: 'mdrRedirect', url: '/reference' }]), SHELL);
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=../../reference/">');
    expect(html).toContain('<link rel="canonical" href="../../reference/">');
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).toMatch(
      /<p class="mdr-docs-moved">\s*This page has moved:\s*<a href="\.\.\/\.\.\/reference\/">Reference<\/a>/,
    );
    expect(unrendered).toEqual([]);
  });

  it('sends the reader to an address on the web', async () => {
    const { html } = await renderPage(
      SITE,
      pageOf([{ type: 'mdrRedirect', url: 'https://docs.mondarth.com/x/' }]),
      SHELL,
    );
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=https://docs.mondarth.com/x/">');
    expect(html).toContain('<a href="https://docs.mondarth.com/x/">https://docs.mondarth.com/x/</a>');
  });

  it('is rendered when hidden, out of the contents and with no pages before or after it', async () => {
    const { html } = await renderPage(SITE, pageOf([{ type: 'mdrRedirect', url: '/reference' }], 'old', 'Old'), SHELL);
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=../reference/">');
    expect(html).not.toContain('mdr-docs-pager');
    const { html: other } = await renderPage(SITE, pageOf([text('Hi')]), SHELL);
    expect(other).not.toContain('Old page');
  });

  it('is no redirect to anywhere else', async () => {
    const { html } = await renderPage(SITE, pageOf([{ type: 'mdrRedirect', url: 'javascript:alert(1)' }]), SHELL);
    expect(html).not.toContain('http-equiv');
    expect(html).not.toContain('javascript:');
  });
});

describe('unrenderedIn', () => {
  it('reports what has no full rendering, once each, with directives’ and roles’ names', () => {
    expect(
      unrenderedIn({
        type: 'root',
        children: [
          { type: 'raw' },
          { type: 'mystRole', name: 'program', children: [] },
          { type: 'mystRole', name: 'program' },
          { type: 'somethingNew' },
          { type: 'paragraph', children: [text('fine')] },
        ],
      }),
    ).toEqual(['raw', 'mystRole program', 'somethingNew']);
  });

  it('reports nothing for content it renders', () => {
    expect(unrenderedIn({ type: 'root', children: [{ type: 'paragraph', children: [text('ok')] }] })).toEqual([]);
  });

  it('is what renderPage reports', async () => {
    const { unrendered } = await renderPage(SITE, pageOf([{ type: 'mystDirective', name: 'todo' }]), SHELL);
    expect(unrendered).toEqual(['mystDirective todo']);
  });
});

describe('renderSearchPage', () => {
  it('renders the results’ place, the words it says of them, and what it says without a script', () => {
    const html = renderSearchPage(SITE, SHELL);
    expect(html).toContain('<title>Search · Guide</title>');
    expect(html).toContain(
      '<div id="search-results" class="mdr-docs-results" aria-live="polite" data-found="Pages found for “{query}”: {count}"></div>',
    );
    expect(html).toContain('<noscript><p>Searching needs JavaScript');
    expect(html).toContain('<form class="mdr-docs-search" role="search" action="./" method="get">');
    expect(html).toContain('<meta name="mdr-root" content="../">');
  });
});

describe('maths', () => {
  it('is rendered as the page is, as HTML and as MathML, set apart or in its text', async () => {
    const article = await articleOf([
      { type: 'math', value: 'E = mc^2' },
      { type: 'paragraph', children: [text('So '), { type: 'inlineMath', value: 'x^2' }, text('.')] },
    ]);
    expect(article).toMatch(
      /<div class="mdr-docs-math"[^>]*tabindex="0"><div class="mdr-docs-math-formula"><span class="katex-display">/,
    );
    expect(article).toContain('<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">');
    expect(article).toMatch(/<span class="mdr-docs-math-inline"><span class="katex">/);
    expect(article).not.toContain('<code class="mdr-docs-math">');
  });

  it("shows a numbered formula's number at its right, as a reference to it names", async () => {
    const article = await articleOf([{ type: 'math', value: 'x', enumerator: '3', html_id: 'eq' }]);
    expect(article).toContain('<span class="mdr-docs-math-number">(3)</span>');
    expect(await articleOf([{ type: 'math', value: 'x' }])).not.toContain('mdr-docs-math-number');
  });

  it("links KaTeX's stylesheet from a page with maths alone", async () => {
    const withMaths = await renderPage(SITE, pageOf([{ type: 'inlineMath', value: 'x' }]), SHELL);
    expect(withMaths.html).toContain('<link rel="stylesheet" href="../../assets/katex/katex.css">');
    const without = await renderPage(SITE, pageOf([text('Hi')]), SHELL);
    expect(without.html).not.toContain('katex.css');
  });

  it('reports TeX it cannot read, for the build to fail on', async () => {
    const { unrendered } = await renderPage(SITE, pageOf([{ type: 'math', value: '\\frac{' }]), SHELL);
    expect(unrendered).toHaveLength(1);
    expect(unrendered[0]).toMatch(/^math: KaTeX parse error/);
    expect(unrenderedIn({ type: 'root', children: [{ type: 'math', value: 'x^2' }] })).toEqual([]);
  });
});

describe('a video', () => {
  it("is framed from its host's player, titled, at 16:9, loaded as the reader reaches it", async () => {
    const article = await articleOf([
      { type: 'iframe', src: 'https://www.youtube.com/watch?v=HwfXqIcS4vY', title: 'A quick introduction' },
    ]);
    expect(article).toContain('<div class="mdr-docs-embed"');
    expect(article).toContain('src="https://www.youtube-nocookie.com/embed/HwfXqIcS4vY"');
    expect(article).toContain('title="A quick introduction"');
    expect(article).toContain('loading="lazy"');
    expect(article).toContain('sandbox="allow-scripts allow-same-origin allow-popups"');
  });

  it("is called the page's word for a video, where it has no title", async () => {
    const article = await articleOf([{ type: 'iframe', src: 'https://vimeo.com/76979871' }]);
    expect(article).toContain('title="Video"');
  });

  it('frames no other site: nothing shown, and reported, for the build to fail on', async () => {
    const page = pageOf([{ type: 'iframe', src: 'https://example.com/widget' }]);
    const { html, unrendered } = await renderPage(SITE, page, SHELL);
    expect(html).not.toContain('<iframe');
    expect(unrendered).toEqual(['iframe https://example.com/widget: no video of YouTube or Vimeo']);
  });
});

describe('citations', () => {
  const REFERENCES = {
    cite: {
      order: ['knuth1984', 'lamport1994'],
      data: {
        knuth1984: { label: 'knuth1984', html: 'Knuth, D. E. (1984). <i>Literate Programming</i>.' },
        lamport1994: { label: 'lamport1994', html: 'Lamport, L. (1994). <i>LaTeX</i>.' },
      },
    },
  };
  const cite = (id: string, words: string, kind = 'narrative'): MystNode => ({
    type: 'cite',
    identifier: id,
    label: id,
    kind,
    children: [text(words)],
  });

  it('link to their references, a parenthetical group bracketed', async () => {
    const page = {
      ...pageOf([
        {
          type: 'paragraph',
          children: [
            cite('knuth1984', 'Knuth (1984)'),
            text(' and '),
            {
              type: 'citeGroup',
              kind: 'parenthetical',
              children: [
                cite('knuth1984', 'Knuth, 1984', 'parenthetical'),
                cite('lamport1994', 'Lamport, 1994', 'parenthetical'),
              ],
            },
          ],
        },
      ]),
      references: REFERENCES,
    };
    const { html, unrendered } = await renderPage(SITE, page, SHELL);
    expect(html).toContain('<a class="mdr-docs-cite" href="#cite-knuth1984">Knuth (1984)</a>');
    expect(html.replace(/<[^>]+>/g, '')).toContain('(Knuth, 1984; Lamport, 1994)');
    expect(unrendered).toEqual([]);
  });

  it('list the references where a {bibliography} places them, and only there', async () => {
    const page = { ...pageOf([cite('knuth1984', 'Knuth (1984)'), { type: 'bibliography' }]), references: REFERENCES };
    const { html } = await renderPage(SITE, page, SHELL);
    expect(html).toContain('<li id="cite-knuth1984">Knuth, D. E. (1984). <i>Literate Programming</i>.</li>');
    expect(html.match(/<ol class="mdr-docs-references">/g)).toHaveLength(1);
    expect(html).not.toContain('mdr-docs-references-end');
  });

  it('end a page that cites without a {bibliography}, under References; a page that cites nothing has none', async () => {
    const page = { ...pageOf([cite('knuth1984', 'Knuth (1984)')]), references: REFERENCES };
    const { html } = await renderPage(SITE, page, SHELL);
    expect(html).toMatch(
      /<section class="mdr-docs-references-end" aria-labelledby="mdr-docs-references">\s*<h2 id="mdr-docs-references">References<\/h2>/,
    );
    const plain = await renderPage(SITE, pageOf([text('Hi')]), SHELL);
    expect(plain.html).not.toContain('References');
  });
});

describe('tabs, cards and grids', () => {
  const tab = (title: string, words: string, selected = false): MystNode => ({
    type: 'tabItem',
    title,
    ...(selected && { selected: true }),
    children: [{ type: 'paragraph', children: [text(words)] }],
  });

  it('render a tab set as tabs, the one marked selected first, every panel shown until the script runs', async () => {
    const article = await articleOf([
      { type: 'tabSet', children: [tab('pnpm', 'With pnpm.'), tab('npm', 'With npm.', true)] },
    ]);
    expect(article).toMatch(/<button[^>]*role="tab"[^>]*aria-selected="false"[^>]*>pnpm/);
    expect(article).toMatch(/<button[^>]*role="tab"[^>]*aria-selected="true"[^>]*>npm/);
    expect(article).toContain('data-mdr-tabs');
    expect(article).not.toMatch(/role="tabpanel"[^>]*hidden/);
    expect(article).toContain('With pnpm.');
    expect(article).toContain('With npm.');
  });

  it('head each panel one under the heading the tab set is under, for a page read without the script', async () => {
    const article = await articleOf([
      { type: 'heading', depth: 2, children: [text('Installing')] },
      { type: 'tabSet', children: [tab('pnpm', 'With pnpm.')] },
    ]);
    expect(article).toMatch(/<h3 class="panel-heading[^"]*">pnpm<\/h3>/);
  });

  it("render a grid with mystmd's columns, and its cards, linked within the set, with a header and a footer", async () => {
    const article = await articleOf([
      {
        type: 'grid',
        columns: [1, 2, 2, 3],
        children: [
          {
            type: 'card',
            url: '/reference',
            children: [
              { type: 'header', children: [{ type: 'paragraph', children: [text('Guide')] }] },
              { type: 'cardTitle', children: [text('The reference')] },
              { type: 'paragraph', children: [text('Look things up.')] },
              { type: 'footer', children: [{ type: 'paragraph', children: [text('Updated')] }] },
            ],
          },
          { type: 'grid-item', children: [{ type: 'paragraph', children: [text('A plain piece.')] }] },
        ],
      },
    ]);
    expect(article).toContain(
      '--mdr-grid-columns-xs: 1; --mdr-grid-columns-sm: 2; --mdr-grid-columns-md: 2; --mdr-grid-columns-lg: 3;',
    );
    expect(article).toMatch(/<a class="link[^"]*" href="\.\.\/\.\.\/reference\/">The reference<\/a>/);
    expect(article).toMatch(/class="header[^"]*"><p>Guide<\/p>/);
    expect(article).toMatch(/class="footer[^"]*"><p>Updated<\/p>/);
    expect(article).toContain('<div class="mdr-docs-grid-item"><p>A plain piece.</p></div>');
  });

  it('render a card with no link, title or header as what it holds', async () => {
    const article = await articleOf([{ type: 'card', children: [{ type: 'paragraph', children: [text('Alone.')] }] }]);
    expect(article).toMatch(/<div class="card[^"]*">\s*<div class="body[^"]*"><p>Alone.<\/p><\/div>\s*<\/div>/);
  });
});
