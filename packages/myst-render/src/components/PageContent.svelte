<!-- A page of the set: its content, in the page's frame. -->
<script lang="ts">
  import Node from './Node.svelte';
  import Page from './Page.svelte';
  import References from './References.svelte';

  import type { RenderContext } from '../context.ts';
  import type { Site } from '../site.ts';
  import type { Section } from '../toc.ts';
  import type { MystNode, ShellOptions } from '../types.ts';

  interface Props {
    site: Site;
    shell: ShellOptions;
    context: RenderContext;
    title: string;
    titled: boolean;
    sections: readonly Section[];
    mdast: MystNode;
  }

  let { site, shell, context, title, titled, sections, mdast }: Props = $props();

  /** Whether the page places its references itself, with a {bibliography}. */
  const placed = (node: MystNode): boolean => node.type === 'bibliography' || (node.children ?? []).some(placed);
</script>

<Page {site} {shell} {context} {title} {titled} {sections}>
  <Node node={mdast} {context} />
  {#if context.references.length > 0 && !placed(mdast)}
    <section class="mdr-docs-references-end" aria-labelledby="mdr-docs-references">
      <h2 id="mdr-docs-references">{context.messages.references}</h2>
      <References references={context.references} />
    </section>
  {/if}
</Page>
