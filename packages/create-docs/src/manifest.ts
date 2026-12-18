import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CreateDocsError } from './errors.js';

/** The manifest's name, in the set's folder: the theme reads it too (mondarth_sphinx_theme.configure). */
export const MANIFEST = 'mondarth-docs.json';

/** Where a set is published: `public` to docs.mondarth.com, `internal` to its repository's GitHub Pages. */
export const AUDIENCES = ['public', 'internal'] as const;
export type Audience = (typeof AUDIENCES)[number];

/** A product's or a set's name: a segment of the set's address, `/<product>/<set>/<version>/`. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A documentation set's manifest, `mondarth-docs.json`. */
export interface Manifest {
  product: string;
  set: string;
  title: string;
  audience: Audience;
  /** The set's author, in its footer's copyright; Mondarth when not given. */
  author?: string;
  /** The set's source, linked from its footer. */
  source?: string;
  /**
   * Where the version of what the set documents is: a JSON file with a `version`, from the repository's root, such as its
   * package.json, or a Foundry VTT module's module.json.
   */
  version: { from: string };
  /**
   * The set's substitutions: each `{{ name }}` in its pages written as its value, which is MyST, before mystmd parses the
   * page (Mondarth's mystmd plugins; never in code).
   */
  substitutions?: Record<string, string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What is wrong with a manifest, each field's problem said: none if it is usable. As the theme checks, and `version`. */
export function problemsOf(value: unknown): string[] {
  if (!isRecord(value)) return ['not a JSON object'];
  const problems: string[] = [];
  for (const key of ['product', 'set'] as const) {
    const slug = value[key];
    if (typeof slug !== 'string' || !SLUG.test(slug)) {
      problems.push(`"${key}" must be lower-case letters and digits, words joined by hyphens`);
    }
  }
  if (typeof value.title !== 'string' || value.title.trim() === '') problems.push('"title" must be the set\'s title');
  // It is written into the set's workflow: one line, and nothing GitHub Actions would take for an expression.
  else if (/[\r\n]/.test(value.title) || value.title.includes('${{')) {
    problems.push('"title" must be one line, without "${{"');
  }
  if (!AUDIENCES.includes(value.audience as Audience)) problems.push('"audience" must be "public" or "internal"');
  for (const key of ['author', 'source'] as const) {
    if (key in value && typeof value[key] !== 'string') problems.push(`"${key}" must be text`);
  }
  if ('substitutions' in value) {
    const substitutions = value.substitutions;
    if (!isRecord(substitutions) || Object.values(substitutions).some(text => typeof text !== 'string')) {
      problems.push('"substitutions" must be an object of names and their values, each text');
    }
  }
  const version = value.version;
  if (!isRecord(version) || typeof version.from !== 'string' || !version.from.endsWith('.json')) {
    problems.push(
      '"version" must be { "from": "<the JSON file, such as a package.json, with the version it documents>" }',
    );
  }
  return problems;
}

/** The manifest the text holds, or a CreateDocsError naming the file and what is wrong with it. */
export function parseManifest(text: string, path: string): Manifest {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new CreateDocsError(`${path}: not JSON (${(error as Error).message})`);
  }
  const problems = problemsOf(value);
  if (problems.length > 0) throw new CreateDocsError(`${path}: ${problems.join('; ')}`);
  return value as Manifest;
}

/** The manifest in the set's folder, or undefined if it has none yet. */
export async function readManifest(folder: string): Promise<Manifest | undefined> {
  const path = join(folder, MANIFEST);
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
  return parseManifest(text, path);
}

/** The manifest in the set's folder, which must have one. */
export async function requireManifest(folder: string): Promise<Manifest> {
  const manifest = await readManifest(folder);
  if (manifest === undefined) {
    throw new CreateDocsError(`${join(folder, MANIFEST)}: no manifest; run create-docs with --dir ${folder} first`);
  }
  return manifest;
}

/** The manifest as written: its fields in a fixed order, two-space indented, ending with a newline. */
export function manifestText(manifest: Manifest): string {
  const { product, set, title, audience, author, source, version, substitutions } = manifest;
  const ordered = {
    product,
    set,
    title,
    audience,
    ...(author === undefined ? {} : { author }),
    ...(source === undefined ? {} : { source }),
    version: { from: version.from },
    ...(substitutions === undefined ? {} : { substitutions }),
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}
