<!--
  The search page: the results, which the theme's script finds in the set's search index and writes in, announced as
  they come; where no script runs, what the reader can do instead.
-->
<script lang="ts">
  import Page from './Page.svelte';

  import type { RenderContext } from '../context.ts';
  import type { Site } from '../site.ts';
  import type { ShellOptions } from '../types.ts';

  let { site, shell, context }: { site: Site; shell: ShellOptions; context: RenderContext } = $props();
</script>

<Page {site} {shell} {context} title={shell.messages.searchTitle} titled={false} sections={[]}>
  <div id="search-results" class="mdr-docs-results" aria-live="polite" data-found={shell.messages.searchFound}></div>
  <noscript><p>{shell.messages.searchNeedsScript}</p></noscript>
</Page>
