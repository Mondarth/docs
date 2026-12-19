/**
 * Code blocks highlighted as the page is rendered, so that a reader's browser runs no script for it: each token
 * coloured for a light page and a dark one at once, as CSS custom properties the stylesheet chooses between.
 */
import { createHighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';

import type { HighlighterCore } from 'shiki/core';
import type { MystNode } from './types.ts';

/** The languages the sets' code is in, under each name a set may give it. */
const LANGUAGES: Readonly<Record<string, string>> = {
  bash: 'bash',
  sh: 'bash',
  shell: 'bash',
  console: 'bash',
  zsh: 'bash',
  json: 'json',
  jsonc: 'json',
  js: 'javascript',
  javascript: 'javascript',
  mjs: 'javascript',
  ts: 'typescript',
  typescript: 'typescript',
  python: 'python',
  py: 'python',
  yaml: 'yaml',
  yml: 'yaml',
  svelte: 'svelte',
  html: 'html',
  css: 'css',
  sql: 'sql',
  dockerfile: 'docker',
  docker: 'docker',
  diff: 'diff',
  ini: 'ini',
  toml: 'toml',
  nginx: 'nginx',
};

let highlighter: Promise<HighlighterCore> | undefined;

/**
 * The highlighter, made once: with the sets' languages and the light and dark themes, matched by the stylesheet's
 * contrast checks (WCAG AA on the page's surface).
 * @returns The highlighter
 */
function highlighterOf(): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({
    themes: [import('shiki/themes/github-light-default.mjs'), import('shiki/themes/github-dark-default.mjs')],
    langs: [
      import('shiki/langs/bash.mjs'),
      import('shiki/langs/json.mjs'),
      import('shiki/langs/javascript.mjs'),
      import('shiki/langs/typescript.mjs'),
      import('shiki/langs/python.mjs'),
      import('shiki/langs/yaml.mjs'),
      import('shiki/langs/svelte.mjs'),
      import('shiki/langs/html.mjs'),
      import('shiki/langs/css.mjs'),
      import('shiki/langs/sql.mjs'),
      import('shiki/langs/docker.mjs'),
      import('shiki/langs/diff.mjs'),
      import('shiki/langs/ini.mjs'),
      import('shiki/langs/toml.mjs'),
      import('shiki/langs/nginx.mjs'),
    ],
    engine: createJavaScriptRegexEngine(),
  });
  return highlighter;
}

/**
 * Every code block of a page, highlighted.
 * @param mdast - The page's content
 * @returns Each code block's HTML, a `<pre>`, by its node; a block in no language the highlighter knows is left out,
 *   and rendered as plain text
 */
export async function highlightAll(mdast: MystNode): Promise<Map<MystNode, string>> {
  const blocks: { node: MystNode; lang: string }[] = [];
  const walk = (node: MystNode): void => {
    if (node.type === 'code' && node.value !== undefined) {
      const lang = LANGUAGES[(node.lang ?? '').toLowerCase()];
      if (lang !== undefined) blocks.push({ node, lang });
    }
    node.children?.forEach(walk);
  };
  walk(mdast);
  const html = new Map<MystNode, string>();
  if (blocks.length === 0) return html;
  const shiki = await highlighterOf();
  for (const { node, lang } of blocks) {
    html.set(
      node,
      shiki.codeToHtml(node.value ?? '', {
        lang,
        themes: { light: 'github-light-default', dark: 'github-dark-default' },
        defaultColor: false,
      }),
    );
  }
  return html;
}
