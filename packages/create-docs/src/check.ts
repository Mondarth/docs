import { execFile } from 'node:child_process';

import type { Manifest } from './manifest.js';
import { keySecretOf } from './templates.js';

/**
 * Checks that a set's repository is set up to publish it: the one step each audience needs, which only its
 * maintainer can take on GitHub. An internal set needs GitHub Pages, built by GitHub Actions, and its github-pages
 * environment open to the branch that publishes it; a public set needs its upload key, as a secret. Checked with the
 * GitHub CLI, as its user.
 */

/** The GitHub CLI: runs it with the arguments, and says whether it succeeded, and what it wrote. */
export type Gh = (args: string[]) => Promise<{ ok: boolean; stdout: string; stderr: string }>;

/** The GitHub CLI on this machine. */
export const gh: Gh = args =>
  new Promise(resolve => {
    execFile('gh', args, { encoding: 'utf8' }, (error, stdout, stderr) => {
      resolve({ ok: error === null, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });

/** One thing the check looked at: whether it is right, and, if not, what to do. */
export interface Finding {
  ok: boolean;
  message: string;
}

/** What the set's repository still needs, by audience: what create-docs prints when it has written a set. */
export function setupStep(manifest: Manifest, branch: string): string {
  return manifest.audience === 'internal'
    ? `In the repository's Settings > Pages, set Source to GitHub Actions. Then, in Settings > Environments >` +
        ` github-pages > Deployment branches and tags, make sure ${branch} may deploy.`
    : `Add the upload key for ${manifest.product}/${manifest.set} on docs.mondarth.com as the repository secret` +
        ` ${keySecretOf(manifest)}: \`gh secret set ${keySecretOf(manifest)}\`, and paste the key.`;
}

/** Whether the branch is one a deployment branch policy's name, a branch name or a pattern of `*`s, allows. */
function allows(pattern: string, branch: string): boolean {
  const expression = pattern
    .split('*')
    .map(part => part.replaceAll(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${expression}$`).test(branch);
}

async function checkPages(run: Gh, repo: string, branch: string): Promise<Finding[]> {
  const pages = await run(['api', `repos/${repo}/pages`, '--jq', '.build_type']);
  if (!pages.ok) {
    return [{ ok: false, message: `GitHub Pages is off: Settings > Pages > Source: GitHub Actions` }];
  }
  if (pages.stdout !== 'workflow') {
    return [
      {
        ok: false,
        message: `GitHub Pages is built from a branch: Settings > Pages > Source must be GitHub Actions`,
      },
    ];
  }
  const findings: Finding[] = [{ ok: true, message: 'GitHub Pages is built by GitHub Actions' }];

  // The environment GitHub makes as Pages is turned on, which allows the default branch alone.
  const environment = await run([
    'api',
    `repos/${repo}/environments/github-pages`,
    '--jq',
    '.deployment_branch_policy // {} | [.protected_branches // false, .custom_branch_policies // false] | @tsv',
  ]);
  if (!environment.ok) {
    findings.push({ ok: true, message: 'The github-pages environment is made at the first deployment' });
    return findings;
  }
  const [protectedOnly, custom] = environment.stdout.split('\t');
  if (custom === 'true') {
    const policies = await run([
      'api',
      `repos/${repo}/environments/github-pages/deployment-branch-policies`,
      '--jq',
      '.branch_policies[] | select(.type == "branch") | .name',
    ]);
    const names = policies.stdout.split('\n').filter(name => name !== '');
    findings.push(
      names.some(name => allows(name, branch))
        ? { ok: true, message: `The github-pages environment allows ${branch}` }
        : {
            ok: false,
            message:
              `The github-pages environment does not allow ${branch}: add it in Settings > Environments >` +
              ` github-pages > Deployment branches and tags`,
          },
    );
  } else if (protectedOnly === 'true') {
    findings.push({
      ok: true,
      message: `The github-pages environment allows protected branches: ${branch} must be one`,
    });
  } else {
    findings.push({ ok: true, message: 'The github-pages environment allows every branch' });
  }
  return findings;
}

async function checkKey(run: Gh, repo: string, secret: string): Promise<Finding[]> {
  const secrets = await run(['secret', 'list', '--repo', repo, '--json', 'name', '--jq', '.[].name']);
  if (!secrets.ok) {
    return [
      { ok: false, message: `Cannot list the repository's secrets: ${secrets.stderr || 'gh secret list failed'}` },
    ];
  }
  return secrets.stdout.split('\n').includes(secret)
    ? [{ ok: true, message: `The upload key is set (${secret})` }]
    : [{ ok: false, message: `The upload key is not set: ${secret} is not among the repository's secrets` }];
}

/** Checks the set's repository is set up to publish it, as its audience requires. */
export async function check(manifest: Manifest, branch: string, run: Gh = gh): Promise<Finding[]> {
  const auth = await run(['auth', 'status']);
  if (!auth.ok) {
    return [
      {
        ok: false,
        message:
          'The GitHub CLI is needed to check, logged in: install it (https://cli.github.com), run `gh auth login`',
      },
    ];
  }
  const repo = await run(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']);
  if (!repo.ok || repo.stdout === '') {
    return [{ ok: false, message: 'This is not a GitHub repository the GitHub CLI knows: push it to GitHub first' }];
  }
  return manifest.audience === 'internal'
    ? checkPages(run, repo.stdout, branch)
    : checkKey(run, repo.stdout, keySecretOf(manifest));
}
