<!-- A page's sections, as a list of lists of links to them. -->
<script lang="ts">
  import Sections from './Sections.svelte';

  import type { Section } from '../toc.ts';

  let { sections }: { sections: readonly Section[] } = $props();
</script>

<ul>
  {#each sections as section, i (i)}
    <li>
      <a href={`#${section.id}`}>{section.title}</a>
      {#if section.children.length > 0}<Sections sections={section.children} />{/if}
    </li>
  {/each}
</ul>
