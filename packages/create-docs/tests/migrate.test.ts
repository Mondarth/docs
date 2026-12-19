import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { type Io, main } from '../src/cli.js';
import type { Gh } from '../src/check.js';
import { glossaryAsMyst, migrate, sphinxAnchor, substitutionsOfConf } from '../src/migrate.js';
import { IMAGE_PLUGINS, IMAGE_TEMPLATE } from '../src/templates.js';
import { read, repository } from './fixtures.js';

const MANIFEST = `${JSON.stringify(
  {
    product: 'pdt',
    set: 'docs',
    title: 'pdt',
    audience: 'internal',
    version: { from: 'package.json' },
  },
  null,
  2,
)}\n`;

const CONF = `from mondarth_sphinx_theme import configure

configure(globals())

myst_substitutions = {
    'pdt': '{program}\`pdt\`',
    "LSP": "{abbr}\`LSP (Language Server Protocol)\`",
}
html_theme = 'furo'
`;

/** A Sphinx set, in a repository, laid out as the sets are. */
const SPHINX: Record<string, string> = {
  'docs/mondarth-docs.json': MANIFEST,
  'docs/conf.py': CONF,
  'docs/index.md': `# pdt

Start with {doc}\`the guide <user/index>\`, or {doc}\`/glossary\`.

\`\`\`{toctree}
:maxdepth: 2
:caption: For users

user/index
\`\`\`

\`\`\`{toctree}
:hidden:
:caption: For developers

The developer guide <developer/index>
\`\`\`

\`\`\`{toctree}
glossary
https://mondarth.com
\`\`\`
`,
  'docs/user/index.md': `# Users

\`\`\`{toctree}
:glob:

commands*
\`\`\`
`,
  'docs/user/commands-b.md':
    '# B\n\nSee [the first section](commands-a.md#the-first-section) and [Installing](#installing).\n\n## Installing\n\nOnce.\n\n## Installing\n\nTwice.\n',
  'docs/user/commands-a.md': '# A\n\n## The first section\n\n## addons.mozilla.org\n\nText.\n',
  'docs/developer/index.md': `---
orphan: true
---
# Developers

See [Mozilla](../user/commands-a.md#addonsmozillaorg) and [nowhere](../user/commands-a.md#nowhere).

\`\`\`{mermaid}
:align: center
:caption: How it flows
:name: flow

graph LR; a-->b
\`\`\`
`,
  'docs/glossary.md': `# Glossary

\`\`\`{glossary}
Continuous Integration
CI
  Every change built and tested as it lands.

Set
  One body of documentation.
\`\`\`
`,
  'docs/moved.md': `# Moved

\`\`\`{raw} html
<meta http-equiv="refresh" content="0; url=https://docs.mondarth.com/pdt/docs/latest/">
\`\`\`
`,
  'docs/_static/logo.png': 'png',
};

const noGh: Gh = () => Promise.resolve({ ok: false, stdout: '', stderr: 'not installed' });

describe('migrate', () => {
  it('writes the contents from the toctrees: captions as headings over their pages, each page’s own under it', async () => {
    const root = await repository(SPHINX);
    await migrate(join(root, 'docs'));
    const config = await read(root, 'docs/myst.yml');
    expect(config).toContain(`template: ${IMAGE_TEMPLATE}`);
    expect(config).toContain(`- ${IMAGE_PLUGINS}`);
    const toc = config.slice(config.indexOf('  toc:'), config.indexOf('site:'));
    expect(toc).toBe(
      [
        '  toc:',
        '    - file: "index.md"',
        '    - title: "For users"',
        '      children:',
        '        - file: "user/index.md"',
        '          children:',
        '            - file: "user/commands-a.md"',
        '            - file: "user/commands-b.md"',
        '    - title: "For developers"',
        '      children:',
        '        - file: "developer/index.md"',
        '          title: "The developer guide"',
        '    - file: "glossary.md"',
        '    - url: "https://mondarth.com"',
        '',
      ].join('\n'),
    );
  });

  it('removes the toctrees, and rewrites {doc} roles as links', async () => {
    const root = await repository(SPHINX);
    await migrate(join(root, 'docs'));
    const index = await read(root, 'docs/index.md');
    expect(index).not.toContain('toctree');
    expect(index).toContain('Start with [the guide](user/index.md), or [](glossary.md).');
    expect(await read(root, 'docs/user/index.md')).toBe('# Users\n');
  });

  it("moves conf.py's substitutions into the manifest, removes conf.py, and says what else it set", async () => {
    const root = await repository(SPHINX);
    const { notes } = await migrate(join(root, 'docs'));
    expect(JSON.parse(await read(root, 'docs/mondarth-docs.json'))).toMatchObject({
      substitutions: { pdt: '{program}`pdt`', LSP: '{abbr}`LSP (Language Server Protocol)`' },
    });
    expect(existsSync(join(root, 'docs/conf.py'))).toBe(false);
    expect(notes.some(note => note.includes("html_theme = 'furo'"))).toBe(true);
    expect(notes.some(note => note.startsWith('_static/'))).toBe(true);
  });

  it("writes Sphinx's glossary as MyST's, a synonym pointing to its term", async () => {
    const root = await repository(SPHINX);
    await migrate(join(root, 'docs'));
    expect(await read(root, 'docs/glossary.md')).toContain(
      [
        '```{glossary}',
        'Continuous Integration',
        ': Every change built and tested as it lands.',
        '',
        'CI',
        ': See {term}`Continuous Integration`.',
        '',
        'Set',
        ': One body of documentation.',
        '```',
      ].join('\n'),
    );
  });

  it('writes a raw HTML redirect as {redirect}', async () => {
    const root = await repository(SPHINX);
    await migrate(join(root, 'docs'));
    expect(await read(root, 'docs/moved.md')).toBe(
      '# Moved\n\n```{redirect} https://docs.mondarth.com/pdt/docs/latest/\n```\n',
    );
  });

  it('labels the headings links name by anchor, as Sphinx made them, repeated ones numbered; and says what it cannot find', async () => {
    const root = await repository(SPHINX);
    const { notes } = await migrate(join(root, 'docs'));
    const a = await read(root, 'docs/user/commands-a.md');
    expect(a).toContain('(the-first-section)=\n## The first section');
    expect(a).toContain('(addonsmozillaorg)=\n## addons.mozilla.org');
    // Both Installing headings, so that neither clashes with the other's label.
    expect(await read(root, 'docs/user/commands-b.md')).toContain(
      '(installing)=\n## Installing\n\nOnce.\n\n(installing-1)=\n## Installing',
    );
    expect(notes).toContain('user/commands-a.md: a link names #nowhere, which no heading or label of it has');
  });

  it("drops orphan from a page's frontmatter, and writes a captioned diagram as a figure", async () => {
    const root = await repository(SPHINX);
    await migrate(join(root, 'docs'));
    const developer = await read(root, 'docs/developer/index.md');
    expect(developer.startsWith('# Developers')).toBe(true);
    expect(developer).toContain(
      [':::{figure}', ':label: flow', '```{mermaid}', '', 'graph LR; a-->b', '```', '', 'How it flows', ':::'].join(
        '\n',
      ),
    );
  });

  it('labels a heading whatever page links to it, before or after it in the set', async () => {
    const root = await repository({
      'docs/mondarth-docs.json': MANIFEST,
      'docs/conf.py': CONF,
      'docs/index.md': '# Home\n\n```{toctree}\na\nb\n```\n',
      'docs/a.md': '# A\n\nSee [B, there](b.md#over-there).\n\n## Here\n',
      'docs/b.md': '# B\n\nSee [A, here](a.md#here).\n\n## Over there\n',
    });
    const { done, notes } = await migrate(join(root, 'docs'));
    expect(await read(root, 'docs/b.md')).toContain('(over-there)=\n## Over there');
    expect(await read(root, 'docs/a.md')).toContain('(here)=\n## Here');
    expect(done).toContain('b.md: 1 heading labelled, for links to them');
    expect(done).toContain('a.md: 1 heading labelled, for links to them');
    expect(notes.filter(note => note.includes('which no heading'))).toEqual([]);
  });

  it('notes a page in no toctree', async () => {
    const root = await repository({ ...SPHINX, 'docs/stray.md': '# Stray\n' });
    const { notes } = await migrate(join(root, 'docs'));
    expect(notes).toContain("stray.md is in no toctree: add it to myst.yml's contents, or leave it out");
  });

  it('notes what conf.py set that mystmd does not take, but not its docstring, over lines or not', async () => {
    const docstring = '"""Sphinx configuration: its manifest, and the\ntheme\'s settings, beside the Storybooks."""\n';
    const root = await repository({ ...SPHINX, 'docs/conf.py': `${docstring}${CONF}html_logo = "logo.png"\n` });
    const { notes } = await migrate(join(root, 'docs'));
    expect(notes.filter(note => note.startsWith('conf.py set'))).toEqual([
      'conf.py set what mystmd does not take, and is gone: html_theme = \'furo\' | html_logo = "logo.png"',
    ]);
  });

  it('lists an orphan no toctree lists as hidden, as mystmd builds only the pages its contents list', async () => {
    const old =
      '---\norphan: true\n---\n\n# Moved\n\n```{raw} html\n<meta http-equiv="refresh" content="0; url=glossary.html">\n```\n';
    const root = await repository({ ...SPHINX, 'docs/user/old.md': old });
    const { done, notes } = await migrate(join(root, 'docs'));
    const config = await read(root, 'docs/myst.yml');
    expect(config).toContain(['    - file: "user/old.md"', '      hidden: true', 'site:'].join('\n'));
    expect(done[0]).toMatch(/, and 1 orphan, hidden$/);
    expect(notes.filter(note => note.includes('old.md'))).toEqual([]);
    expect(await read(root, 'docs/user/old.md')).not.toContain('orphan');
  });

  it('refuses a set that is no Sphinx set, or is mystmd’s already', async () => {
    const root = await repository({ 'docs/mondarth-docs.json': MANIFEST, 'docs/index.md': '# x\n' });
    await expect(migrate(join(root, 'docs'))).rejects.toThrow(/no conf.py/);
    const mystmd = await repository({ ...SPHINX, 'docs/myst.yml': 'version: 1\n' });
    await expect(migrate(join(mystmd, 'docs'))).rejects.toThrow(/has a myst.yml already/);
  });
});

describe('the pieces', () => {
  it('makes anchors as MyST-parser made them for Sphinx', () => {
    expect(sphinxAnchor('Signing in')).toBe('signing-in');
    expect(sphinxAnchor('Submitting the extension to addons.mozilla.org')).toBe(
      'submitting-the-extension-to-addonsmozillaorg',
    );
    expect(sphinxAnchor('  The CLI’s flags  ')).toBe('the-clis-flags');
  });

  it("leaves a glossary that is MyST's already as it is", () => {
    expect(glossaryAsMyst(['Term', ': Its definition.'])).toEqual(['Term', ': Its definition.']);
  });

  it('reads substitutions, and says when some could not be', () => {
    expect(substitutionsOfConf(CONF)).toEqual({
      values: { pdt: '{program}`pdt`', LSP: '{abbr}`LSP (Language Server Protocol)`' },
      complete: true,
    });
    expect(substitutionsOfConf("myst_substitutions = {\n    'a': 'x',\n    'b': f'{y}',\n}\n")?.complete).toBe(false);
    expect(substitutionsOfConf('html_theme = "furo"\n')).toBeUndefined();
  });
});

describe('create-docs migrate', () => {
  const ioIn = (cwd: string): Io & { text: () => string } => {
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
    };
  };

  it('refuses to bring a Sphinx set up to date, until it is migrated', async () => {
    const root = await repository(SPHINX);
    await expect(main(['--dir', 'docs', '--yes', '--no-check'], ioIn(root))).rejects.toThrow(
      /docs is a Sphinx set: `create-docs migrate --dir docs` moves it to mystmd first/,
    );
  });

  it('migrates the set, says what it did and what to look at, then writes its generated files for mystmd', async () => {
    const root = await repository(SPHINX);
    const io = ioIn(root);
    expect(await main(['migrate', '--dir', 'docs'], io)).toBe(0);
    expect(io.text()).toContain('Moved docs from Sphinx to mystmd:');
    expect(io.text()).toContain('To look at:');
    expect(await readFile(join(root, 'docs/compose.yaml'), 'utf8')).toContain('ghcr.io/mondarth/myst:0');
    expect(existsSync(join(root, '.github/workflows/docs-pdt-docs.yml'))).toBe(true);
  });
});
