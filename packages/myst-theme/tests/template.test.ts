import { spawn, spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseDocument } from 'yaml';

/**
 * The template as mystmd uses it: the renderer's fixture, copied, given this template and Mondarth's plugins, built
 * (`myst build --html`) and previewed (`myst start`). `pnpm test` builds the renderer and the plugins first.
 */
const template = resolve(import.meta.dirname, '..');
const packages = resolve(template, '..');
const myst = join(template, 'node_modules', '.bin', 'myst');

let set: string;

beforeAll(async () => {
  set = await mkdtemp(join(tmpdir(), 'mondarth-theme-'));
  await cp(join(packages, 'myst-render', 'tests', 'fixture'), set, {
    recursive: true,
    filter: source => !source.includes('_build') && !source.endsWith('build.ts'),
  });
  const config = parseDocument(await readFile(join(set, 'myst.yml'), 'utf8'));
  config.setIn(['project', 'plugins'], [join(packages, 'myst-plugins', 'dist', 'mondarth.mjs')]);
  config.setIn(['site', 'template'], template);
  await writeFile(join(set, 'myst.yml'), config.toString());
  await writeFile(
    join(set, 'mondarth-docs.json'),
    JSON.stringify({ title: 'Fixture docs', audience: 'public', source: 'https://github.com/Mondarth/docs' }),
  );
  // Something the renderer does not handle, for it to report.
  await writeFile(
    join(set, 'reference', 'images.md'),
    `${await readFile(join(set, 'reference', 'images.md'), 'utf8')}\n$$x^2$$\n`,
  );
});

afterAll(async () => {
  await rm(set, { recursive: true, force: true });
});

describe('myst build --html', () => {
  let log: string;
  let html: (path: string) => Promise<string>;

  beforeAll(() => {
    const built = spawnSync(myst, ['build', '--html'], {
      cwd: set,
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1', DOCS_VERSION: '1.2.3', MONDARTH_DOCS_DIR: set },
    });
    log = `${built.stdout}\n${built.stderr}`;
    expect(built.status, log).toBe(0);
    html = path => readFile(join(set, '_build', 'html', path), 'utf8');
  }, 180_000);

  it('writes every page, at its folder, with the search page and the theme', async () => {
    for (const path of [
      'index.html',
      'guide/writing/index.html',
      'reference/glossary/index.html',
      'search/index.html',
    ]) {
      expect(await html(path)).toMatch(/^<!doctype html>/);
    }
    expect(await html('assets/mondarth.css')).toContain('--mdr-');
    expect(await html('myst.search.json')).toContain('"records"');
  });

  it("frames the pages from the set's manifest and the version built", async () => {
    const page = await html('guide/writing/index.html');
    expect(page).toContain('Version 1.2.3');
    expect(page).toContain('href="https://github.com/Mondarth/docs"');
    // A public set: the way to sign in, in the region docs.mondarth.com fills in.
    expect(page).toMatch(/<!--mdr:account--><a [^>]*href="https:\/\/accounts\.mondarth\.com\/"/);
  });

  it("renders the plugins' content, with no script needed to read it", async () => {
    const page = await html('guide/writing/index.html');
    expect(page).toContain('<strong>pdt</strong>');
    expect(page).not.toMatch(/<script(?![^>]*src="[^"]*assets\/mondarth\.js")/);
  });

  it('reports what it does not fully render, as a warning', () => {
    expect(log).toMatch(/⚠️ +reference\.images: inlineMath|⚠️ +reference\.images: math/u);
  });
});

describe('myst start', () => {
  it('serves each page as it is now, with the script that reloads it when the content changes', async () => {
    const port = 3200 + Math.floor(Math.random() * 500);
    const preview = spawn(myst, ['start', '--port', String(port), '--server-port', String(port + 1000)], {
      cwd: set,
      env: { ...process.env, NO_COLOR: '1', MONDARTH_DOCS_DIR: set },
      detached: true,
      stdio: 'ignore',
    });
    try {
      let page = '';
      for (let tries = 0; tries < 90 && page === ''; tries++) {
        await new Promise(done => setTimeout(done, 1000));
        page = await fetch(`http://localhost:${String(port)}/guide/writing/`).then(
          response => (response.ok ? response.text() : ''),
          () => '',
        );
      }
      expect(page).toContain('<h1>Writing</h1>');
      expect(page).toContain(`ws://\${location.hostname}:${String(port + 1000)}/socket`);
      expect((await fetch(`http://localhost:${String(port)}/nowhere/`)).status).toBe(404);
    } finally {
      if (preview.pid !== undefined) process.kill(-preview.pid);
    }
  }, 180_000);
});
