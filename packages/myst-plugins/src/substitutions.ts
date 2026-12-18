/**
 * Substitutions, as MyST-parser's were (`myst_substitutions` in a Sphinx `conf.py`): each `{{ name }}` in a page written
 * as its value, which is MyST, such as `` {program}`pdt` ``, before mystmd parses the page, so that the value is parsed
 * where it lands. The values are the set's manifest's (`mondarth-docs.json`, `substitutions`).
 *
 * As MyST-parser's did, a substitution in code is left alone: in a fenced code block, a directive whose content is not
 * MyST (`{code}`, `{mermaid}`, `{raw}` and the like), or inline code; in any other directive, `{note}` or `{todo}`
 * say, it is written as its value. A name with no
 * value is left as it is written. A source map leads from the page as preprocessed back to it as written, so mystmd
 * reports what it finds where it is written.
 *
 * A preprocessor: mystmd runs it from Mondarth's fork (see types.ts); mystmd's releases ignore it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import MagicString from 'magic-string';

import type { PreprocessorSpec } from './types.ts';

/** A substitution's name, between double braces, with any spaces inside them. */
const SUBSTITUTION = /\{\{\s*([A-Za-z_][\w-]*)\s*\}\}/g;

/**
 * A fence opening or closing a fenced block: three or more backticks or tildes, indented by up to three spaces, and
 * what follows them, a code block's language or a directive's name in braces.
 */
const FENCE = /^ {0,3}(`{3,}|~{3,})\s*(.*)$/;

/** The directives whose content is not MyST, and so is left alone as code is. */
const VERBATIM = new Set(['code', 'code-block', 'sourcecode', 'code-cell', 'literalinclude', 'mermaid', 'math']);

/**
 * Whether a fenced block holds MyST, which substitutions apply in: a directive's, `{note}` say, but for those whose
 * content is code or the like (VERBATIM, and `{raw}` in any of its forms). A fence with a language, or none, is code.
 * @param info - What follows the fence
 * @returns Whether it does
 */
function holdsMyst(info: string): boolean {
  const name = /^\{([^}]+)\}/.exec(info.trim())?.[1];
  if (name === undefined) return false;
  return !VERBATIM.has(name) && name !== 'raw' && !name.startsWith('raw:');
}

/**
 * The set's substitutions: its manifest's, in the folder mystmd builds in, or none.
 * @param dir - The folder mystmd builds in
 * @returns Each substitution's value, by its name
 * @throws {Error} If the manifest's substitutions are not names with text values
 */
export function substitutionsOf(dir: string = process.cwd()): ReadonlyMap<string, string> {
  let manifest: unknown;
  try {
    manifest = JSON.parse(readFileSync(join(dir, 'mondarth-docs.json'), 'utf8'));
  } catch {
    return new Map();
  }
  const given = (manifest as { substitutions?: unknown } | null)?.substitutions;
  if (given === undefined) return new Map();
  if (typeof given !== 'object' || given === null || Array.isArray(given)) {
    throw new Error('mondarth-docs.json: "substitutions" must be an object of names and their values');
  }
  const values = new Map<string, string>();
  for (const [name, value] of Object.entries(given)) {
    if (typeof value !== 'string') throw new Error(`mondarth-docs.json: substitution "${name}" must be text`);
    values.set(name, value);
  }
  return values;
}

/**
 * The spans of a line that are inline code, which a substitution in is left alone: each run of backticks to the
 * next run of the same length.
 * @param line - The line
 * @returns Each span's start and end, within the line
 */
function inlineCodeOf(line: string): [number, number][] {
  const spans: [number, number][] = [];
  const runs = [...line.matchAll(/`+/g)];
  for (let at = 0; at < runs.length; at++) {
    const open = runs[at];
    if (open === undefined) continue;
    const close = runs.slice(at + 1).findIndex(run => run[0].length === open[0].length);
    if (close < 0) continue;
    const end = runs[at + 1 + close];
    if (end === undefined) continue;
    spans.push([open.index, end.index + end[0].length]);
    at += 1 + close;
  }
  return spans;
}

/**
 * Writes each substitution in a page as its value, but in code.
 * @param source - The page's source
 * @param values - Each substitution's value, by its name
 * @returns The page as preprocessed, with a source map back to it as written; the page as it is, with nothing to do
 */
export function substitute(
  source: string,
  values: ReadonlyMap<string, string>,
): string | { source: string; map: ReturnType<MagicString['generateMap']> } {
  if (values.size === 0 || !source.includes('{{')) return source;
  const text = new MagicString(source);
  let changed = false;
  // The fenced block substitutions are left alone in, if any, and its fence.
  let fence: string | undefined;
  // The fenced blocks holding MyST that the line is within, by their fences, innermost last.
  const open: string[] = [];
  let offset = 0;
  for (const line of source.split('\n')) {
    const start = offset;
    offset += line.length + 1;
    const [, marker, info = ''] = FENCE.exec(line) ?? [];
    // A block closes at a fence of its own character, at least as long, and nothing after it.
    const closes = (opened: string): boolean =>
      marker?.startsWith(opened.charAt(0)) === true && marker.length >= opened.length && info.trim() === '';
    if (fence !== undefined) {
      if (closes(fence)) fence = undefined;
      continue;
    }
    if (marker !== undefined) {
      const innermost = open.at(-1);
      if (innermost !== undefined && closes(innermost)) {
        open.pop();
      } else if (holdsMyst(info)) {
        open.push(marker);
      } else {
        fence = marker;
      }
      continue;
    }
    const code = inlineCodeOf(line);
    for (const match of line.matchAll(SUBSTITUTION)) {
      const value = values.get(match[1] ?? '');
      if (value === undefined) continue;
      if (code.some(([from, to]) => match.index >= from && match.index < to)) continue;
      text.overwrite(start + match.index, start + match.index + match[0].length, value);
      changed = true;
    }
  }
  return changed ? { source: text.toString(), map: text.generateMap({ hires: 'boundary' }) } : source;
}

/**
 * The substitutions preprocessor, for the set mystmd builds.
 * @param values - Each substitution's value, by its name
 * @returns The preprocessor
 */
export function substitutionsPreprocessor(values: ReadonlyMap<string, string>): PreprocessorSpec {
  return {
    name: 'mondarth-substitutions',
    doc: "Writes each {{ name }} as its value, from the set's manifest, before mystmd parses the page.",
    run: source => substitute(source, values),
  };
}
