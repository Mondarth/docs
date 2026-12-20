import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LOCK, PACKAGE, type Report, scaffold } from '../src/scaffold.js';
import { IMAGE_PLUGINS, IMAGE_TEMPLATE, NODE_MAJOR } from '../src/templates.js';
import { INTERNAL, PUBLIC, layoutOf, packageJsonOf, read, repository } from './fixtures.js';

const outcomes = (reports: Report[]): Record<string, string> =>
  Object.fromEntries(reports.map(report => [report.path, report.outcome]));

describe('writing a set', () => {
  it('writes its files, its scripts and create-docs as a devDependency', async () => {
    const root = await repository();
    const reports = await scaffold({
      root,
      layout: layoutOf(PUBLIC, 'packages/extension/docs'),
      force: false,
      toolVersion: '0.1.0',
    });

    expect(outcomes(reports)).toEqual({
      'packages/extension/docs/mondarth-docs.json': 'created',
      'packages/extension/docs/myst.yml': 'created',
      'packages/extension/docs/index.md': 'created',
      '.nvmrc': 'created',
      'packages/extension/docs/.gitignore': 'created',
      'packages/extension/docs/compose.yaml': 'created',
      '.github/workflows/docs-emma-extension.yml': 'created',
      'package.json#scripts.docs:extension:build': 'created',
      'package.json#scripts.docs:extension:dev': 'created',
      'package.json#scripts.docs:extension:check': 'created',
      [`package.json#devDependencies.${PACKAGE}`]: 'created',
    });
    expect(JSON.parse(await read(root, 'packages/extension/docs/mondarth-docs.json'))).toEqual(PUBLIC);
    // The Node.js the workflow runs, which the repository had not named.
    expect(await read(root, '.nvmrc')).toBe(`${NODE_MAJOR}\n`);
    const config = await read(root, 'packages/extension/docs/myst.yml');
    // The toolchain image's template and Mondarth's plugins, which its build needs; the first page, its contents.
    expect(config).toContain(`template: ${IMAGE_TEMPLATE}`);
    expect(config).toContain(`- ${IMAGE_PLUGINS}`);
    expect(config).toContain('- file: "index.md"');
    expect(config).toContain('title: "EMMA browser extension"');
    expect(await read(root, 'packages/extension/docs/index.md')).not.toContain('toctree');
    const compose = await read(root, 'packages/extension/docs/compose.yaml');
    expect(compose).toContain('ghcr.io/mondarth/myst:0');
    expect(compose).toContain("'${DOCS_RELOAD_PORT:-8001}:${DOCS_RELOAD_PORT:-8001}'");
    const packageJson = await packageJsonOf(root);
    expect(packageJson.scripts.test).toBe('vitest');
    expect(packageJson.scripts['docs:extension:build']).toContain('-f packages/extension/docs/compose.yaml');
    // The repository's own prepare script, if it has one, runs first.
    expect(packageJson.scripts['docs:extension:build']).toMatch(/^pnpm run --if-present docs:extension:prepare && /);
    expect(packageJson.scripts['docs:extension:check']).toBe('create-docs check --dir packages/extension/docs');
    expect(packageJson.devDependencies?.[PACKAGE]).toBe('^0.1.0');
    expect(await read(root, `packages/extension/docs/${LOCK}`)).toContain('"tagPrefix": "@mondarth/emma-extension-v"');
  });

  it("keeps the repository's own .nvmrc, whatever Node.js it names", async () => {
    const root = await repository();
    await writeFile(join(root, '.nvmrc'), '26\n');
    const reports = await scaffold({
      root,
      layout: layoutOf(PUBLIC, 'packages/extension/docs'),
      force: true,
      toolVersion: '0.1.0',
    });
    expect(outcomes(reports)['.nvmrc']).toBe('kept');
    expect(await read(root, '.nvmrc')).toBe('26\n');
  });

  it('keeps a second set beside the first, each with its own scripts and workflow', async () => {
    const root = await repository();
    await scaffold({ root, layout: layoutOf(PUBLIC, 'packages/extension/docs'), force: false, toolVersion: '0.1.0' });
    await scaffold({ root, layout: layoutOf(INTERNAL, 'docs'), force: false, toolVersion: '0.1.0' });

    const { scripts } = await packageJsonOf(root);
    expect(scripts['docs:extension:build']).toContain('packages/extension/docs/compose.yaml');
    expect(scripts['docs:developer:build']).toContain('-f docs/compose.yaml');
    expect(await read(root, '.github/workflows/docs-emma-extension.yml')).toContain('docs.mondarth.com');
    expect(await read(root, '.github/workflows/docs-emma-developer.yml')).toContain('github-pages');
  });

  it('changes nothing when run again', async () => {
    const root = await repository();
    const options = { root, layout: layoutOf(PUBLIC, 'docs'), force: false, toolVersion: '0.1.0' };
    await scaffold(options);
    const before = await read(root, 'package.json');
    const reports = await scaffold(options);
    expect(new Set(reports.map(report => report.outcome))).toEqual(new Set(['kept', 'unchanged']));
    expect(await read(root, 'package.json')).toBe(before);
  });

  it('never writes again what the set owns: its manifest, myst.yml and pages', async () => {
    const root = await repository();
    const options = { root, layout: layoutOf(PUBLIC, 'docs'), force: true, toolVersion: '0.1.0' };
    await scaffold(options);
    await writeFile(join(root, 'docs/myst.yml'), 'mine\n');
    await writeFile(join(root, 'docs/index.md'), '# Mine\n');
    const reports = await scaffold({ ...options, layout: layoutOf({ ...PUBLIC, title: 'Renamed' }, 'docs') });
    expect(outcomes(reports)['docs/myst.yml']).toBe('kept');
    expect(await read(root, 'docs/myst.yml')).toBe('mine\n');
    expect(await read(root, 'docs/index.md')).toBe('# Mine\n');
    expect(JSON.parse(await read(root, 'docs/mondarth-docs.json'))).toEqual(PUBLIC);
  });

  it('brings what it generated up to date, when it was not changed by hand', async () => {
    const root = await repository();
    await scaffold({ root, layout: layoutOf(INTERNAL, 'docs'), force: false, toolVersion: '0.1.0' });
    const reports = await scaffold({
      root,
      layout: layoutOf(INTERNAL, 'docs', { branch: 'release' }),
      force: false,
      toolVersion: '0.2.0',
    });
    expect(outcomes(reports)['.github/workflows/docs-emma-developer.yml']).toBe('updated');
    expect(await read(root, '.github/workflows/docs-emma-developer.yml')).toContain('branches: [release]');
  });

  it('keeps, and shows, what was changed by hand, until forced', async () => {
    const root = await repository();
    const workflow = '.github/workflows/docs-emma-developer.yml';
    await scaffold({ root, layout: layoutOf(INTERNAL, 'docs'), force: false, toolVersion: '0.1.0' });
    const edited = `${await read(root, workflow)}# mine\n`;
    await writeFile(join(root, workflow), edited);
    const { scripts } = await packageJsonOf(root);
    await writeFile(
      join(root, 'package.json'),
      JSON.stringify({ name: 'emma', version: '0.16.0', scripts: { ...scripts, 'docs:developer:dev': 'mine' } }),
    );

    const later = layoutOf(INTERNAL, 'docs', { branch: 'release' });
    const reports = await scaffold({ root, layout: later, force: false, toolVersion: '0.2.0' });
    const report = reports.find(candidate => candidate.path === workflow);
    expect(report?.outcome).toBe('edited');
    expect(report?.diff).toContain('-# mine');
    expect(report?.diff).toContain('+    branches: [release]');
    expect(await read(root, workflow)).toBe(edited);
    expect(outcomes(reports)['package.json#scripts.docs:developer:dev']).toBe('edited');
    expect((await packageJsonOf(root)).scripts['docs:developer:dev']).toBe('mine');

    // Still changed by hand the next time: what was recorded is kept.
    expect(outcomes(await scaffold({ root, layout: later, force: false, toolVersion: '0.2.0' }))[workflow]).toBe(
      'edited',
    );

    const forced = await scaffold({ root, layout: later, force: true, toolVersion: '0.2.0' });
    expect(outcomes(forced)[workflow]).toBe('replaced');
    expect(await read(root, workflow)).not.toContain('# mine');
    expect((await packageJsonOf(root)).scripts['docs:developer:dev']).toContain('mondarth-docs livehtml');
  });

  it('keeps the package.json indentation and a devDependency already there', async () => {
    const root = await repository({
      'package.json': `${JSON.stringify({ name: 'emma', version: '1.0.0', devDependencies: { [PACKAGE]: '^0.3.0' } }, null, 4)}\n`,
    });
    const reports = await scaffold({ root, layout: layoutOf(INTERNAL, 'docs'), force: false, toolVersion: '0.4.0' });
    expect(outcomes(reports)[`package.json#devDependencies.${PACKAGE}`]).toBeUndefined();
    const text = await read(root, 'package.json');
    expect(text).toContain(`\n    "devDependencies"`);
    expect((await packageJsonOf(root)).devDependencies?.[PACKAGE]).toBe('^0.3.0');
  });
});
