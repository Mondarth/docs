/**
 * Tests the toolchain image as a set's build uses it: tests/image-set, copied, built (`mondarth-docs html`, `site`), a
 * broken copy refused, and previewed (`livehtml`), each in the image, as the calling user. The image is
 * MONDARTH_MYST_IMAGE, or `mondarth-myst`, as `docker build -f packages/myst-theme/Dockerfile -t mondarth-myst .` makes
 * it. Run by CI after building the image: `node packages/myst-theme/scripts/test-image.ts`.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const image = process.env.MONDARTH_MYST_IMAGE ?? 'mondarth-myst';
const fixture = join(import.meta.dirname, '..', 'tests', 'image-set');
const user = `${String(process.getuid?.() ?? 1000)}:${String(process.getgid?.() ?? 1000)}`;
const failures: string[] = [];

/**
 * Notes a check that failed, or that passed.
 * @param ok - Whether it passed
 * @param what - What it checked
 */
function check(ok: boolean, what: string): void {
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`);
  if (!ok) failures.push(what);
}

/**
 * A fresh copy of the sample set.
 * @returns Its folder
 */
function copyOfSet(): string {
  const dir = mkdtempSync(join(tmpdir(), 'mondarth-myst-'));
  cpSync(fixture, dir, { recursive: true });
  return dir;
}

/**
 * Runs a command in the image, in a set's folder.
 * @param dir - The set's folder
 * @param args - The command
 * @returns Its exit code and output
 */
function inImage(dir: string, args: string[]): { status: number; output: string } {
  const run = spawnSync(
    'docker',
    ['run', '--rm', '-u', user, '-v', `${dir}:/docs`, '-e', 'DOCS_VERSION=1.2.3', image, ...args],
    { encoding: 'utf8' },
  );
  return { status: run.status ?? 1, output: `${run.stdout}\n${run.stderr}` };
}

// mondarth-docs html: the pages, substitutions written and parsed, but not in code.
const built = copyOfSet();
try {
  const { status, output } = inImage(built, ['mondarth-docs', 'html']);
  check(status === 0, 'mondarth-docs html builds the set');
  if (status !== 0) process.stdout.write(output);
  check(output.includes('1 preprocessor'), "mystmd loads Mondarth's plugins, with their preprocessor");
  const page = (path: string): string => {
    const file = join(built, '_build', 'html', path);
    return existsSync(file) ? readFileSync(file, 'utf8') : '';
  };
  const index = page('index.html');
  check(index.includes('<strong>pdt</strong>'), 'a substitution is written as its value, and parsed: {program}');
  check(index.includes('<abbr title="Language Server Protocol">LSP</abbr>'), 'a spaced substitution too: {abbr}');
  check(index.includes('<code>{{pdt}}</code>'), 'a substitution in inline code is left alone');
  check(index.includes('{{pdt}} in a block stays as it is too'), 'a substitution in a code block is left alone');
  check(index.includes('>Install pdt.</a>'), "a substitution in a directive's MyST is written: the todo, listed");
  check(index.includes('Version 1.2.3'), 'the version built is DOCS_VERSION');
  check(page('guide/setup/index.html').includes('<strong>pdt</strong>'), 'the todo itself, substituted');
  check(page('assets/mondarth.css').includes('--mdr-'), "the theme's stylesheet is written");
} finally {
  rmSync(built, { recursive: true, force: true });
}

// mondarth-docs site: mystmd's site output, for docs.mondarth.com.
const site = copyOfSet();
try {
  const { status } = inImage(site, ['mondarth-docs', 'site']);
  check(
    status === 0 && existsSync(join(site, '_build', 'site', 'config.json')),
    'mondarth-docs site writes _build/site',
  );
} finally {
  rmSync(site, { recursive: true, force: true });
}

// A problem mystmd reports fails the build, after the whole build.
const broken = copyOfSet();
try {
  writeFileSync(join(broken, 'index.md'), `${readFileSync(join(broken, 'index.md'), 'utf8')}\n:::{nonexistent}\n:::\n`);
  const { status, output } = inImage(broken, ['mondarth-docs', 'html']);
  check(status === 1, 'a problem mystmd reports fails the build');
  check(/index\.md:\d+ unknown directive: nonexistent/.test(output), 'and is reported, at its place in the file');
  check(output.includes('the build fails'), 'and the failure is said');
  check(existsSync(join(broken, '_build', 'html', 'index.html')), 'after building the whole set');
} finally {
  rmSync(broken, { recursive: true, force: true });
}

// mondarth-docs livehtml: the preview, on the ports a set's compose file publishes.
const preview = copyOfSet();
const name = `mondarth-myst-test-${String(process.pid)}`;
try {
  const live = spawnSync(
    'docker',
    ['run', '-d', '--rm', '--name', name, '-u', user, '-v', `${preview}:/docs`, '-p', '127.0.0.1::8000', image].concat([
      'mondarth-docs',
      'livehtml',
    ]),
    { encoding: 'utf8' },
  );
  check(live.status === 0, 'mondarth-docs livehtml starts');
  const port = spawnSync('docker', ['port', name, '8000'], { encoding: 'utf8' }).stdout.trim().split(':').pop();
  let page = '';
  for (let tries = 0; tries < 60 && page === ''; tries++) {
    await new Promise(done => setTimeout(done, 1000));
    page = await fetch(`http://127.0.0.1:${port ?? ''}/guide/setup/`).then(
      response => (response.ok ? response.text() : ''),
      () => '',
    );
  }
  check(page.includes('<strong>pdt</strong>'), 'the preview serves a page, substituted');
  check(page.includes(':8001/socket'), "its pages reload from mystmd's content server, on 8001");
} finally {
  spawnSync('docker', ['stop', name]);
  rmSync(preview, { recursive: true, force: true });
}

if (failures.length > 0) {
  process.stderr.write(`\n${String(failures.length)} check${failures.length === 1 ? '' : 's'} failed.\n`);
  process.exit(1);
}
process.stdout.write('\nThe toolchain image passes.\n');
