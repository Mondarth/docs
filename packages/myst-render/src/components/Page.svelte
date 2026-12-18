<!--
  A page of documentation in the Mondarth shell: the set's contents beside the article, the article with the page's
  version notes (docs.mondarth.com's region), its content, and the previous and next pages at its foot, and the page's
  own sections after it. The search page is one too, with its form and results in place of content.
-->
<script lang="ts">
  import { AppShell, Brand, FooterLinks, UserMenu } from '@mondarth/ui';

  import Contents from './Contents.svelte';
  import Sections from './Sections.svelte';
  import { REGIONS } from '../regions.ts';
  import { neighboursOf } from '../site.ts';

  import type { Snippet } from 'svelte';
  import type { RenderContext } from '../context.ts';
  import type { Site } from '../site.ts';
  import type { Section } from '../toc.ts';
  import type { ShellOptions } from '../types.ts';

  interface Props {
    site: Site;
    shell: ShellOptions;
    context: RenderContext;
    /** The page's title, as its first heading. */
    title: string;
    /** Whether the page's content holds its title already, as its first heading. */
    titled: boolean;
    sections: readonly Section[];
    children: Snippet;
  }

  let { site, shell, context, title, titled, sections, children }: Props = $props();

  const messages = $derived(shell.messages);
  const neighbours = $derived(neighboursOf(site, context.address));
</script>

<AppShell skipLabel={messages.skip}>
  {#snippet header()}
    <Brand href={shell.homeUrl} site="docs" name={shell.siteName} label={shell.homeLabel} />
    <div class="mdr-docs-header-end">
      <form class="mdr-docs-search" role="search" action={context.link('/search')} method="get">
        <label class="mdr-visually-hidden" for="mdr-docs-search">{messages.searchLabel}</label>
        <input id="mdr-docs-search" type="search" name="q" placeholder={messages.search} autocomplete="off" />
      </form>
      <button type="button" class="mdr-docs-nav-toggle" aria-controls="mdr-docs-nav" aria-expanded="false"
        >{messages.contents}</button>
    </div>
    <!-- The reader's account: the way to sign in, as stored; docs.mondarth.com puts the reader's own menu here. -->
    {@html REGIONS.account.start}{#if shell.signInUrl !== undefined}<UserMenu
        account={null}
        signIn={{ href: shell.signInUrl, label: messages.signIn }} />{/if}{@html REGIONS.account.end}
  {/snippet}
  <div class="mdr-docs">
    <nav id="mdr-docs-nav" class="mdr-docs-nav" aria-label={messages.contents}>
      <button type="button" class="mdr-docs-nav-close">{messages.closeContents}</button>
      <a class="mdr-docs-title" href={context.link('/')}>{site.title}</a>
      <Contents nodes={site.contents} {context} />
    </nav>
    <article class="mdr-docs-body">
      <!-- The notes on the page's version, which docs.mondarth.com writes as it serves it: none, as stored. -->
      {@html REGIONS.versions.start}{@html REGIONS.versions.end}
      {#if !titled}<h1>{title}</h1>{/if}
      {@render children()}
      {#if neighbours.previous !== undefined || neighbours.next !== undefined}
        <nav class="mdr-docs-pager" aria-label={messages.pages}>
          {#if neighbours.previous !== undefined}<a
              class="mdr-docs-prev"
              href={context.link(`/${neighbours.previous.address}`)}
              rel="prev"><span>{messages.previous}</span> {neighbours.previous.title}</a
            >{/if}
          {#if neighbours.next !== undefined}<a
              class="mdr-docs-next"
              href={context.link(`/${neighbours.next.address}`)}
              rel="next"><span>{messages.next}</span> {neighbours.next.title}</a
            >{/if}
        </nav>
      {/if}
    </article>
    {#if sections.length > 0}
      <nav class="mdr-docs-toc" aria-label={messages.onThisPage}>
        <p class="mdr-docs-toc-heading">{messages.onThisPage}</p>
        <Sections {sections} />
      </nav>
    {/if}
  </div>
  {#snippet footer()}
    <FooterLinks
      links={shell.footerLinks}
      version={{ number: shell.version, label: `${messages.version} ${shell.version}` }} />
  {/snippet}
</AppShell>
