<!-- A set's page: its versions, newest first, each with when it was published, and corrected. -->
<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';

  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  const base = $derived(`/${data.versions.product}/${data.versions.set}`);
  const date = (when: Date): string =>
    when.toLocaleDateString(getLocale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
</script>

<svelte:head>
  <title>{data.versions.title} · {m.site_title()}</title>
</svelte:head>

<h1>{data.versions.title}</h1>
<p>
  {#if data.versions.latest === undefined}
    {m.set_no_latest()}
  {:else}
    <a href="{base}/latest/">{m.set_latest({ version: data.versions.latest })}</a>
  {/if}
</p>

<h2>{m.set_versions()}</h2>
<ul class="versions">
  {#each data.versions.versions as entry (entry.version)}
    <li>
      <a href="{base}/{entry.version}/">{entry.version}</a>
      {#if entry.version === data.versions.latest}<span class="tag">{m.tag_latest()}</span>{/if}
      {#if entry.prerelease}<span class="tag">{m.tag_prerelease()}</span>{/if}
      <span class="when">
        {m.version_published({ date: date(entry.publishedAt) })}{#if entry.correctedAt !== undefined},
          {m.version_corrected({ date: date(entry.correctedAt) })}{/if}
      </span>
    </li>
  {/each}
</ul>

<style>
  .versions {
    display: grid;
    gap: var(--mdr-space-2);
    padding: 0;
    list-style: none;
  }

  .tag,
  .when {
    margin-inline-start: var(--mdr-space-2);
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }
</style>
