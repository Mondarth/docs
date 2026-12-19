<!-- A page's references, as mystmd formats them, each where its citations link: placed by a {bibliography}, or
  ending the page (PageContent.svelte). -->
<script lang="ts">
  import type { Reference } from '../citations.ts';

  interface Props {
    references: readonly Reference[];
  }

  let { references }: Props = $props();
</script>

{#if references.length > 0}<ol class="mdr-docs-references">
    {#each references as reference (reference.label)}<li id={reference.anchor}>{@html reference.html}</li>{/each}
  </ol>{/if}
