<!-- The front page: Mondarth's products, each with its documentation sets. -->
<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';

  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<h1>{m.home_heading()}</h1>
<p class="lede">{m.home_lede()}</p>

{#if data.products.length === 0}
  <p>{m.home_empty()}</p>
{:else}
  <ul class="products">
    {#each data.products as product (product.product)}
      <li>
        <h2><a href="/{product.product}/">{product.title}</a></h2>
        <ul>
          {#each product.sets as set (set.set)}
            <li><a href="/{product.product}/{set.set}/latest/">{set.title}</a></li>
          {/each}
        </ul>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .lede {
    color: var(--mdr-color-text-muted);
  }

  .products {
    display: grid;
    gap: var(--mdr-space-5);
    padding: 0;
    list-style: none;
  }

  .products h2 {
    margin: 0 0 var(--mdr-space-2);
    font-size: var(--mdr-font-size-large);
  }
</style>
