import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CreateDocsError } from './errors.js';
import type { Manifest } from './manifest.js';

/** A version a set may be published as: SemVer's. */
export const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** What a set documents: its version, and its name, if its file gives one. */
export interface DocumentedPackage {
  name: string | undefined;
  version: string;
}

/** The package the manifest's `version.from` names, from the repository's root. */
export async function documentedPackage(root: string, manifest: Manifest): Promise<DocumentedPackage> {
  const path = join(root, manifest.version.from);
  let value: unknown;
  try {
    value = JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    throw new CreateDocsError(`${manifest.version.from}: cannot read the version (${(error as Error).message})`);
  }
  const { name, version } = (value ?? {}) as { name?: unknown; version?: unknown };
  if (typeof version !== 'string') throw new CreateDocsError(`${manifest.version.from}: needs a "version"`);
  return { name: typeof name === 'string' ? name : undefined, version };
}

/**
 * The start of the tags the package's releases are tagged with: `<name>-v` in a monorepo, where semantic-release-monorepo
 * tags a package so, and `v` for the repository's own package.json, as semantic-release tags it.
 */
export function tagPrefixOf(from: string, name: string | undefined): string {
  if (from === 'package.json') return 'v';
  if (name === undefined) {
    throw new CreateDocsError(
      `${from} gives no "name" to tag its releases by: give the --tag-prefix its releases' tags have`,
    );
  }
  return `${name}-v`;
}

/** The version given, checked: a CreateDocsError if it is not SemVer's. */
export function checkedVersion(version: string): string {
  if (!VERSION.test(version)) throw new CreateDocsError(`"${version}" is not a version (1.2.3, 1.2.3-beta.1)`);
  return version;
}
