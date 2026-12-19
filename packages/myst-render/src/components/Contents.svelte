<!--
  The set's contents, as a list of lists: the top level always, and below it only the section leading to the page
  being read, open to that page, which is marked; Sphinx's contents, collapsed, did the same.
-->
<script lang="ts">
  import Contents from './Contents.svelte';
  import { leadsTo } from '../site.ts';

  import type { RenderContext } from '../context.ts';
  import type { ContentsNode } from '../site.ts';

  interface Props {
    nodes: readonly ContentsNode[];
    context: RenderContext;
  }

  let { nodes, context }: Props = $props();
</script>

<ul>
  {#each nodes as node, i (i)}
    {@const open = leadsTo(node, context.address)}
    <li class={{ current: open }}>
      {#if node.address === undefined}<span class="mdr-docs-section">{node.title}</span>
      {:else}<a
          href={context.link(`/${node.address}`)}
          aria-current={node.address === context.address ? 'page' : undefined}>{node.title}</a
        >{/if}
      {#if node.children.length > 0 && (open || node.address === undefined)}<Contents
          nodes={node.children}
          {context} />{/if}
    </li>
  {/each}
</ul>
