import { describe, expect, it } from 'vitest';

import { JINJA, MARKERS, REGIONS } from '../generate/markers.ts';
import { stylesOf, toTemplates } from '../generate/shell.ts';

/** The shell as @mondarth/ui renders it with the markers, its classes and Svelte's marks as it writes them. */
const RENDERED = `<!--[--><div class="shell svelte-a"><a class="skip svelte-a" href="#main">${MARKERS.skip}</a> <header class="frame svelte-a"><a class="brand svelte-b" href="${MARKERS.home}" aria-label="${MARKERS.homeLabel}" data-site="docs"><span class="site svelte-b">${MARKERS.siteName}</span></a> ${MARKERS.headerEnd} ${MARKERS.accountStart}<!--[!--><a class="sign-in svelte-d" href="${MARKERS.signInHref}">${MARKERS.signInLabel}</a><!--]-->${MARKERS.accountEnd}</header> <main id="main" class="frame svelte-a" tabindex="-1">${MARKERS.content}</main> <!--[0--><footer class="frame svelte-a"><div class="foot svelte-c"><ul class="links svelte-c"><!--[--><li class="svelte-c"><a href="${MARKERS.linkHref}" class="svelte-c">${MARKERS.linkLabel}</a></li><!--]--></ul> <!--[0--><p class="version svelte-c"><span aria-hidden="true">v${MARKERS.version}</span> <span class="mdr-visually-hidden">${MARKERS.versionLabel}</span></p><!--]--></div></footer><!--]--></div><!--]-->`;

describe("the shell's templates", () => {
  it('are cut where the content goes, into what comes before it and after', () => {
    const { start, end } = toTemplates(RENDERED);
    expect(start).toMatch(/<main id="main"[^>]*>$/);
    expect(end).toMatch(/^<\/main>/);
    expect(start + end).not.toContain('MDR');
  });

  it("hold the site's values as Jinja, the footer's links in a loop, and the theme's header end", () => {
    const { start, end } = toTemplates(RENDERED);
    expect(start).toContain(`href="${JINJA.home}"`);
    expect(start).toContain(`aria-label="${JINJA.homeLabel}"`);
    expect(start).toContain(JINJA.siteName);
    expect(start).toContain(JINJA.skip);
    expect(start).toContain('{%- include "header-end.html" %}');
    expect(end).toMatch(
      /\{%- for link in theme_footer_links %\}<li[^>]*><a href="\{\{ link\[1\]\|e \}\}"[^>]*>\{\{ link\[0\]\|e \}\}<\/a><\/li>\{%- endfor %\}/,
    );
    expect(end).toContain(`v${JINJA.version}`);
    expect(end).toContain(JINJA.versionLabel);
  });

  it("drop Svelte's marks for hydration, which a static page has no use for, keeping the account's region", () => {
    const { start, end } = toTemplates(RENDERED);
    expect((start + end).match(/<!--[^>]*-->/g)).toEqual([REGIONS.account.start, REGIONS.account.end]);
  });

  it("hold the way to sign in, where the set has one, between the account's region's comments", () => {
    const { start } = toTemplates(RENDERED);
    expect(start).toContain(
      `${REGIONS.account.start}{%- if theme_sign_in_url %}<a class="sign-in svelte-d" href="${JINJA.signInHref}">${JINJA.signInLabel}</a>{%- endif %}${REGIONS.account.end}`,
    );
  });

  it.each([
    ['the footer link', MARKERS.linkHref],
    ['the header end', MARKERS.headerEnd],
    ['the site name', MARKERS.siteName],
    ['the content', MARKERS.content],
    ["the account's region", MARKERS.accountEnd],
  ])('are refused if the rendered shell lacks %s, as when @mondarth/ui changes what it writes', (_, marker) => {
    expect(() => toTemplates(RENDERED.replace(marker, ''))).toThrow(/has no/);
  });

  it('are refused if the content has two places', () => {
    expect(() => toTemplates(RENDERED.replace('</main>', `${MARKERS.content}</main>`))).toThrow(/one place/);
  });
});

describe('the markers', () => {
  it('are none within another, as each is replaced in turn', () => {
    const markers = Object.values(MARKERS);
    for (const marker of markers)
      expect(
        markers.filter(other => other !== marker && other.includes(marker)),
        marker,
      ).toEqual([]);
  });
});

describe("the shell's styles", () => {
  it('are those Svelte writes in the head for its components', () => {
    expect(stylesOf('<style id="a">.a{color:red}</style><meta charset="utf-8"><style>\n.b{}\n</style>')).toBe(
      '.a{color:red}\n\n.b{}',
    );
    expect(stylesOf('')).toBe('');
  });
});
