<!--
  The Mondarth shell, as every documentation page is framed: rendered once, at build time, with markers where each
  site's own values go (MARKERS in shell.ts), which become Jinja expressions in the theme's templates.
-->
<script lang="ts">
  import { AppShell, Brand, FooterLinks, UserMenu } from '@mondarth/ui';

  import { MARKERS } from './markers.ts';
</script>

<AppShell skipLabel={MARKERS.skip}>
  {#snippet header()}
    <Brand href={MARKERS.home} site="docs" name={MARKERS.siteName} label={MARKERS.homeLabel} />
    {MARKERS.headerEnd}
    <!-- The reader's account: the way to sign in, as stored; docs.mondarth.com puts the reader's own menu here. -->
    {MARKERS.accountStart}<UserMenu account={null} signIn={{ href: MARKERS.signInHref, label: MARKERS.signInLabel }} />{MARKERS.accountEnd}
  {/snippet}
  {MARKERS.content}
  {#snippet footer()}
    <FooterLinks
      links={[{ href: MARKERS.linkHref, label: MARKERS.linkLabel }]}
      version={{ number: MARKERS.version, label: MARKERS.versionLabel }} />
  {/snippet}
</AppShell>
