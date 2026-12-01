/**
 * Versions as the site takes them: SemVer's, ordered by its precedence, a pre-release never a set's latest.
 */

/** A product's or a set's name: lower-case words joined by hyphens, as create-docs and the theme check them. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A version: SemVer's, with a pre-release and build metadata when it has them. */
export const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Whether it is a pre-release, 1.0.0-beta.1, which is listed but never a set's latest. */
export function isPrerelease(version: string): boolean {
  return VERSION.exec(version)?.[4] !== undefined;
}

/** Compares two identifiers of a pre-release, as SemVer orders them: numbers below words, numbers by value. */
function compareIdentifiers(a: string, b: string): number {
  const numeric = /^\d+$/;
  if (numeric.test(a) && numeric.test(b)) return Number(a) - Number(b);
  if (numeric.test(a)) return -1;
  if (numeric.test(b)) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Orders two versions by SemVer's precedence: negative if `a` comes first. A pre-release comes before its release;
 * build metadata counts for nothing.
 */
export function compareVersions(a: string, b: string): number {
  const [, ...left] = VERSION.exec(a) ?? [];
  const [, ...right] = VERSION.exec(b) ?? [];
  for (let at = 0; at < 3; at++) {
    const difference = Number(left[at]) - Number(right[at]);
    if (difference !== 0) return difference;
  }
  const [preA, preB] = [left[3], right[3]];
  if (preA === undefined || preB === undefined) return preA === preB ? 0 : preA === undefined ? 1 : -1;
  const [partsA, partsB] = [preA.split('.'), preB.split('.')];
  for (let at = 0; at < Math.min(partsA.length, partsB.length); at++) {
    const difference = compareIdentifiers(partsA[at] ?? '', partsB[at] ?? '');
    if (difference !== 0) return difference;
  }
  return partsA.length - partsB.length;
}

/** A set's latest: its newest version without a pre-release part, or undefined if it has none. */
export function latestOf(versions: readonly string[]): string | undefined {
  return versions
    .filter(version => !isPrerelease(version))
    .sort(compareVersions)
    .at(-1);
}
