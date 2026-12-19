/**
 * Renditions: a revision of mystmd's site output (`r<n>/site/`), rendered by the renderer into pages in the Mondarth
 * shell (`r<n>/html-<renderer>/`), which the site serves as it serves a set's built HTML, its regions filled as it
 * serves them.
 *
 * A rendition is rendered into a folder beside it, then renamed into place: what is served is a rendition whole, or
 * none. Its theme, the stylesheet and scripts its pages link to (`assets/`), is the renderer's, kept once for all its
 * renditions (`.theme/<hash>/`), and linked to.
 */
import { randomUUID } from 'node:crypto';
import { cp, mkdir, readFile, readdir, readlink, rename, rm, stat, symlink } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';

import { revisionDir, themeRoot } from './storage.js';

import type { ShellManifest } from '@mondarth/myst-render';
import type { Renderer } from './renderer.js';
import type { Storage } from './storage.js';

/** A version's revision, by its set, version and number. */
export interface RevisionAt {
  product: string;
  set: string;
  version: string;
  number: number;
}

/** A rendition, made. */
export interface Rendered {
  /** Its folder, in the revision's, as the version's `current` link names it: `html-<renderer>`. */
  served: string;
  /** What in its pages the renderer does not fully render, each `<page>: <what>`. */
  problems: string[];
}

/** The folder a rendition by the renderer is in, within its revision's. */
export function renditionOf(renderer: Pick<Renderer, 'id'>): string {
  return `html-${renderer.id}`;
}

/**
 * The renderer's theme, kept in the storage for its renditions to link to: copied there, once, by its hash.
 * @param storage - The storage
 * @param renderer - The renderer
 * @returns The theme's folder in the storage
 */
async function keptTheme(storage: Storage, renderer: Renderer): Promise<string> {
  const kept = join(themeRoot(storage), renderer.themeHash);
  const there = await stat(kept).then(
    found => found.isDirectory(),
    () => false,
  );
  if (there) return kept;
  // Copied beside it, then renamed into place: a theme is there whole, or not at all.
  const beside = `${kept}.${randomUUID()}`;
  await mkdir(themeRoot(storage), { recursive: true });
  await cp(renderer.themeDir, beside, { recursive: true });
  try {
    await rename(beside, kept);
  } catch (error) {
    // Another rendition kept it first.
    await rm(beside, { recursive: true, force: true });
    if (
      !(await stat(kept).then(
        found => found.isDirectory(),
        () => false,
      ))
    )
      throw error;
  }
  return kept;
}

/**
 * The set's manifest, as uploaded with its site output, if it was.
 * @param source - The site output's folder
 * @returns The manifest
 */
async function manifestOf(source: string): Promise<ShellManifest | undefined> {
  try {
    return JSON.parse(await readFile(join(source, 'mondarth-docs.json'), 'utf8')) as ShellManifest;
  } catch {
    return undefined;
  }
}

/**
 * Renders a revision of mystmd's site output, into its rendition's folder, replacing one the renderer made before.
 * @param storage - The storage
 * @param renderer - The renderer
 * @param at - The revision
 * @returns The rendition
 */
export async function renderRevision(storage: Storage, renderer: Renderer, at: RevisionAt): Promise<Rendered> {
  const revision = revisionDir(storage, at);
  const source = join(revision, 'site');
  const served = renditionOf(renderer);
  const final = join(revision, served);
  const beside = join(revision, `.${served}.${randomUUID()}`);
  const { library } = renderer;
  try {
    const shell = library.mondarthShell(await manifestOf(source), at.version);
    const report = await library.renderSite(library.directorySource(source), library.directorySink(beside), shell, {
      theme: false,
    });
    const theme = await keptTheme(storage, renderer);
    await symlink(relative(beside, theme), join(beside, library.THEME_FILES));
    await rm(final, { recursive: true, force: true });
    await rename(beside, final);
    return { served, problems: report.problems.map(({ slug, what }) => `${slug}: ${what}`) };
  } catch (error) {
    await rm(beside, { recursive: true, force: true });
    throw error;
  }
}

/**
 * Removes a revision's renditions but the one served: those an earlier renderer made.
 * @param storage - The storage
 * @param at - The revision
 * @param served - The rendition served
 */
export async function removeOtherRenditions(storage: Storage, at: RevisionAt, served: string): Promise<void> {
  const revision = revisionDir(storage, at);
  for (const entry of await readdir(revision)) {
    if (entry !== served && (entry.startsWith('html-') || entry.startsWith('.html-'))) {
      await rm(join(revision, entry), { recursive: true, force: true });
    }
  }
}

/**
 * Removes the themes no rendition links to any longer: each kept while any rendition, served or not, links to it.
 * @param storage - The storage
 * @returns The themes removed, by their hash
 */
export async function removeUnusedThemes(storage: Storage): Promise<string[]> {
  const themes = themeRoot(storage);
  const kept = await readdir(themes).catch(() => [] as string[]);
  if (kept.length === 0) return [];
  const used = new Set<string>();
  const walk = async (dir: string, depth: number): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const path = join(dir, entry.name);
      if (entry.name === 'assets' && entry.isSymbolicLink()) used.add(resolve(dir, await readlink(path)));
      // product / set / version / r<n> / html-<renderer> / assets: no deeper.
      else if (entry.isDirectory() && depth < 5 && !entry.name.startsWith('.')) await walk(path, depth + 1);
    }
  };
  await walk(storage.root, 0);
  const removed: string[] = [];
  for (const hash of kept) {
    if (hash.includes('.') || used.has(join(themes, hash))) continue;
    await rm(join(themes, hash), { recursive: true, force: true });
    removed.push(hash);
  }
  return removed;
}
