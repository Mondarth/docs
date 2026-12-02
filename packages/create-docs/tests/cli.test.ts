import { describe, expect, it } from 'vitest';

import { type Io, main } from '../src/cli.js';
import type { Gh } from '../src/check.js';
import { packageJsonOf, read, repository } from './fixtures.js';

const noGh: Gh = () => Promise.resolve({ ok: false, stdout: '', stderr: 'not installed' });

function ioIn(cwd: string, more: Partial<Io> = {}): Io & { text: () => string } {
  let written = '';
  return {
    cwd,
    env: {},
    out: text => {
      written += text;
    },
    ask: undefined,
    gh: noGh,
    text: () => written,
    ...more,
  };
}

const PUBLIC_SET = [
  '--dir',
  'packages/extension/docs',
  '--product',
  'emma',
  '--set',
  'extension',
  '--title',
  'EMMA browser extension',
];

describe('create-docs', () => {
  it('writes a set from its options, says what is next, and checks the setup', async () => {
    const root = await repository();
    const io = ioIn(root);
    expect(await main([...PUBLIC_SET, '--yes'], io)).toBe(0);

    const manifest = JSON.parse(await read(root, 'packages/extension/docs/mondarth-docs.json')) as object;
    expect(manifest).toEqual({
      product: 'emma',
      set: 'extension',
      title: 'EMMA browser extension',
      audience: 'public',
      version: { from: 'packages/extension/package.json' },
    });
    expect(await read(root, '.github/workflows/docs-emma-extension.yml')).toContain("'@mondarth/emma-extension-v*'");
    expect(io.text()).toContain('pnpm docs:extension:dev');
    expect(io.text()).toContain('gh secret set MONDARTH_DOCS_KEY_EMMA_EXTENSION');
    expect(io.text()).toContain('✗ The GitHub CLI is needed');
  });

  it('asks for what is not given, offering defaults', async () => {
    const root = await repository();
    const asked: string[] = [];
    const answers = ['emma', 'EMMA developer guide', 'internal', ''];
    const io = ioIn(root, {
      ask: (question, fallback) => {
        asked.push(`${question} [${fallback}]`);
        return Promise.resolve(answers.shift() ?? '');
      },
    });
    expect(await main(['--set', 'developer', '--no-check'], io)).toBe(0);
    expect(asked).toEqual([
      'The product it documents (as in /<product>/<set>/) []',
      'Its title [emma developer]',
      'Its audience: public or internal [public]',
      'The JSON file with the version it documents (a package.json, or a module.json) [package.json]',
    ]);
    const manifest = JSON.parse(await read(root, 'docs/mondarth-docs.json')) as { audience: string; version: object };
    expect(manifest.audience).toBe('internal');
    expect(manifest.version).toEqual({ from: 'package.json' });
    expect(await read(root, '.github/workflows/docs-emma-developer.yml')).toContain('branches: [main]');
  });

  it('refuses, with what is wrong, what it cannot write', async () => {
    const root = await repository();
    await expect(main(['--dir', '../elsewhere', '--yes'], ioIn(root))).rejects.toThrow(
      /a folder inside the repository/,
    );
    await expect(main(['--yes', '--set', 'x'], ioIn(root))).rejects.toThrow(/The product it documents/);
    await expect(main(['--product', 'EMMA', '--set', 'x', '--yes'], ioIn(root))).rejects.toThrow(/lower-case/);
    await expect(main([...PUBLIC_SET, '--audience', 'everyone', '--yes'], ioIn(root))).rejects.toThrow(
      /public or internal/,
    );
    await expect(main(['frobnicate'], ioIn(root))).rejects.toThrow(/Unknown command/);
  });

  it("gives a second set of the same name scripts of the product's", async () => {
    const root = await repository();
    await main([...PUBLIC_SET, '--yes', '--no-check'], ioIn(root));
    await main(
      [
        '--dir',
        'docs',
        '--product',
        'aide',
        '--set',
        'extension',
        '--version-from',
        'package.json',
        '--yes',
        '--no-check',
      ],
      ioIn(root),
    );
    const { scripts } = await packageJsonOf(root);
    expect(scripts['docs:extension:build']).toContain('packages/extension/docs');
    expect(scripts['docs:aide-extension:build']).toContain('-f docs/compose.yaml');
  });

  it("gives each public set of a repository its own key, as EMMA's extension and module, beside internal docs", async () => {
    const root = await repository({
      'packages/module/package.json': `${JSON.stringify({ name: '@mondarth/emma-module', version: '0.16.0' })}\n`,
    });
    await main([...PUBLIC_SET, '--yes', '--no-check'], ioIn(root));
    await main(
      [
        '--dir',
        'packages/module/docs',
        '--product',
        'emma',
        '--set',
        'module',
        '--title',
        'EMMA module',
        '--yes',
        '--no-check',
      ],
      ioIn(root),
    );
    await main(
      ['--dir', 'docs', '--product', 'emma', '--set', 'developer', '--audience', 'internal', '--yes', '--no-check'],
      ioIn(root),
    );

    const extension = await read(root, '.github/workflows/docs-emma-extension.yml');
    const module = await read(root, '.github/workflows/docs-emma-module.yml');
    expect(extension).toContain('secrets.MONDARTH_DOCS_KEY_EMMA_EXTENSION');
    expect(extension).toContain("'@mondarth/emma-extension-v*'");
    expect(module).toContain('secrets.MONDARTH_DOCS_KEY_EMMA_MODULE');
    expect(module).toContain("'@mondarth/emma-module-v*'");
    expect(await read(root, '.github/workflows/docs-emma-developer.yml')).not.toContain('MONDARTH_DOCS_KEY');
  });

  it('leaves an internal set to its repository to publish, when asked, and remembers it', async () => {
    const root = await repository();
    const internal = [
      '--dir',
      'docs',
      '--product',
      'emma',
      '--set',
      'developer',
      '--audience',
      'internal',
      '--no-check',
    ];
    await main([...internal, '--publish', 'self', '--yes'], ioIn(root));
    const workflow = '.github/workflows/docs-emma-developer.yml';
    expect(await read(root, workflow)).not.toContain('deploy-pages');
    // Run again without it, the set is still published by its repository.
    expect(await main(['--dir', 'docs', '--no-check'], ioIn(root))).toBe(0);
    expect(await read(root, workflow)).not.toContain('deploy-pages');
    await expect(main([...internal, '--publish', 'nobody', '--yes'], ioIn(root))).rejects.toThrow(/workflow, or self/);
  });

  it("documents a Foundry VTT module's version, from its module.json, tagged as its releases are", async () => {
    const root = await repository({
      'packages/module/module.json': `${JSON.stringify({ id: 'emma', title: 'EMMA', version: '0.16.0' })}\n`,
    });
    const module = ['--dir', 'packages/module/docs', '--product', 'emma', '--set', 'module', '--title', 'EMMA'];
    const from = ['--version-from', 'packages/module/module.json'];
    // module.json names no package to tag its releases by: the tags' start is given.
    await expect(main([...module, ...from, '--yes', '--no-check'], ioIn(root))).rejects.toThrow(/--tag-prefix/);
    expect(await main([...module, ...from, '--tag-prefix', 'v', '--yes', '--no-check'], ioIn(root))).toBe(0);
    expect(await read(root, '.github/workflows/docs-emma-module.yml')).toContain("- 'v*'");
    const io = ioIn(root);
    await main(['version', '--dir', 'packages/module/docs'], io);
    expect(io.text()).toBe('0.16.0\n');

    // An internal set, published from its branch, needs no tags: none is asked for.
    const internal = ['--dir', 'docs', '--product', 'emma', '--set', 'developer', '--audience', 'internal'];
    expect(await main([...internal, ...from, '--yes', '--no-check'], ioIn(root))).toBe(0);
  });

  it('exits 1 when it kept what was changed by hand', async () => {
    const root = await repository();
    await main([...PUBLIC_SET, '--yes', '--no-check'], ioIn(root));
    const { writeFile } = await import('node:fs/promises');
    await writeFile(`${root}/packages/extension/docs/compose.yaml`, 'mine\n');
    const io = ioIn(root);
    expect(await main(['--dir', 'packages/extension/docs', '--tag-prefix', 'v', '--no-check'], io)).toBe(1);
    expect(io.text()).toContain('EDITED');
    expect(io.text()).toContain('--force replaces them');
  });

  it('prints the version of the package the set documents', async () => {
    const root = await repository();
    await main([...PUBLIC_SET, '--yes', '--no-check'], ioIn(root));
    const io = ioIn(root);
    expect(await main(['version', '--dir', 'packages/extension/docs'], io)).toBe(0);
    expect(io.text()).toBe('0.16.2\n');
  });

  it('checks the setup, exiting 1 until it is right', async () => {
    const root = await repository();
    await main([...PUBLIC_SET, '--yes', '--no-check'], ioIn(root));
    const ready: Gh = args =>
      Promise.resolve({
        ok: true,
        stdout: args[0] === 'secret' ? 'MONDARTH_DOCS_KEY_EMMA_EXTENSION' : 'Mondarth/EMMA',
        stderr: '',
      });
    expect(await main(['check', '--dir', 'packages/extension/docs'], ioIn(root))).toBe(1);
    expect(await main(['check', '--dir', 'packages/extension/docs'], ioIn(root, { gh: ready }))).toBe(0);
  });

  it('publishes with the key from the environment, to the site it names', async () => {
    const root = await repository();
    await main([...PUBLIC_SET, '--yes', '--no-check'], ioIn(root));
    const { mkdir, writeFile } = await import('node:fs/promises');
    await mkdir(`${root}/packages/extension/docs/_build/html`, { recursive: true });
    await writeFile(`${root}/packages/extension/docs/_build/html/index.html`, '<h1>EMMA</h1>');
    const sent: string[] = [];
    const send = ((url: string) => {
      sent.push(url);
      return Promise.resolve(
        Response.json({ revision: 1, url: 'https://docs.example/emma/extension/1.0.0/' }, { status: 201 }),
      );
    }) as typeof fetch;
    const io = ioIn(root, { env: { MONDARTH_DOCS_KEY: 'k', MONDARTH_DOCS_URL: 'https://docs.example' }, send });
    expect(await main(['publish', '--dir', 'packages/extension/docs', '--version', '1.0.0'], io)).toBe(0);
    expect(sent).toEqual(['https://docs.example/api/v1/sets/emma/extension/versions/1.0.0']);
    expect(io.text()).toContain('revision 1');
    await expect(main(['publish', '--dir', 'packages/extension/docs'], io)).rejects.toThrow(/--version/);
  });
});
