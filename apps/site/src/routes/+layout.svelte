<script lang="ts">
  // Mondarth's theme, which every application shares.
  import '@mondarth/ui/theme.css';
  import { AppShell, Brand, FooterLinks, LanguagePicker, Notice, UserMenu } from '@mondarth/ui';
  import { resolve } from '$app/paths';
  import { isMachineTranslated, locales } from '#lib/i18n.js';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale, setLocale } from '#lib/paraglide/runtime.js';

  import type { LayoutProps } from './$types';

  let { children, data }: LayoutProps = $props();
</script>

<svelte:head>
  <title>{m.site_title()}</title>
</svelte:head>

<AppShell skipLabel={m.skip_link()}>
  {#snippet header()}
    <Brand href={resolve('/')} site="docs" name={m.site_name()} label={m.home_link()} />
    <div class="end">
      <LanguagePicker label={m.language_label()} {locales} current={getLocale()} choose={setLocale} />
      <UserMenu account={data.menu.account} signIn={data.menu.signIn} />
    </div>
  {/snippet}

  {#if isMachineTranslated(getLocale())}
    <Notice>{m.machine_translation_notice()}</Notice>
  {/if}
  {@render children()}

  {#snippet footer()}
    <FooterLinks
      links={[
        { href: `${data.accountsSite}/terms`, label: m.terms_link() },
        { href: `${data.accountsSite}/privacy`, label: m.privacy_link() },
      ]}
      version={{ number: __SITE_VERSION__, label: m.version_label({ version: __SITE_VERSION__ }) }} />
  {/snippet}
</AppShell>

<style>
  .end {
    display: flex;
    flex: 1;
    gap: var(--mdr-space-3);
    align-items: center;
    justify-content: flex-end;
  }
</style>
