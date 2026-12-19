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
 * The pages are read in order, a few ahead of the one being rewritten and written a few behind it, so the file
 * system's waits overlap with the work; each is rewritten as it is read, and a page another links to by anchor, read
 * before that link was, is read once more, for its heading's label. What it holds at once is the largest page, the contents'
 * toctrees, and the anchors links name: not the set, however large.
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

const LEFT_OUT = new Set(['_build', 'node_modules', '_templates', '.git']);

/**
 * The fence a line starts with, if any: three or more backticks, tildes or colons, indented by up to three spaces, and
 * what follows it. Read with string methods: it is asked of every line of every page.
 * @param line - The line
 * @returns The fence and what follows it
 */
function fenceOf(line: string): { fence: string; rest: string } | undefined {
  let at = 0;
  while (at < 3 && line[at] === ' ') at++;
  const char = line[at];
  if (char !== '`' && char !== '~' && char !== ':') return undefined;
  let end = at;
  while (line[end] === char) end++;
  return end - at < 3 ? undefined : { fence: line.slice(at, end), rest: line.slice(end) };
}

/**
 * Whether a text is one character, repeated.
 * @param text - The text
 * @param char - The character
 * @returns Whether it is
 */
function isRunOf(text: string, char: string): boolean {
  for (const each of text) if (each !== char) return false;
  return text.length > 0;
}

/**
 * Whether a text is a name: letters, digits, `_` and `-`.
 * @param text - The text
 * @returns Whether it is
 */
function isName(text: string): boolean {
  if (text === '') return false;
  for (const each of text) {
    const code = each.charCodeAt(0);
    const letter = (code >= 97 && code <= 122) || (code >= 65 && code <= 90) || (code >= 48 && code <= 57);
    if (!letter && each !== '_' && each !== '-') return false;
  }
  return true;
}

/**
 * A directive's option line (`:key: value`), if the line is one.
 * @param line - The line
 * @returns Its key and value
 */
function optionOf(line: string): [string, string] | undefined {
  const text = line.trimStart();
  if (!text.startsWith(':')) return undefined;
  const close = text.indexOf(':', 1);
  const key = text.slice(1, close);
  return close > 1 && isName(key) ? [key, text.slice(close + 1).trim()] : undefined;
}

/**
 * The fenced directive blocks of a page with a name: backtick, tilde or colon fences.
 * @param lines - The page's lines
 * @param name - The directive's name
 * @returns Each block
 */
function blocksOf(lines: readonly string[], name: string): Block[] {
  const blocks: Block[] = [];
  const opening = `{${name}}`;
  for (let at = 0; at < lines.length; at++) {
    const open = fenceOf(lines[at] ?? '');
    if (!open?.rest.startsWith(opening)) continue;
    const char = open.fence.charAt(0);
    let end = at + 1;
    while (end < lines.length) {
      const close = (lines[end] ?? '').trim();
      if (close.length >= open.fence.length && isRunOf(close, char)) break;
      end++;
    }
    const content = lines.slice(at + 1, end);
    const options = new Map<string, string>();
    let body = 0;
    for (let option = optionOf(content[0] ?? ''); option !== undefined; option = optionOf(content[body] ?? '')) {
      options.set(option[0], option[1]);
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
  // In order, so that every run reads them in the same order, and reads again the same ones.
  const entries = (await readdir(join(root, dir), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const entry of entries) {
    if (LEFT_OUT.has(entry.name) || entry.name.startsWith('.')) continue;
    const path = dir === '' ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) for (const page of await pagesOf(root, path)) pages.add(page);
    else if (entry.name.endsWith('.md')) pages.add(path);
  }
  return pages;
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
    const page = candidate.endsWith('.md') || candidate.endsWith('.ipynb');
    if (pages.has(candidate) || (page && existsSync(join(root, candidate)))) return candidate;
  }
  return undefined;
}

/**
 * A toctree's entry: its title, if given (`Title <target>`), and what it names.
 * @param line - The entry
 * @returns Its title and target
 */
function entryOf(line: string): { title?: string; target: string } {
  if (!line.endsWith('>')) return { target: line };
  const open = line.lastIndexOf('<');
  const title = line.slice(0, Math.max(open, 0)).trimEnd();
  const target = line.slice(open + 1, -1);
  return open <= 0 || title === '' || target === '' ? { target: line } : { title, target };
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
      if (target.startsWith('https://') || target.startsWith('http://')) {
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
  // Most headings are plain words: each replacement only where there is something for it.
  let text = heading;
  if (text.includes('](')) text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  if (text.includes('}`')) text = text.replace(/\{[\w:-]+\}`([^`]*)`/g, '$1');
  if (text.includes('`') || text.includes('*') || text.includes('_')) text = text.replace(/[`*_]/g, '');
  return text;
}

/**
 * A line's label (`(name)=`), if it is one.
 * @param line - The line
 * @returns The label
 */
function labelOf(line: string): string | undefined {
  if (!line.startsWith('(')) return undefined;
  const text = line.trimEnd();
  const label = text.slice(1, -2);
  return text.endsWith(')=') && label !== '' && !label.includes(')') ? label : undefined;
}

/**
 * A heading's text, if the line is a heading: up to six `#`s, then a space, its closing `#`s aside.
 * @param line - The line
 * @returns Its text
 */
function headingOf(line: string): string | undefined {
  if (!line.startsWith('#')) return undefined;
  let level = 0;
  while (line[level] === '#') level++;
  if (level > 6 || (line[level] !== ' ' && line[level] !== '\t')) return undefined;
  const text = line.slice(level).trim();
  let end = text.length;
  while (end > 0 && text[end - 1] === '#') end--;
  return text.slice(0, end).trimEnd();
}

/**
 * The links of a line that name an anchor (`[text](page.md#anchor)`, `[text](#anchor)`): each one's page, blank for
 * the line's own, and anchor. Read with string methods: it is asked of every line of every page.
 * @param line - The line
 * @returns Each link's page and anchor
 */
function anchorLinksOf(line: string): readonly { target: string; anchor: string }[] {
  // Most lines have no link: no list made for them.
  if (!line.includes('](')) return NO_LINKS;
  const links: { target: string; anchor: string }[] = [];
  for (let from = line.indexOf(']('); from >= 0;) {
    const close = line.indexOf(')', from + 2);
    if (close < 0) break;
    const inside = line.slice(from + 2, close);
    const hash = inside.indexOf('#');
    const target = inside.slice(0, Math.max(hash, 0));
    const anchor = inside.slice(hash + 1);
    const spaced = inside.includes(' ') || inside.includes('\t');
    if (hash >= 0 && anchor !== '' && !spaced) {
      links.push({ target, anchor });
      from = line.indexOf('](', close + 1);
    } else {
      from = line.indexOf('](', from + 1);
    }
  }
  return links;
}

const NO_LINKS: readonly { target: string; anchor: string }[] = [];

/** How many pages are read ahead of the one being rewritten, and written behind it, at once: I/O overlapped, bounded. */
const WINDOW = 16;

/**
 * Each page's text, in order, read ahead of the one being rewritten, up to WINDOW at a time: the file system's waits
 * overlapped with the work, and no more than WINDOW pages held.
 * @param root - The set's folder
 * @param pages - The pages, in the order to read them
 * @yields Each page and its text
 */
async function* readAhead(root: string, pages: Iterable<string>): AsyncGenerator<[string, string]> {
  const pending: [string, Promise<string>][] = [];
  const iterator = pages[Symbol.iterator]();
  const fill = (): void => {
    while (pending.length < WINDOW) {
      const next = iterator.next();
      if (next.done === true) return;
      pending.push([next.value, readFile(join(root, next.value), 'utf8')]);
    }
  };
  fill();
  for (let head = pending.shift(); head !== undefined; head = pending.shift()) {
    const text = await head[1];
    fill();
    yield [head[0], text];
  }
}

/** Writes pages behind the one being rewritten, up to WINDOW at a time, the rest waiting for one to finish. */
class Writer {
  readonly #pending = new Set<Promise<void>>();

  /**
   * Writes a page, once fewer than WINDOW are being written.
   * @param path - The page's path
   * @param text - Its text
   */
  async write(path: string, text: string): Promise<void> {
    while (this.#pending.size >= WINDOW) await Promise.race(this.#pending);
    const written = writeFile(path, text).finally(() => this.#pending.delete(written));
    this.#pending.add(written);
  }

  /** Waits for every page written to be written. */
  async settle(): Promise<void> {
    await Promise.all(this.#pending);
  }
}

/**
 * Whether a link's target has a scheme (`https:`, `mailto:`): lower-case letters, then a colon.
 * @param target - The target
 * @returns Whether it has
 */
function hasScheme(target: string): boolean {
  const colon = target.indexOf(':');
  if (colon <= 0) return false;
  for (let at = 0; at < colon; at++) {
    const code = target.charCodeAt(at);
    if (code < 97 || code > 122) return false;
  }
  return true;
}

/**
 * Labels the headings of a page that links name by anchor, as Sphinx made them (`(anchor)=`): a repeated heading's
 * anchor numbered from its second (`installing-1`), and, where a linked heading's text repeats in the page, each of its
 * namesakes too, so that none is left an anchor of mystmd's own to clash with the labels.
 * @param lines - The page's lines, labelled in place
 * @param anchors - The anchors links name on the page
 * @returns How many headings were labelled, and every label the page then has
 */
function labelHeadings(lines: string[], anchors: ReadonlySet<string>): { labels: number; labelled: Set<string> } {
  const labelled = new Set<string>();
  for (const line of lines) {
    const label = labelOf(line);
    if (label !== undefined) labelled.add(label);
  }
  if (anchors.size === 0) return { labels: 0, labelled };
  const headings: { at: number; base: string; anchor: string }[] = [];
  const counts = new Map<string, number>();
  lines.forEach((line, at) => {
    const heading = headingOf(line);
    if (heading === undefined) return;
    const base = sphinxAnchor(headingText(heading));
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    headings.push({ at, base, anchor: seen === 0 ? base : `${base}-${String(seen)}` });
  });
  const linked = new Set(headings.filter(({ anchor }) => anchors.has(anchor)).map(({ base }) => base));
  let labels = 0;
  for (const { at, base, anchor } of [...headings].reverse()) {
    const named = anchors.has(anchor) || ((counts.get(base) ?? 0) > 1 && linked.has(base));
    if (!named || labelled.has(anchor)) continue;
    lines.splice(at, 0, `(${anchor})=`);
    labelled.add(anchor);
    labels++;
  }
  return { labels, labelled };
}

/**
 * Rewrites a Sphinx glossary's content as MyST's: each entry's terms, the first with the definition, any others its
 * synonyms, defined as pointing to it.
 * @param body - The glossary's content
 * @returns It, as MyST's, or as it is, where it is MyST's already
 */
export function glossaryAsMyst(body: readonly string[]): string[] {
  const myst = (line: string): boolean => {
    const text = line.trimStart();
    return text.startsWith(': ') || text.startsWith(':\t');
  };
  if (body.some(myst)) return [...body];
  const out: string[] = [];
  const entries: { terms: string[]; definition: string[] }[] = [];
  let current: { terms: string[]; definition: string[] } | undefined;
  for (const line of body) {
    if (line.trim() === '') {
      if (current !== undefined && current.definition.length > 0) current = undefined;
      else if (current !== undefined) current.definition.push('');
      continue;
    }
    if (line.startsWith(' ') || line.startsWith('\t')) {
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
  // Each page, read once and rewritten as it is read: what is the page's own (its toctrees, kept for the contents and
  // removed; its {doc} roles, glossaries, redirect, frontmatter, diagrams), and labels on the headings that links name,
  // its own links and those of the pages read before it. A page a later page's link names, read before that link was,
  // is left to label afterwards: the only page read again.
  const toctreesOf = new Map<string, Block[]>();
  const orphans = new Set<string>();
  const anchored = new Map<string, Set<string>>();
  const labelledOf = new Map<string, Set<string>>();
  const revisit = new Set<string>();
  const writer = new Writer();
  for await (const [page, text] of readAhead(root, pages)) {
    const changes: string[] = [];
    let lines = text.split('\n');
    if (lines.slice(0, 20).some(line => line.startsWith('orphan:') && line.slice(7).trim() === 'true')) {
      orphans.add(page);
    }
    for (const line of lines) {
      for (const { target, anchor } of anchorLinksOf(line)) {
        if (hasScheme(target)) continue;
        const on = target === '' ? page : pageNamed(page, target, pages, root);
        if (on === undefined) continue;
        const name = decodeURIComponent(anchor);
        if (!anchored.has(on)) anchored.set(on, new Set());
        anchored.get(on)?.add(name);
        if (on !== page && labelledOf.has(on) && labelledOf.get(on)?.has(name) !== true) revisit.add(on);
      }
    }

    const toctrees = blocksOf(lines, 'toctree');
    if (toctrees.length > 0) toctreesOf.set(page, toctrees);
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
      !line.includes('{doc}`')
        ? line
        : line.replace(/\{doc\}`([^`]+)`/g, (whole, inner: string) => {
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

    // A rare line: matched only where it may be.
    const refresh = lines.findIndex(
      line => (line.includes('equiv') || line.includes('EQUIV')) && /<meta\s+http-equiv=["']refresh["']/i.test(line),
    );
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

    const { labels, labelled } = labelHeadings(lines, anchored.get(page) ?? new Set());
    labelledOf.set(page, labelled);
    if (labels > 0) changes.push(`${String(labels)} heading${labels === 1 ? '' : 's'} labelled, for links to them`);

    if (changes.length === 0) continue;
    await writer.write(join(root, page), lines.join('\n'));
    done.push(`${page}: ${changes.join('; ')}`);
  }
  // Every page written before any is read again.
  await writer.settle();

  // The pages read before a link to them: labelled now, each read once more.
  for await (const [page, text] of readAhead(root, revisit)) {
    const lines = text.split('\n');
    const { labels, labelled } = labelHeadings(lines, anchored.get(page) ?? new Set());
    labelledOf.set(page, labelled);
    if (labels === 0) continue;
    await writer.write(join(root, page), lines.join('\n'));
    done.push(`${page}: ${String(labels)} heading${labels === 1 ? '' : 's'} labelled, for links from pages after it`);
  }
  await writer.settle();
  for (const [page, anchors] of anchored) {
    for (const anchor of anchors) {
      if (labelledOf.get(page)?.has(anchor) !== true) {
        notes.push(`${page}: a link names #${anchor}, which no heading or label of it has`);
      }
    }
  }

  // The contents, from the toctrees.
  const seen = new Set(['index.md']);
  const toc: TocEntry[] = [{ file: 'index.md' }, ...contentsUnder('index.md', toctreesOf, pages, root, seen, notes)];
  for (const page of [...pages].filter(each => !seen.has(each))) {
    notes.push(
      `${page} is in no toctree${orphans.has(page) ? ' (an orphan)' : ''}: add it to myst.yml's contents, or leave it out`,
    );
  }
  await writeFile(join(root, 'myst.yml'), mystYml(manifest, toc));
  done.unshift(`myst.yml: the contents of ${String(seen.size)} pages, from the toctrees`);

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

  return { done, notes };
}
