import { describe, expect, it } from 'vitest';

import { type Gh, check, setupStep } from '../src/check.js';
import { INTERNAL, PUBLIC } from './fixtures.js';

/** A GitHub CLI that answers each command, by its arguments' start, as given; anything else fails. */
function ghAnswering(answers: Record<string, string | false>): Gh {
  return args => {
    const key = Object.keys(answers).find(start => args.join(' ').startsWith(start));
    const answer = key === undefined ? false : answers[key];
    return Promise.resolve(
      answer === false || answer === undefined
        ? { ok: false, stdout: '', stderr: 'HTTP 404' }
        : { ok: true, stdout: answer, stderr: '' },
    );
  };
}

const signedIn = { 'auth status': 'Logged in', 'repo view': 'Mondarth/EMMA' };

describe('checking a set is ready to publish', () => {
  it('needs the GitHub CLI, signed in', async () => {
    const [finding] = await check(PUBLIC, 'main', ghAnswering({}));
    expect(finding?.ok).toBe(false);
    expect(finding?.message).toContain('gh auth login');
  });

  it("finds a public set's upload key among the secrets, or says it is missing", async () => {
    const present = await check(
      PUBLIC,
      'main',
      ghAnswering({ ...signedIn, 'secret list': 'OTHER\nMONDARTH_DOCS_KEY_EMMA_EXTENSION' }),
    );
    expect(present).toEqual([{ ok: true, message: 'The upload key is set (MONDARTH_DOCS_KEY_EMMA_EXTENSION)' }]);
    // Another set's key, or the one name every set once shared, is not this set's.
    const missing = await check(
      PUBLIC,
      'main',
      ghAnswering({ ...signedIn, 'secret list': 'MONDARTH_DOCS_KEY\nMONDARTH_DOCS_KEY_EMMA_MODULE' }),
    );
    expect(missing[0]?.ok).toBe(false);
  });

  it("needs an internal set's Pages built by GitHub Actions", async () => {
    const off = await check(INTERNAL, 'main', ghAnswering(signedIn));
    expect(off).toEqual([{ ok: false, message: expect.stringContaining('GitHub Actions') as string }]);
    const legacy = await check(
      INTERNAL,
      'main',
      ghAnswering({ ...signedIn, 'api repos/Mondarth/EMMA/pages': 'legacy' }),
    );
    expect(legacy[0]?.ok).toBe(false);
  });

  it('needs the github-pages environment to allow the branch that publishes it', async () => {
    const pages = { ...signedIn, 'api repos/Mondarth/EMMA/pages': 'workflow' };
    const custom = { ...pages, 'api repos/Mondarth/EMMA/environments/github-pages --jq': 'false\ttrue' };

    const refused = await check(
      INTERNAL,
      'main',
      ghAnswering({ ...custom, 'api repos/Mondarth/EMMA/environments/github-pages/deployment-branch-policies': 'dev' }),
    );
    expect(refused.at(-1)).toEqual({ ok: false, message: expect.stringContaining('does not allow main') as string });

    const allowed = await check(
      INTERNAL,
      'main',
      ghAnswering({
        ...custom,
        'api repos/Mondarth/EMMA/environments/github-pages/deployment-branch-policies': 'dev\nma*',
      }),
    );
    expect(allowed.every(finding => finding.ok)).toBe(true);

    const open = await check(
      INTERNAL,
      'main',
      ghAnswering({ ...pages, 'api repos/Mondarth/EMMA/environments/github-pages --jq': 'false\tfalse' }),
    );
    expect(open.every(finding => finding.ok)).toBe(true);

    const unmade = await check(INTERNAL, 'main', ghAnswering(pages));
    expect(unmade.every(finding => finding.ok)).toBe(true);
  });

  it('says the one step each audience needs', () => {
    expect(setupStep(PUBLIC, 'main')).toContain('gh secret set MONDARTH_DOCS_KEY_EMMA_EXTENSION');
    expect(setupStep(INTERNAL, 'release')).toContain('make sure release may deploy');
  });
});
