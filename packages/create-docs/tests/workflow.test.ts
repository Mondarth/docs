import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';

import { ACTIONS, KEY_SECRET, workflowYaml } from '../src/templates.js';
import { INTERNAL, PUBLIC, layoutOf } from './fixtures.js';

interface Step {
  id?: string;
  if?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
}
interface Workflow {
  on: Record<
    string,
    {
      tags?: string[];
      branches?: string[];
      paths?: string[];
      inputs?: Record<string, unknown>;
      secrets?: Record<string, unknown>;
    }
  >;
  jobs: Record<
    string,
    { if?: string; environment?: { name: string }; permissions?: Record<string, string>; steps: Step[] }
  >;
}

const workflowOf = (text: string): Workflow => parse(text) as Workflow;

describe("a public set's workflow", () => {
  const workflow = workflowOf(workflowYaml(layoutOf(PUBLIC, 'packages/extension/docs')));
  const publish = workflow.jobs.publish?.steps ?? [];
  const run = publish.find(step => step.run?.includes('create-docs publish') === true);

  it('builds the set on a pull request that changes it', () => {
    expect(workflow.on.pull_request?.paths).toContain('packages/extension/docs/**');
    expect(workflow.jobs.build?.if).toBe("github.event_name == 'pull_request'");
    expect(workflow.jobs.build?.steps.at(-1)?.run).toContain('mondarth-docs html');
  });

  it("publishes at the package's release tag, when called, and by hand, given versions and a ref", () => {
    expect(workflow.on.push?.tags).toEqual(['@mondarth/emma-extension-v*']);
    expect(Object.keys(workflow.on.workflow_dispatch?.inputs ?? {})).toEqual(['versions', 'ref']);
    expect(Object.keys(workflow.on.workflow_call?.inputs ?? {})).toEqual(['versions', 'ref']);
    expect(workflow.on.workflow_call?.secrets).toHaveProperty(KEY_SECRET);
    expect(workflow.jobs.publish?.if).toBe("github.event_name != 'pull_request'");
    expect(publish[0]?.with?.ref).toBe('${{ inputs.ref || github.ref }}');
  });

  it("builds and uploads each version given, or the package's own, with the set's key", () => {
    expect(run?.run).toContain(
      'versions="${VERSIONS:-$(pnpm exec create-docs version --dir packages/extension/docs)}"',
    );
    expect(run?.run).toContain('DOCS_VERSION="${version}"');
    expect(run?.env).toEqual({ VERSIONS: '${{ inputs.versions }}', [KEY_SECRET]: `\${{ secrets.${KEY_SECRET} }}` });
  });
});

describe("an internal set's workflow", () => {
  const workflow = workflowOf(workflowYaml(layoutOf(INTERNAL, 'docs')));
  const publish = workflow.jobs.publish;
  const steps = publish?.steps ?? [];

  it('publishes, current alone, at a push to its branch that changes it or its package, and by hand', () => {
    expect(workflow.on.push?.branches).toEqual(['main']);
    expect(workflow.on.push?.tags).toBeUndefined();
    expect(workflow.on.push?.paths).toEqual(['docs/**', 'package.json', '.github/workflows/docs-emma-developer.yml']);
    expect(Object.keys(workflow.on.workflow_dispatch?.inputs ?? {})).toEqual(['ref']);
  });

  it('deploys to GitHub Pages, waiting for its artifact, and once more after a failure', () => {
    expect(publish?.environment?.name).toBe('github-pages');
    expect(publish?.permissions).toMatchObject({ pages: 'write', 'id-token': 'write', actions: 'read' });
    const deploys = steps.filter(step => step.uses?.startsWith('actions/deploy-pages@') === true);
    expect(deploys.map(step => step.id)).toEqual(['deployment', 'retry']);
    expect(deploys[1]?.if).toBe("steps.deployment.outcome == 'failure'");
    const wait = steps.findIndex(step => step.run?.includes('artifacts?name=') === true);
    expect(wait).toBeGreaterThan(-1);
    expect(wait).toBeLessThan(steps.findIndex(step => step.id === 'deployment'));
  });
});

describe('the actions the workflows use', () => {
  // This repository's own workflows, which Dependabot keeps up to date: the generated workflow uses the same.
  const root = join(import.meta.dirname, '..', '..', '..');
  const pinned = new Map<string, string>();
  for (const folder of [
    '.github/workflows',
    ...readdirSync(join(root, '.github/actions')).map(name => `.github/actions/${name}`),
  ]) {
    for (const file of readdirSync(join(root, folder)).filter(name => /\.ya?ml$/.test(name))) {
      for (const match of readFileSync(join(root, folder, file), 'utf8').matchAll(
        /uses: ([\w./-]+)@(\S+)(?: (# \S+))?/g,
      )) {
        pinned.set(match[1] ?? '', `${match[2] ?? ''}${match[3] === undefined ? '' : ` ${match[3]}`}`);
      }
    }
  }

  it.each(Object.entries(ACTIONS))('%s is pinned as this repository pins it', (_, action) => {
    const [name = '', ...version] = action.split('@');
    expect(pinned.get(name), `${name} is not used by this repository's workflows`).toBeDefined();
    expect(version.join('@')).toBe(pinned.get(name));
  });
});
