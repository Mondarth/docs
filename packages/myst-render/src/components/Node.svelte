<!--
  One node of a page's content, and what it holds, as HTML: every element the sets use, and the common MyST ones
  beside them (coverage.ts). A node with no rendering here shows what it holds.
-->
<script lang="ts">
  import { Card, Grid, Notice, Tabs } from '@mondarth/ui';

  import Node from './Node.svelte';
  import References from './References.svelte';
  import { citeAnchor } from '../citations.ts';
  import { embedOf } from '../embeds.ts';
  import { textOf } from '../layout.ts';
  import { renderMath } from '../math.ts';
  import { isRedirectTarget } from '../redirect.ts';

  import type { RenderContext } from '../context.ts';
  import type { MystNode } from '../types.ts';

  interface Props {
    node: MystNode;
    context: RenderContext;
  }

  let { node, context }: Props = $props();

  const kids = $derived(node.children ?? []);

  /** Notice's purposes, and the MyST admonitions each stands for. */
  const NOTICE: Readonly<Record<string, 'note' | 'tip' | 'important' | 'warning' | 'caution'>> = {
    note: 'note',
    seealso: 'note',
    tip: 'tip',
    hint: 'tip',
    important: 'important',
    attention: 'important',
    warning: 'warning',
    caution: 'caution',
    danger: 'caution',
    error: 'caution',
  };

  /**
   * Where a link leads: an address within the set, relative to the page; anywhere else, as it is.
   * @param url - The link's URL
   * @returns The href
   */
  function hrefOf(url: string | undefined): string {
    if (url === undefined || url === '') return '#';
    return url.startsWith('/') ? context.link(url) : url;
  }

  /**
   * Where a cross-reference leads: its target's anchor, on its page where that is another.
   * @param ref - The cross-reference
   * @returns The href
   */
  function xrefOf(ref: MystNode): string {
    const anchor = ref.html_id ?? ref.identifier;
    if (ref.url === undefined) return `#${anchor ?? ''}`;
    if (ref.url.includes('#') || anchor === undefined || ref.kind === 'page') return hrefOf(ref.url);
    return `${hrefOf(ref.url)}#${anchor}`;
  }

  /** The rows of a table whose cells are all headers, as its head; the rest, as its body. */
  const head = $derived(
    node.type === 'table' ? kids.filter(row => (row.children ?? []).every(cell => cell.header === true)) : [],
  );
  const body = $derived(node.type === 'table' ? kids.filter(row => !head.includes(row)) : []);

  /** A card's parts: its header, title and footer, apart from what it holds. */
  const cardHeader = $derived(node.type === 'card' ? kids.find(child => child.type === 'header') : undefined);
  const cardTitle = $derived(node.type === 'card' ? kids.find(child => child.type === 'cardTitle') : undefined);
  const cardFooter = $derived(node.type === 'card' ? kids.find(child => child.type === 'footer') : undefined);
  const cardBody = $derived(
    node.type === 'card' ? kids.filter(child => !['header', 'cardTitle', 'footer'].includes(child.type)) : [],
  );

</script>

{#snippet children()}{#each kids as child, i (i)}<Node node={child} {context} />{/each}{/snippet}
{#snippet nodes(list: readonly MystNode[])}{#each list as child, i (i)}<Node node={child} {context} />{/each}{/snippet}
{#snippet headerOfCard()}{#if cardHeader !== undefined}{@render nodes(cardHeader.children ?? [])}{/if}{/snippet}
{#snippet footerOfCard()}{#if cardFooter !== undefined}{@render nodes(cardFooter.children ?? [])}{/if}{/snippet}

{#if ['root', 'block', 'glossary', 'include', 'toc', 'genindex', 'tabItem', 'cardTitle', 'header', 'footer'].includes(node.type)}{@render children()}
{:else if node.type === 'text'}{node.value}
{:else if node.type === 'paragraph'}<p id={node.html_id}>{@render children()}</p>
{:else if node.type === 'heading'}<svelte:element this={`h${Math.min(Math.max(node.depth ?? 2, 1), 6)}`} id={node.html_id}
    >{@render children()}</svelte:element>
{:else if node.type === 'strong'}<strong>{@render children()}</strong>
{:else if node.type === 'emphasis'}<em>{@render children()}</em>
{:else if node.type === 'underline'}<u>{@render children()}</u>
{:else if node.type === 'delete'}<del>{@render children()}</del>
{:else if node.type === 'subscript'}<sub>{@render children()}</sub>
{:else if node.type === 'superscript'}<sup>{@render children()}</sup>
{:else if node.type === 'smallcaps'}<span class="mdr-docs-smallcaps">{@render children()}</span>
{:else if node.type === 'inlineCode'}<code>{node.value}</code>
{:else if node.type === 'keyboard'}<kbd>{@render children()}</kbd>
{:else if node.type === 'abbreviation'}<abbr title={node.title}>{@render children()}</abbr>
{:else if node.type === 'code'}
  {@const highlighted = context.code.get(node)}
  {#if highlighted !== undefined}<div class="mdr-docs-code" id={node.html_id} data-lang={node.lang}>{@html highlighted}</div>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex: a code block scrolls sideways in its own box, which takes the
      focus so that a keyboard can scroll it, as Shiki's highlighted blocks do. -->
    <div class="mdr-docs-code" id={node.html_id}><pre tabindex="0"><code>{node.value}</code></pre></div>
  {/if}
{:else if node.type === 'mermaid'}<pre class="mermaid" id={node.html_id} data-label={context.messages.diagram}>{node.value}</pre>
{:else if node.type === 'link'}<a href={node.static === true && node.url !== undefined ? context.asset(node.url) : hrefOf(node.url)}
    >{@render children()}</a>
{:else if node.type === 'span'}<span id={node.html_id} class={node.class}>{@render children()}</span>
{:else if node.type === 'div'}<div id={node.html_id} class={node.class}>{@render children()}</div>
{:else if node.type === 'crossReference'}<a href={xrefOf(node)}
    >{#if kids.length > 0}{@render children()}{:else}{node.label ?? node.identifier}{/if}</a>
{:else if node.type === 'list'}
  {#if node.ordered === true}<ol id={node.html_id} class={{ 'mdr-docs-tight': node.spread !== true }} start={node.start === 1 ? undefined : node.start}
      >{@render children()}</ol>
  {:else}<ul id={node.html_id} class={{ 'mdr-docs-tight': node.spread !== true }}>{@render children()}</ul>{/if}
{:else if node.type === 'listItem'}<li>{@render children()}</li>
{:else if node.type === 'table'}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex: a table wider than the page scrolls in its own box, which takes
    the focus so that a keyboard can scroll it (axe's scrollable-region-focusable). -->
  <div class="mdr-docs-table" id={node.html_id} tabindex="0">
    <table>
      {#if head.length > 0}<thead>{#each head as row, i (i)}<Node node={row} {context} />{/each}</thead>{/if}
      <tbody>{#each body as row, i (i)}<Node node={row} {context} />{/each}</tbody>
    </table>
  </div>
{:else if node.type === 'tableRow'}<tr>{@render children()}</tr>
{:else if node.type === 'tableCell'}
  {#if node.header === true}<th style:text-align={node.align ?? undefined}>{@render children()}</th>
  {:else}<td style:text-align={node.align ?? undefined}>{@render children()}</td>{/if}
{:else if node.type === 'definitionList'}<dl>{@render children()}</dl>
{:else if node.type === 'definitionTerm'}<dt id={node.html_id}>{@render children()}</dt>
{:else if node.type === 'definitionDescription'}<dd>{@render children()}</dd>
{:else if node.type === 'admonition'}
  <div class="mdr-docs-admonition" id={node.html_id}>
    <Notice type={NOTICE[node.kind ?? node.class ?? 'note'] ?? 'note'} icon>{@render children()}</Notice>
  </div>
{:else if node.type === 'admonitionTitle'}<p class="mdr-docs-admonition-title">{@render children()}</p>
{:else if node.type === 'image'}<img
    src={node.url?.startsWith('/') === true ? context.asset(node.url) : node.url}
    alt={node.alt ?? ''}
    title={node.title}
    style:width={node.width} />
{:else if node.type === 'container'}<figure id={node.html_id}>{@render children()}</figure>
{:else if node.type === 'caption'}
  <!-- svelte-ignore a11y_figcaption_parent: a caption is a container's child in mystmd's content, and so rendered
    in the <figure> its container is. -->
  <figcaption>{@render children()}</figcaption>
{:else if node.type === 'captionNumber'}<strong class="mdr-docs-caption-number">{@render children()}</strong>{' '}
{:else if node.type === 'embed'}{@render children()}
{:else if node.type === 'si' || node.type === 'chemicalFormula'}<span class={`mdr-docs-${node.type}`}>{node.value}</span>
{:else if node.type === 'mdrRedirect' && node.url !== undefined && isRedirectTarget(node.url)}
  {@const internal = node.url.startsWith('/')}
  <p class="mdr-docs-moved">
    {context.messages.moved}
    <a href={internal ? context.link(node.url) : node.url}
      >{(internal ? context.titleOf(node.url) : undefined) ?? node.url}</a
    >
  </p>
{:else if node.type === 'legend'}<div class="mdr-docs-legend">{@render children()}</div>
{:else if node.type === 'blockquote'}<blockquote id={node.html_id}>{@render children()}</blockquote>
{:else if node.type === 'aside'}<aside class="mdr-docs-aside" id={node.html_id}>{@render children()}</aside>
{:else if node.type === 'details'}<details class="mdr-docs-details" id={node.html_id}>{@render children()}</details>
{:else if node.type === 'summary'}<summary>{@render children()}</summary>
{:else if node.type === 'footnoteReference'}<sup class="mdr-docs-footnote-ref"
    ><a id={`fnref-${node.identifier ?? ''}`} href={`#fn-${node.identifier ?? ''}`}
      >{node.enumerator ?? node.label ?? node.identifier}</a
    ></sup>
{:else if node.type === 'footnoteDefinition'}<div class="mdr-docs-footnote" id={`fn-${node.identifier ?? ''}`}>
    <span class="mdr-docs-footnote-label">{node.enumerator ?? node.label ?? node.identifier}</span>
    {@render children()}
  </div>
{:else if node.type === 'break'}<br />
{:else if node.type === 'thematicBreak'}<hr />
{:else if node.type === 'math'}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex: a formula wider than the page scrolls in its own box, which takes
    the focus so that a keyboard can scroll it, as a table's does. -->
  <div class="mdr-docs-math" id={node.html_id} tabindex="0">
    <div class="mdr-docs-math-formula">{@html renderMath(node.value ?? '', true)}</div>
    {#if node.enumerator !== undefined}<span class="mdr-docs-math-number">({node.enumerator})</span>{/if}
  </div>
{:else if node.type === 'inlineMath'}<span class="mdr-docs-math-inline">{@html renderMath(node.value ?? '', false)}</span>
{:else if node.type === 'tabSet'}
  <div class="mdr-docs-tabs" id={node.html_id}>
    <Tabs
      tabs={kids}
      key={(tab: MystNode) => String(kids.indexOf(tab))}
      label={(tab: MystNode) => tab.title ?? ''}
      selected={String(Math.max(0, kids.findIndex(tab => tab.selected === true)))}
      level={context.tabLevels.get(node) ?? 3}>
      {#snippet panel(tab: MystNode)}{@render nodes(tab.children ?? [])}{/snippet}
    </Tabs>
  </div>
{:else if node.type === 'grid'}<div class="mdr-docs-grid" id={node.html_id}><Grid columns={node.columns ?? [1, 2, 3]}>{@render children()}</Grid></div>
{:else if node.type === 'grid-item'}<div class="mdr-docs-grid-item">{@render children()}</div>
{:else if node.type === 'card'}<Card
    title={cardTitle === undefined ? undefined : textOf(cardTitle)}
    href={node.url === undefined ? undefined : hrefOf(node.url)}
    header={cardHeader === undefined ? undefined : headerOfCard}
    footer={cardFooter === undefined ? undefined : footerOfCard}>{@render nodes(cardBody)}</Card>
{:else if node.type === 'cite'}<a class="mdr-docs-cite" href={`#${citeAnchor(node.identifier ?? node.label ?? '')}`}
    >{#if kids.length > 0}{@render children()}{:else}{node.label ?? node.identifier}{/if}</a>
{:else if node.type === 'citeGroup'}<span class="mdr-docs-cite-group"
    >{#if node.kind === 'parenthetical'}({/if}{#each kids as child, i (i)}{#if i > 0}{'; '}{/if}<Node node={child} {context} />{/each}{#if node.kind === 'parenthetical'}){/if}</span>
{:else if node.type === 'bibliography'}<References references={context.references} />
{:else if node.type === 'iframe'}
  {@const embed = embedOf(node.src)}
  {#if embed !== undefined}<div class="mdr-docs-embed" id={node.html_id} style:max-width={node.width}>
      <iframe
        src={embed.src}
        title={node.title ?? context.messages.video}
        loading="lazy"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-popups"></iframe>
    </div>{/if}
{:else if ['comment', 'mystComment', 'mystTarget', 'target', 'raw', 'html'].includes(node.type)}<!-- nothing to show -->
{:else}{@render children()}
{/if}
