<!--
  The notes on a page's version, which the site puts in the theme's versions region as it serves the page: which
  version it is, with the others to change to; that a newer one is published, when it is; that it is a pre-release's;
  and when it was corrected, when it was. Rendered on the server alone, its styles with it, in the design tokens.
-->
<svelte:options css="injected" />

<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';

  import type { SetVersions } from '#lib/server/set-versions.js';

  interface Props {
    versions: SetVersions;
    /** The version the page is of. */
    shown: string;
  }

  let { versions, shown }: Props = $props();

  const base = $derived(`/${versions.product}/${versions.set}`);
  const current = $derived(versions.versions.find(entry => entry.version === shown));
  const newer = $derived(
    versions.latest !== undefined && versions.latest !== shown && current?.prerelease !== true
      ? versions.latest
      : undefined,
  );
  const date = (when: Date): string =>
    when.toLocaleDateString(getLocale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
</script>

<div class="notes">
  <details class="versions">
    <summary>{m.notes_switcher({ version: shown })}</summary>
    <ul>
      {#each versions.versions as entry (entry.version)}
        <li>
          <a href="{base}/{entry.version}/" aria-current={entry.version === shown ? 'page' : undefined}>
            {entry.version}{#if entry.version === versions.latest}<span class="tag">{m.tag_latest()}</span>{/if}{#if entry.prerelease}<span class="tag">{m.tag_prerelease()}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  </details>
  {#if newer !== undefined}
    <p class="note">{m.notes_older({ version: shown })} <a href="{base}/latest/">{newer}</a>.</p>
  {/if}
  {#if current?.prerelease === true}
    <p class="note">{m.notes_prerelease()}</p>
  {/if}
  {#if current?.correctedAt !== undefined}
    <p class="corrected">
      <time datetime={current.correctedAt.toISOString()}>{m.notes_corrected({ date: date(current.correctedAt) })}</time>
    </p>
  {/if}
</div>

<style>
  .notes {
    display: grid;
    gap: var(--mdr-space-2);
    margin-bottom: var(--mdr-space-5);
    font-size: var(--mdr-font-size-small);
  }

  .versions {
    justify-self: start;
    position: relative;
  }

  summary {
    padding: var(--mdr-space-1) var(--mdr-space-3);
    border: var(--mdr-border-width-thin) solid var(--mdr-color-border-strong);
    border-radius: var(--mdr-radius-small);
    background: var(--mdr-color-surface);
    color: var(--mdr-color-text);
    cursor: pointer;
  }

  summary:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: 2px;
  }

  ul {
    position: absolute;
    z-index: 5;
    min-width: 12rem;
    max-height: 20rem;
    margin: var(--mdr-space-1) 0 0;
    padding: var(--mdr-space-2);
    overflow-y: auto;
    list-style: none;
    border: var(--mdr-border-width-thin) solid var(--mdr-color-border);
    border-radius: var(--mdr-radius-small);
    background: var(--mdr-color-surface);
  }

  li a {
    display: flex;
    gap: var(--mdr-space-2);
    padding: var(--mdr-space-1) var(--mdr-space-2);
    color: var(--mdr-color-text);
    text-decoration: none;
  }

  li a[aria-current='page'] {
    font-weight: var(--mdr-font-weight-strong);
  }

  li a:hover {
    color: var(--mdr-color-accent);
  }

  .tag {
    color: var(--mdr-color-text-muted);
  }

  .note,
  .corrected {
    margin: 0;
    padding: var(--mdr-space-2) var(--mdr-space-3);
    border-inline-start: var(--mdr-border-width-rule) solid var(--mdr-color-info);
    background: var(--mdr-color-subtle);
  }

  .corrected {
    border-color: var(--mdr-color-border-strong);
    color: var(--mdr-color-text-muted);
  }
</style>
