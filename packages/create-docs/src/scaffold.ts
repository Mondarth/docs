import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

import { MANIFEST, manifestText } from './manifest.js';
import {
  composeYaml,
  gitignore,
  indexMd,
  mystYml,
  NODE_MAJOR,
  NODE_VERSION_FILE,
  scriptsOf,
  type SetLayout,
  workflowPath,
  workflowYaml,
} from './templates.js';

/**
 * Writes a set, or brings it up to date. A set owns its manifest, myst.yml and first page: written once, never again.
 * What is generated (its compose.yaml and .gitignore, its workflow, its package.json scripts) is written again each
 * run; the lock file records what was written, so that a change made by hand is told from create-docs' own, kept, and
 * shown, unless `force` replaces it.
 */

/** The lock file, in the set's folder: what create-docs last wrote there, and how the set is laid out. */
export const LOCK = '.create-docs-lock.json';

/** The package create-docs is, as a repository's devDependencies name it. */
export const PACKAGE = '@mondarth/create-docs';

/** The lock file's content. */
export interface Lock {
  /** The create-docs that wrote it. */
  version: string;
  layout: Pick<SetLayout, 'name' | 'tagPrefix' | 'branch'> & Partial<Pick<SetLayout, 'publish'>>;
  /** Each generated file, from the repository's root, and the SHA-256 of what was written. */
  files: Record<string, string>;
  /** Each generated script, and what it was. */
  scripts: Record<string, string>;
}

/** What became of a file, or a script: `kept`, a set's own, there already; `edited`, changed by hand, so left. */
export type Outcome = 'created' | 'updated' | 'unchanged' | 'kept' | 'edited' | 'replaced';

/** What became of one of the set's files, or scripts. */
export interface Report {
  /** The file, from the repository's root, or `package.json#scripts.<name>`. */
  path: string;
  outcome: Outcome;
  /** For an `edited` file: how what is there differs from what create-docs would write. */
  diff?: string;
}

/** The set to write, into which repository, by which create-docs. */
export interface ScaffoldOptions {
  /** The repository's root, where its package.json is. */
  root: string;
  layout: SetLayout;
  /** Replace what was changed by hand. */
  force: boolean;
  /** create-docs' own version, recorded in the lock, and the devDependency's range. */
  toolVersion: string;
}

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

async function readText(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

async function write(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

/** The set's lock, if create-docs has written it before. */
export async function readLock(root: string, dir: string): Promise<Lock | undefined> {
  const text = await readText(join(root, dir, LOCK));
  return text === undefined ? undefined : (JSON.parse(text) as Lock);
}

/** How what is there differs from what would be written, as git shows it, or a line saying they differ. */
async function diffOf(path: string, current: string, next: string): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'create-docs-'));
  try {
    await writeFile(join(folder, 'current'), current);
    await writeFile(join(folder, 'next'), next);
    await promisify(execFile)('git', ['diff', '--no-index', '--no-color', 'current', 'next'], { cwd: folder });
    return '';
  } catch (error) {
    // git diff exits 1 when the files differ, and writes the difference.
    const { stdout } = error as { stdout?: string };
    return stdout !== undefined && stdout !== ''
      ? stdout.replaceAll('a/current', `a/${path}`).replaceAll('b/next', `b/${path}`)
      : `${path} differs from what create-docs writes`;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** What becomes of a generated text: written, unless it was changed by hand since create-docs last wrote it. */
function outcomeOf(current: string | undefined, next: string, recorded: string | undefined, force: boolean): Outcome {
  if (current === undefined) return 'created';
  if (current === next) return 'unchanged';
  if (recorded !== undefined && sha256(current) === recorded) return 'updated';
  return force ? 'replaced' : 'edited';
}

const WRITES: ReadonlySet<Outcome> = new Set(['created', 'updated', 'replaced']);

/** Writes the set, or brings it up to date, and says what became of each of its files and scripts. */
export async function scaffold({ root, layout, force, toolVersion }: ScaffoldOptions): Promise<Report[]> {
  const { manifest, dir } = layout;
  const lock = await readLock(root, dir);
  const reports: Report[] = [];
  const next: Lock = {
    version: toolVersion,
    layout: { name: layout.name, tagPrefix: layout.tagPrefix, branch: layout.branch, publish: layout.publish },
    files: {},
    scripts: {},
  };

  // The set's own, and the repository's: written once. The repository's `.nvmrc`, which the workflow reads, is its own:
  // written only where it has none.
  const owned: [string, string][] = [
    [join(dir, MANIFEST), manifestText(manifest)],
    [join(dir, 'myst.yml'), mystYml(manifest)],
    [join(dir, 'index.md'), indexMd(manifest)],
    [NODE_VERSION_FILE, `${NODE_MAJOR}\n`],
  ];
  for (const [path, text] of owned) {
    if ((await readText(join(root, path))) === undefined) {
      await write(join(root, path), text);
      reports.push({ path, outcome: 'created' });
    } else {
      reports.push({ path, outcome: 'kept' });
    }
  }

  // Generated: written again, unless changed by hand.
  const generated: [string, string][] = [
    [join(dir, '.gitignore'), gitignore(layout)],
    [join(dir, 'compose.yaml'), composeYaml(layout)],
    [workflowPath(manifest), workflowYaml(layout)],
  ];
  for (const [path, text] of generated) {
    const current = await readText(join(root, path));
    const outcome = outcomeOf(current, text, lock?.files[path], force);
    if (WRITES.has(outcome)) await write(join(root, path), text);
    // A file changed by hand keeps what was recorded, so that the next run still knows it was.
    const recorded = outcome === 'edited' ? lock?.files[path] : sha256(text);
    if (recorded !== undefined) next.files[path] = recorded;
    reports.push(
      outcome === 'edited' && current !== undefined
        ? { path, outcome, diff: await diffOf(path, current, text) }
        : { path, outcome },
    );
  }

  // The scripts, and create-docs itself, in the repository's package.json.
  const packagePath = join(root, 'package.json');
  const packageText = (await readText(packagePath)) ?? '{}\n';
  const indent = /^([ \t]+)"/m.exec(packageText)?.[1] ?? '  ';
  const packageJson = JSON.parse(packageText) as Record<string, unknown>;
  const scripts = { ...((packageJson.scripts as Record<string, string> | undefined) ?? {}) };
  for (const [name, command] of Object.entries(scriptsOf(layout))) {
    const current = scripts[name];
    const recorded = lock?.scripts[name];
    const outcome = outcomeOf(current, command, recorded === undefined ? undefined : sha256(recorded), force);
    if (WRITES.has(outcome)) scripts[name] = command;
    const kept = outcome === 'edited' ? recorded : command;
    if (kept !== undefined) next.scripts[name] = kept;
    const path = `package.json#scripts.${name}`;
    reports.push(
      outcome === 'edited' && current !== undefined
        ? { path, outcome, diff: `- ${current}\n+ ${command}` }
        : { path, outcome },
    );
  }
  packageJson.scripts = scripts;
  const dependencies = (packageJson.dependencies ?? {}) as Record<string, string>;
  const devDependencies = { ...((packageJson.devDependencies as Record<string, string> | undefined) ?? {}) };
  if (dependencies[PACKAGE] === undefined && devDependencies[PACKAGE] === undefined) {
    devDependencies[PACKAGE] = `^${toolVersion}`;
    packageJson.devDependencies = Object.fromEntries(
      Object.entries(devDependencies).sort(([a], [b]) => a.localeCompare(b)),
    );
    reports.push({ path: `package.json#devDependencies.${PACKAGE}`, outcome: 'created' });
  }
  const nextPackageText = `${JSON.stringify(packageJson, null, indent)}\n`;
  if (nextPackageText !== packageText) await write(packagePath, nextPackageText);

  await write(join(root, dir, LOCK), `${JSON.stringify(next, null, 2)}\n`);
  return reports;
}
