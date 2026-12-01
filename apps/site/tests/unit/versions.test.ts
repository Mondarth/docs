import { describe, expect, it } from 'vitest';

import { compareVersions, isPrerelease, latestOf } from '../../src/lib/server/versions.js';

describe('versions', () => {
  it('are ordered by SemVer precedence, a pre-release before its release, build metadata not counting', () => {
    const ordered = [
      '0.9.0',
      '1.0.0-alpha',
      '1.0.0-alpha.1',
      '1.0.0-alpha.beta',
      '1.0.0-beta',
      '1.0.0-beta.2',
      '1.0.0-beta.11',
      '1.0.0-rc.1',
      '1.0.0',
      '1.2.0',
      '1.10.0',
      '2.0.0',
    ];
    expect([...ordered].reverse().sort(compareVersions)).toEqual(ordered);
    expect(compareVersions('1.0.0+build.1', '1.0.0+build.2')).toBe(0);
  });

  it('say which are pre-releases', () => {
    expect(isPrerelease('1.0.0-beta.1')).toBe(true);
    expect(isPrerelease('1.0.0')).toBe(false);
    expect(isPrerelease('1.0.0+build')).toBe(false);
  });

  it("give a set's latest as its newest stable version, never a pre-release", () => {
    expect(latestOf(['0.15.0', '0.16.2', '0.17.0-beta.1', '0.9.9'])).toBe('0.16.2');
    expect(latestOf(['1.0.0-rc.1'])).toBeUndefined();
    expect(latestOf([])).toBeUndefined();
  });
});

describe("the routes' matchers", () => {
  it("are the versions' own patterns, which params.ts may not import", async () => {
    const params = await import('../../src/params.js');
    const versions = await import('../../src/lib/server/versions.js');
    expect(params.SLUG.source).toBe(versions.SLUG.source);
    expect(params.VERSION.source).toBe(versions.VERSION.source);
  });
});
