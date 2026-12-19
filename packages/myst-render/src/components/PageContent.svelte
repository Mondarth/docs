<!-- A page of the set: its content, in the page's frame. -->
<script lang="ts">
  import Node from './Node.svelte';
  import Page from './Page.svelte';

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
</script>

<Page {site} {shell} {context} {title} {titled} {sections}>
  <Node node={mdast} {context} />
</Page>
