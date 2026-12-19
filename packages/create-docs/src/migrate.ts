import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, posix } from 'node:path';

import { CreateDocsError } from './errors.js';
import { MANIFEST, manifestText, parseManifest } from './manifest.js';
import { type TocEntry, mystYml } from './templates.js';

/**
 * Moves a Sphinx set to mystmd, in place: what mystmd reads differently, rewritten, and what it cannot be told, said.
 *
 * - Its contents: the `toctree`s, from its first page down, each page's under it, a caption a heading over its pages,
 *   written as myst.yml's `project.toc`; the toctrees removed, as the contents beside each page list its pages.
 * - `{doc}` roles: Markdown links, as mystmd prefers.
 * - Substitutions (conf.py's `myst_substitutions`): into the manifest, which Mondarth's plugins read; conf.py removed.
 * - Sphinx's glossary syntax (terms, then their definition indented): MyST's (a term, then `: definition`).
 * - A page that redirects (raw HTML's `<meta http-equiv="refresh">`): Mondarth's `{redirect}`.
 * - A link to a heading by its anchor: an explicit label on the heading, `(anchor)=`, so that the link holds whatever
 *   anchor mystmd gives the heading, and mystmd does not warn of an implicit reference.
 * - `orphan` in a page's frontmatter, which mystmd does not take: removed.
 * - sphinxcontrib-mermaid's options (`:align:`, `:caption:`), which mystmd's `{mermaid}` does not take: dropped, a
 *   caption written as a figure around the diagram.
 *
 * A git repository keeps what was there: `git diff` shows what changed.
 *
 * The pages are read one at a time, twice: once for what the migration needs of every page (scan), kept and the page
 * not; once to rewrite each. What it holds at once is the largest page and that, not the set, however large.
 */

/** What migrating a set came to: what it did, and what is left to look at. */
export interface Migration {
  /** Each change made, said. */
  readonly done: string[];
  /** What it could not do, or a person should look at. */
  readonly notes: string[];
}

/** A fenced block of a page: its fence, what follows the fence, and its lines, the fences' own included. */
interface Block {
  readonly start: number;
  readonly end: number;
  readonly name: string;
  readonly options: ReadonlyMap<string, string>;
  /** Its content, its options aside. */
  readonly body: string[];
}

const PAGE = /\.(md|ipynb)$/;
const LEFT_OUT = new Set(['_build', 'node_modules', '_templates', '.git']);

/**
 * The fenced directive blocks of a page with a name: backtick, tilde or colon fences.
 * @param lines - The page's lines
 * @param name - The directive's name
 * @returns Each block
 */
function blocksOf(lines: readonly string[], name: string): Block[] {
  const blocks: Block[] = [];
  for (let at = 0; at < lines.length; at++) {
    const open = /^(\s{0,3})(`{3,}|~{3,}|:{3,})\{([\w:-]+)\}\s*(.*)$/.exec(lines[at] ?? '');
    if (open?.[3] !== name) continue;
    const fence = open[2] ?? '```';
    let end = at + 1;
    while (end < lines.length) {
      const close = (lines[end] ?? '').trim();
      if (close.startsWith(fence[0] ?? '`') && close.length >= fence.length && /^(`+|~+|:+)$/.test(close)) break;
      end++;
    }
    const content = lines.slice(at + 1, end);
    const options = new Map<string, string>();
    let body = 0;
    while (body < content.length && /^\s*:[\w-]+:/.test(content[body] ?? '')) {
      const [, key = '', value = ''] = /^\s*:([\w-]+):\s*(.*)$/.exec(content[body] ?? '') ?? [];
      options.set(key, value);
      body++;
    }
    blocks.push({ start: at, end, name, options, body: content.slice(body) });
    at = end;
  }
  return blocks;
}

/** A set's pages: each one's path, from the set's folder. Their text is read a page at a time, never all at once. */
type Pages = ReadonlySet<string>;

/**
 * Every page of a set, but what a build or Sphinx's templates hold.
 * @param root - The set's folder
 * @param dir - A folder within it
 * @returns The pages' paths
 */
async function pagesOf(root: string, dir = ''): Promise<Set<string>> {
  const pages = new Set<string>();
  for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
    if (LEFT_OUT.has(entry.name) || entry.name.startsWith('.')) continue;
    const path = dir === '' ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) for (const page of await pagesOf(root, path)) pages.add(page);
    else if (entry.name.endsWith('.md')) pages.add(path);
  }
  return pages;
}

/** What the migration needs to know of every page before it rewrites any: little, so a large set fits in memory. */
interface Scan {
  /** Each page's toctrees, for a page with any. */
  readonly toctrees: ReadonlyMap<string, Block[]>;
  /** The pages that say they are orphans. */
  readonly orphans: ReadonlySet<string>;
  /** The anchors links name, by the page they are on. */
  readonly anchored: ReadonlyMap<string, ReadonlySet<string>>;
}

/**
 * Reads each page in turn for what the migration needs of it, keeping that and not the page.
 * @param root - The set's folder
 * @param pages - Its pages
 * @returns What it needs
 */
async function scan(root: string, pages: Pages): Promise<Scan> {
  const toctrees = new Map<string, Block[]>();
  const orphans = new Set<string>();
  const anchored = new Map<string, Set<string>>();
  for (const page of pages) {
    const lines = (await readFile(join(root, page), 'utf8')).split('\n');
    const blocks = blocksOf(lines, 'toctree');
    if (blocks.length > 0) toctrees.set(page, blocks);
    if (lines.slice(0, 20).some(line => /^orphan:\s*true\s*$/.test(line))) orphans.add(page);
    for (const line of lines) {
      for (const [, target = '', anchor = ''] of line.matchAll(/\]\(([^)#\s]*)#([^)\s]+)\)/g)) {
        if (/^[a-z]+:/.test(target)) continue;
        const on = target === '' ? page : pageNamed(page, target, pages, root);
        if (on === undefined) continue;
        if (!anchored.has(on)) anchored.set(on, new Set());
        anchored.get(on)?.add(decodeURIComponent(anchor));
      }
    }
  }
  return { toctrees, orphans, anchored };
}

/**
 * A page a toctree or a `{doc}` names, from the set's folder: relative to the naming page, or, starting with `/`, to
 * the set's folder; with its extension, where it has none.
 * @param from - The naming page
 * @param target - What it names
 * @param pages - The set's pages
 * @param root - The set's folder, for a notebook, which is not among the pages read
 * @returns The page, if there is one
 */
function pageNamed(from: string, target: string, pages: Pages, root: string): string | undefined {
  const base = target.startsWith('/') ? target.slice(1) : posix.join(posix.dirname(from), target);
  const path = posix.normalize(base);
  for (const candidate of [path, `${path}.md`, `${path}.ipynb`]) {
    if (pages.has(candidate) || (PAGE.test(candidate) && existsSync(join(root, candidate)))) return candidate;
  }
  return undefined;
}

/**
 * A toctree's entry: its title, if given (`Title <target>`), and what it names.
 * @param line - The entry
 * @returns Its title and target
 */
function entryOf(line: string): { title?: string; target: string } {
  const titled = /^(.*\S)\s*<([^>]+)>$/.exec(line);
  return titled === null ? { target: line } : { title: titled[1] ?? '', target: titled[2] ?? '' };
}

/**
 * The pages a glob in a toctree names, in order.
 * @param from - The naming page
 * @param pattern - The glob
 * @param pages - The set's pages
 * @returns The pages, sorted
 */
function globbed(from: string, pattern: string, pages: Pages): string[] {
  const base = pattern.startsWith('/') ? pattern.slice(1) : posix.join(posix.dirname(from), pattern);
  const regex = new RegExp(
    `^${base
      .split('*')
      .map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('[^/]*')}(\\.md)?$`,
  );
  return [...pages].filter(page => page !== from && regex.test(page)).sort();
}

/**
 * The contents under a page: its toctrees' entries, each with what is under it, a caption a heading over its own.
 * @param page - The page
 * @param toctrees - Each page's toctrees
 * @param pages - The set's pages
 * @param root - The set's folder
 * @param seen - The pages already in the contents, which are not listed again
 * @param notes - Where to say what could not be read
 * @returns The contents
 */
function contentsUnder(
  page: string,
  toctrees: ReadonlyMap<string, Block[]>,
  pages: Pages,
  root: string,
  seen: Set<string>,
  notes: string[],
): TocEntry[] {
  const contents: TocEntry[] = [];
  for (const block of toctrees.get(page) ?? []) {
    const entries: TocEntry[] = [];
    for (const raw of block.body) {
      const line = raw.trim();
      if (line === '' || line === 'self') continue;
      const { title, target } = entryOf(line);
      if (/^https?:\/\//.test(target)) {
        entries.push({ url: target, ...(title === undefined ? {} : { title }) });
        continue;
      }
      // A glob's pages are from the set's folder, as `/page` names one.
      const targets =
        block.options.has('glob') && target.includes('*')
          ? globbed(page, target, pages).map(found => `/${found}`)
          : [target];
      for (const each of targets) {
        const found = pageNamed(page, each, pages, root);
        if (found === undefined) {
          notes.push(`${page}: its toctree names ${each}, which is not a page of the set`);
          continue;
        }
        if (seen.has(found)) continue;
        seen.add(found);
        const children = contentsUnder(found, toctrees, pages, root, seen, notes);
        entries.push({
          file: found,
          ...(title === undefined ? {} : { title }),
          ...(children.length === 0 ? {} : { children }),
        });
      }
    }
    const caption = block.options.get('caption');
    if (caption !== undefined && caption !== '' && entries.length > 0)
      contents.push({ title: caption, children: entries });
    else contents.push(...entries);
  }
  return contents;
}

/**
 * A heading's anchor, as MyST-parser made it for Sphinx (mdit-py-plugins' anchors): lower case, each space a hyphen,
 * then all but letters, digits, `_` and `-` dropped.
 * @param text - The heading's text
 * @returns Its anchor
 */
export function sphinxAnchor(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replaceAll(' ', '-')
    .replace(/[^\p{L}\p{N}_-]/gu, '');
}

/**
 * A heading's text, its inline markup aside: code's backticks, emphasis, and links, as their words.
 * @param heading - The heading's line, its `#`s aside
 * @returns Its text
 */
function headingText(heading: string): string {
  return heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\{[\w:-]+\}`([^`]*)`/g, '$1')
    .replace(/[`*_]/g, '');
}

/**
 * Rewrites a Sphinx glossary's content as MyST's: each entry's terms, the first with the definition, any others its
 * synonyms, defined as pointing to it.
 * @param body - The glossary's content
 * @returns It, as MyST's, or as it is, where it is MyST's already
 */
export function glossaryAsMyst(body: readonly string[]): string[] {
  if (body.some(line => /^\s*:\s/.test(line))) return [...body];
  const out: string[] = [];
  const entries: { terms: string[]; definition: string[] }[] = [];
  let current: { terms: string[]; definition: string[] } | undefined;
  for (const line of body) {
    if (line.trim() === '') {
      if (current !== undefined && current.definition.length > 0) current = undefined;
      else if (current !== undefined) current.definition.push('');
      continue;
    }
    if (/^\s/.test(line)) {
      current?.definition.push(line.trim());
      continue;
    }
    if (current === undefined || current.definition.length > 0) {
      current = { terms: [], definition: [] };
      entries.push(current);
    }
    current.terms.push(line.trim());
  }
  for (const { terms, definition } of entries) {
    const [term, ...synonyms] = terms;
    if (term === undefined) continue;
    if (out.length > 0) out.push('');
    out.push(term, `: ${definition.filter(text => text !== '').join(' ')}`);
    for (const synonym of synonyms) out.push('', synonym, `: See {term}\`${term}\`.`);
  }
  return out;
}

/**
 * The substitutions of a conf.py's `myst_substitutions`: each a quoted name, and a quoted value.
 * @param conf - The conf.py
 * @returns The substitutions, and whether every entry of the dictionary was read
 */
export function substitutionsOfConf(conf: string): { values: Record<string, string>; complete: boolean } | undefined {
  const block = /myst_substitutions\s*=\s*\{([\s\S]*?)\n\}/.exec(conf)?.[1];
  if (block === undefined) return undefined;
  const values: Record<string, string> = {};
  const entries = [...block.matchAll(/(['"])([\w-]+)\1\s*:\s*(['"])((?:\\.|(?!\3).)*)\3\s*,?/g)];
  for (const [, , name = '', , value = ''] of entries) values[name] = value.replace(/\\(['"\\])/g, '$1');
  const lines = block.split('\n').filter(line => line.trim() !== '' && !line.trim().startsWith('#'));
  return { values, complete: entries.length === lines.length };
}

/** conf.py's lines a set's Sphinx configuration may hold that the migration reads, or need not. */
const CONF_UNDERSTOOD = [
  /^\s*$/,
  /^\s*#/,
  /^\s*"""/,
  /^\s*from mondarth_sphinx_theme import configure/,
  /^\s*configure\(globals\(\)\)/,
  /^\s*myst_substitutions\s*=/,
  /^\s*['"][\w-]+['"]\s*:/,
  /^\s*\}/,
];

/**
 * Moves the Sphinx set in a folder to mystmd, in place.
 * @param root - The set's folder
 * @returns What was done, and what is left to look at
 * @throws {CreateDocsError} If the folder holds no Sphinx set, or a myst.yml already
 */
export async function migrate(root: string): Promise<Migration> {
  const done: string[] = [];
  const notes: string[] = [];
  if (existsSync(join(root, 'myst.yml'))) throw new CreateDocsError(`${root} has a myst.yml already: it is mystmd's`);
  if (!existsSync(join(root, 'conf.py'))) throw new CreateDocsError(`${root} has no conf.py: it is no Sphinx set`);
  const manifestPath = join(root, MANIFEST);
  const manifest = parseManifest(await readFile(manifestPath, 'utf8'), manifestPath);
  const pages = await pagesOf(root);
  if (!pages.has('index.md')) throw new CreateDocsError(`${root} has no index.md, its first page`);
  const { toctrees, orphans, anchored } = await scan(root, pages);

  // The contents, from the toctrees.
  const seen = new Set(['index.md']);
  const toc: TocEntry[] = [{ file: 'index.md' }, ...contentsUnder('index.md', toctrees, pages, root, seen, notes)];
  const outside = [...pages].filter(page => !seen.has(page));
  for (const page of outside) {
    const orphan = orphans.has(page);
    notes.push(
      `${page} is in no toctree${orphan ? ' (an orphan)' : ''}: add it to myst.yml's contents, or leave it out`,
    );
  }
  await writeFile(join(root, 'myst.yml'), mystYml(manifest, toc));
  done.push(`myst.yml: the contents of ${String(seen.size)} pages, from the toctrees`);

  // Substitutions, from conf.py into the manifest; then conf.py goes.
  const conf = await readFile(join(root, 'conf.py'), 'utf8');
  const substitutions = substitutionsOfConf(conf);
  if (substitutions !== undefined) {
    if (!substitutions.complete) notes.push('conf.py: some of myst_substitutions could not be read: add them by hand');
    if (Object.keys(substitutions.values).length > 0) {
      await writeFile(
        manifestPath,
        manifestText({ ...manifest, substitutions: { ...manifest.substitutions, ...substitutions.values } }),
      );
      done.push(`${MANIFEST}: substitutions ${Object.keys(substitutions.values).join(', ')}, from conf.py`);
    }
  }
  const unread = conf.split('\n').filter(line => !CONF_UNDERSTOOD.some(pattern => pattern.test(line)));
  if (unread.length > 0) {
    notes.push(`conf.py set what mystmd does not take, and is gone: ${unread.map(line => line.trim()).join(' | ')}`);
  }
  await rm(join(root, 'conf.py'));
  done.push('conf.py: removed, mystmd reading myst.yml and the manifest instead');
  for (const folder of ['_templates', '_static']) {
    if (existsSync(join(root, folder))) {
      notes.push(`${folder}/ is Sphinx's: remove it, unless a page shows what it holds (an image, say)`);
    }
  }

  // Each page, rewritten, one at a time.
  for (const page of pages) {
    const changes: string[] = [];
    let lines = (await readFile(join(root, page), 'utf8')).split('\n');

    const toctrees = blocksOf(lines, 'toctree');
    for (const block of [...toctrees].reverse()) {
      const after = (lines[block.end + 1] ?? '').trim() === '' ? 1 : 0;
      lines.splice(block.start, block.end - block.start + 1 + after);
    }
    if (toctrees.length > 0)
      changes.push(`${String(toctrees.length)} toctree${toctrees.length === 1 ? '' : 's'} removed`);

    for (const block of [...blocksOf(lines, 'glossary')].reverse()) {
      const myst = glossaryAsMyst(block.body);
      if (myst.join('\n') === block.body.join('\n')) continue;
      const head = lines.slice(block.start, block.end - block.body.length);
      lines.splice(block.start, block.end - block.start, ...head, ...myst);
      changes.push("a glossary, as MyST's");
    }

    // sphinxcontrib-mermaid's options, which mystmd's {mermaid} does not take: a caption, a figure around the diagram.
    let diagrams = 0;
    for (const block of [...blocksOf(lines, 'mermaid')].reverse()) {
      if (block.options.size === 0) continue;
      const caption = block.options.get('caption');
      const label = block.options.get('name');
      const diagram = ['```{mermaid}', ...block.body, '```'];
      const replacement =
        caption === undefined
          ? diagram
          : [':::{figure}', ...(label === undefined ? [] : [`:label: ${label}`]), ...diagram, '', caption, ':::'];
      lines.splice(block.start, block.end - block.start + 1, ...replacement);
      diagrams++;
    }
    if (diagrams > 0) {
      changes.push(
        `${String(diagrams)} diagram${diagrams === 1 ? "'s" : "s'"} options mystmd does not take, a caption a figure`,
      );
    }

    let docs = 0;
    lines = lines.map(line =>
      line.replace(/\{doc\}`([^`]+)`/g, (whole, inner: string) => {
        const { title, target } = entryOf(inner.trim());
        const found = pageNamed(page, target, pages, root);
        if (found === undefined) {
          notes.push(`${page}: {doc}\`${inner}\` names no page of the set: left as it is`);
          return whole;
        }
        docs++;
        return `[${title ?? ''}](${posix.relative(posix.dirname(page), found)})`;
      }),
    );
    if (docs > 0) changes.push(`${String(docs)} {doc} role${docs === 1 ? '' : 's'} as links`);

    const refresh = lines.findIndex(line => /<meta\s+http-equiv=["']refresh["']/i.test(line));
    if (refresh >= 0) {
      const url = /url=([^"'>\s]+)/i.exec(lines[refresh] ?? '')?.[1];
      const raw = blocksOf(lines, 'raw').find(block => block.start < refresh && block.end > refresh);
      if (url !== undefined) {
        const from = raw?.start ?? refresh;
        const to = raw?.end ?? refresh;
        lines.splice(from, to - from + 1, '```{redirect} ' + url, '```');
        changes.push(`its redirect, as {redirect} ${url}`);
      }
    }

    const frontmatter = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
    if (frontmatter > 0) {
      const orphan = lines.slice(1, frontmatter).findIndex(line => line.startsWith('orphan:'));
      if (orphan >= 0) {
        lines.splice(orphan + 1, 1);
        if (lines.indexOf('---', 1) === 1) lines.splice(0, 2 + ((lines[0] ?? '').trim() === '' ? 1 : 0));
        changes.push('orphan, from its frontmatter');
      }
    }

    const anchors = anchored.get(page);
    if (anchors !== undefined) {
      const labelled = new Set(lines.map(line => /^\(([^)]+)\)=\s*$/.exec(line)?.[1]).filter(Boolean));
      // Each heading's anchor, as Sphinx made it: a repeated one numbered from its second (`installing-1`).
      const headings: { at: number; base: string; anchor: string }[] = [];
      const counts = new Map<string, number>();
      lines.forEach((line, at) => {
        const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
        if (heading === null) return;
        const base = sphinxAnchor(headingText(heading[1] ?? ''));
        const seen = counts.get(base) ?? 0;
        counts.set(base, seen + 1);
        headings.push({ at, base, anchor: seen === 0 ? base : `${base}-${String(seen)}` });
      });
      // A heading a link names is labelled; and where its text repeats in the page, so is each of its namesakes,
      // so that none is left an anchor of mystmd's own to clash with the labels.
      const linked = new Set(headings.filter(({ anchor }) => anchors.has(anchor)).map(({ base }) => base));
      let labels = 0;
      for (const { at, base, anchor } of [...headings].reverse()) {
        const named = anchors.has(anchor) || ((counts.get(base) ?? 0) > 1 && linked.has(base));
        if (!named || labelled.has(anchor)) continue;
        lines.splice(at, 0, `(${anchor})=`);
        labelled.add(anchor);
        labels++;
      }
      if (labels > 0) changes.push(`${String(labels)} heading${labels === 1 ? '' : 's'} labelled, for links to them`);
      for (const anchor of anchors) {
        if (!labelled.has(anchor)) notes.push(`${page}: a link names #${anchor}, which no heading or label of it has`);
      }
    }

    if (changes.length === 0) continue;
    await writeFile(join(root, page), lines.join('\n'));
    done.push(`${page}: ${changes.join('; ')}`);
  }
  return { done, notes };
}
