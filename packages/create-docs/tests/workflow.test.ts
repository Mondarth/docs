import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';

import { ACTIONS, KEY_VARIABLE, NODE_VERSION_FILE, keySecretOf, workflowYaml } from '../src/templates.js';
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
    expect(workflow.on.workflow_call?.secrets).toEqual({ MONDARTH_DOCS_KEY_EMMA_EXTENSION: { required: true } });
    expect(workflow.jobs.publish?.if).toBe("github.event_name != 'pull_request'");
    expect(publish[0]?.with?.ref).toBe('${{ inputs.ref || github.ref }}');
  });

  it("builds and uploads each version given, or the package's own, with the set's key", () => {
    expect(run?.run).toContain(
      'versions="${VERSIONS:-$(pnpm exec create-docs version --dir packages/extension/docs)}"',
    );
    expect(run?.run).toContain('DOCS_VERSION="${version}"');
    expect(run?.env).toEqual({
      VERSIONS: '${{ inputs.versions }}',
      [KEY_VARIABLE]: '${{ secrets.MONDARTH_DOCS_KEY_EMMA_EXTENSION }}',
    });
  });
});

describe("a public set's key", () => {
  it('is a secret of its own, named for the set, so that a repository may hold several', () => {
    expect(keySecretOf({ product: 'emma', set: 'extension' })).toBe('MONDARTH_DOCS_KEY_EMMA_EXTENSION');
    expect(keySecretOf({ product: 'emma', set: 'module' })).toBe('MONDARTH_DOCS_KEY_EMMA_MODULE');
    expect(keySecretOf({ product: 'fvtt-catalogue', set: 'user-guide' })).toBe(
      'MONDARTH_DOCS_KEY_FVTT_CATALOGUE_USER_GUIDE',
    );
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

describe('every workflow', () => {
  it.each([
    ['public', { ...PUBLIC, title: "EMMA: the browser extension's guide" }],
    ['internal', { ...INTERNAL, title: 'EMMA: developers\' "notes"' }],
  ] as const)('is valid YAML, whatever the title holds (%s)', (_, manifest) => {
    for (const publish of ['workflow', 'self'] as const) {
      const workflow = parse(workflowYaml(layoutOf(manifest, 'docs', { publish }))) as {
        name: string;
        jobs: Record<string, { name: string }>;
      };
      expect(workflow.name).toBe(`Docs: ${manifest.title}`);
      expect(workflow.jobs.build?.name).toBe(`Build ${manifest.title}`);
    }
  });

  it.each([
    ['public', layoutOf(PUBLIC, 'packages/extension/docs')],
    ['internal', layoutOf(INTERNAL, 'docs')],
    ['self-published', layoutOf(INTERNAL, 'docs', { publish: 'self' })],
  ] as const)("runs the repository's prepare script, if it has one, before each build (%s)", (_, layout) => {
    const workflow = workflowOf(workflowYaml(layout));
    for (const job of Object.values(workflow.jobs)) {
      const steps = job.steps;
      const prepare = steps.findIndex(step => step.run === `pnpm run --if-present docs:${layout.name}:prepare`);
      // A pull request's build is its HTML; a public set's publication, its site output, for the site to render.
      const build = steps.findIndex(step => /mondarth-docs (html|site)/.test(step.run ?? ''));
      expect(prepare).toBeGreaterThan(-1);
      expect(prepare).toBeLessThan(build);
      expect(steps[prepare]?.env).toEqual({ GH_TOKEN: '${{ github.token }}' });
    }
  });

  it("publishes a public set's site output, built version by version, for docs.mondarth.com to render", () => {
    const publish = workflowOf(workflowYaml(layoutOf(PUBLIC, 'packages/extension/docs'))).jobs.publish;
    const step = publish?.steps.find(each => each.run?.includes('create-docs publish') === true);
    expect(step?.run).toContain('mondarth-docs site');
    expect(step?.run).not.toContain('mondarth-docs html');
  });

  it.each([
    ['public', layoutOf(PUBLIC, 'packages/extension/docs')],
    ['internal', layoutOf(INTERNAL, 'docs')],
    ['self-published', layoutOf(INTERNAL, 'docs', { publish: 'self' })],
  ] as const)("runs the Node.js the repository's .nvmrc names, in every job (%s)", (_, layout) => {
    const workflow = workflowOf(workflowYaml(layout));
    for (const job of Object.values(workflow.jobs)) {
      const node = job.steps.filter(step => step.uses === ACTIONS.node);
      expect(node).toHaveLength(1);
      expect(node[0]?.with).toEqual({ 'node-version-file': NODE_VERSION_FILE, cache: 'pnpm' });
    }
  });

  it.each([
    ['public', layoutOf(PUBLIC, 'packages/extension/docs')],
    ['internal', layoutOf(INTERNAL, 'docs')],
    ['self-published', layoutOf(INTERNAL, 'docs', { publish: 'self' })],
  ] as const)('builds a pull request as it is, needing no input (%s)', (_, layout) => {
    const checkout = workflowOf(workflowYaml(layout)).jobs.build?.steps[0];
    expect(checkout?.uses).toBe(ACTIONS.checkout);
    expect(checkout?.with).toBeUndefined();
  });
});

describe('an internal set its repository publishes itself', () => {
  const workflow = workflowOf(workflowYaml(layoutOf(INTERNAL, 'docs', { publish: 'self' })));

  it('builds the set on pull requests that change it, and publishes nothing', () => {
    expect(Object.keys(workflow.on)).toEqual(['pull_request']);
    expect(workflow.on.pull_request?.paths).toEqual(['docs/**', '.github/workflows/docs-emma-developer.yml']);
    expect(Object.keys(workflow.jobs)).toEqual(['build']);
    expect(workflow.jobs.build?.steps.at(-1)?.run).toContain('-f docs/compose.yaml');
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
