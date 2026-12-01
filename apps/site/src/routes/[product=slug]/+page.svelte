<!-- A product's page: its documentation sets, each leading to its latest version. -->
<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';

  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>{data.product.title} · {m.site_title()}</title>
</svelte:head>

<h1>{data.product.title}</h1>
<h2>{m.product_sets()}</h2>
<ul>
  {#each data.product.sets as set (set.set)}
    <li>
      <a href="/{data.product.product}/{set.set}/latest/">{set.title}</a>
      · <a href="/{data.product.product}/{set.set}/">{m.set_versions()}</a>
    </li>
  {/each}
</ul>
