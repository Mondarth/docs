/**
 * Tries a documentation set with mystmd and this template, before it moves from Sphinx:
 *
 *     pnpm --filter @mondarth/myst-theme try <set folder> [--build] [--host <address>] [--port <port>]
 *
 * The set is copied into a scratch folder (`<tmp>/mondarth-docs-try/<parent>-<folder>`, cleared each time), so nothing in it
 * changes. A set without a myst.yml is given one: its contents from its folders (`myst init --write-toc`), this
 * template, Mondarth's plugins, and its pages' folders kept. Its conf.py's substitutions (`{{pdt}}`) are written in
 * place, as the toolchain's preprocessor will. Then mystmd previews it (`myst start`, on http://localhost:3000), or,
 * with `--build`, builds it (`myst build --html`, into the copy's `_build/html`).
 *
 * The preview answers on localhost alone, unless `--host` says where else: `--host 0.0.0.0`, for a browser outside the
 * container or machine it runs in. `--port` moves it from 3000; its content server, which the pages' reload listens
 * to, is on the port 1000 above.
 *
 * The renderer and the plugins are built first where they are not. What the copy shows is the set as it is now: edit
 * the set, and try it again.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseDocument } from 'yaml';

const template = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packages = resolve(template, '..');
const myst = join(template, 'node_modules', '.bin', 'myst');
const plugins = join(packages, 'myst-plugins', 'dist', 'mondarth.mjs');
const renderer = join(packages, 'myst-render', 'dist', 'index.js');

const USAGE =
  'Usage: pnpm --filter @mondarth/myst-theme try <set folder> [--build] [--host <address>] [--port <port>]\n';
const args = process.argv.slice(2);
const options = new Map<string, string>();
const positional: string[] = [];
for (let at = 0; at < args.length; at++) {
  const arg = args[at] ?? '';
  const [name, inline] = arg.split('=', 2) as [string, string | undefined];
  if (name === '--host' || name === '--port') {
    const value = inline ?? args[++at];
    if (value === undefined || value === '') {
      process.stderr.write(`${name} needs a value\n${USAGE}`);
      process.exit(2);
    }
    options.set(name, value);
  } else if (arg === '--build') options.set(arg, '');
  else if (arg.startsWith('--')) {
    process.stderr.write(`Unknown option ${arg}\n${USAGE}`);
    process.exit(2);
  } else positional.push(arg);
}
const build = options.has('--build');
const host = options.get('--host');
const port = Number(options.get('--port') ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 64535) {
  process.stderr.write(`--port must be a port number\n${USAGE}`);
  process.exit(2);
}
const given = positional[0];
if (given === undefined || positional.length > 1) {
  process.stderr.write(USAGE);
  process.exit(2);
}
// pnpm runs this in the package's folder: a relative folder is the one it was named from.
const set = resolve(process.env.INIT_CWD ?? process.cwd(), given);
if (!existsSync(set) || !statSync(set).isDirectory()) {
  process.stderr.write(`${set}: not a folder\n`);
  process.exit(2);
}

/**
 * Runs a command, stopping if it fails.
 * @param command - The command
 * @param argv - Its arguments
 * @param cwd - Where it runs
 * @param env - Its environment's additions
 */
function run(command: string, argv: string[], cwd: string, env: Record<string, string> = {}): void {
  const result = spawnSync(command, argv, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

for (const [dist, name] of [
  [renderer, '@mondarth/myst-render'],
  [plugins, '@mondarth/myst-plugins'],
] as const) {
  if (!existsSync(dist)) run('pnpm', ['--filter', name, 'build'], packages);
}

// The copy: the set's sources, not what Sphinx built or ran with.
// Named for the set's folder and the one holding it: many sets are a repository's `docs`.
const copy = join(tmpdir(), 'mondarth-docs-try', `${basename(dirname(set))}-${basename(set)}`);
rmSync(copy, { recursive: true, force: true });
mkdirSync(copy, { recursive: true });
const LEFT_OUT = new Set(['_build', 'node_modules', '__pycache__', 'Dockerfile', 'Makefile', 'compose.yaml']);
cpSync(set, copy, {
  recursive: true,
  filter: source => !LEFT_OUT.has(basename(source)) && !source.endsWith('.py'),
});

// The substitutions in conf.py's myst_substitutions, written in place in every page.
const conf = join(set, 'conf.py');
const block = existsSync(conf)
  ? /myst_substitutions\s*=\s*\{([\s\S]*?)\n\}/.exec(readFileSync(conf, 'utf8'))?.[1]
  : undefined;
const substitutions = [...(block ?? '').matchAll(/['"]([\w-]+)['"]\s*:\s*(['"])(.*?)\2/g)].map(
  ([, name, , value]): [string, string] => [name ?? '', value ?? ''],
);
if (substitutions.length > 0) {
  const pages = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() ? pages(join(dir, entry.name)) : entry.name.endsWith('.md') ? [join(dir, entry.name)] : [],
    );
  for (const page of pages(copy)) {
    let text = readFileSync(page, 'utf8');
    for (const [name, value] of substitutions)
      text = text.replaceAll(new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}`, 'g'), value);
    writeFileSync(page, text);
  }
  process.stdout.write(`Wrote in place: ${substitutions.map(([name]) => `{{${name}}}`).join(', ')}\n`);
}

// A myst.yml, for a set without one; and in any set's, this template and Mondarth's plugins (`myst build` takes no
// template but its myst.yml's).
const config = join(copy, 'myst.yml');
const made = !existsSync(config);
if (made) run(myst, ['init', '--write-toc'], copy);
const document = parseDocument(readFileSync(config, 'utf8'));
if (made) {
  const manifest = join(copy, 'mondarth-docs.json');
  const title = existsSync(manifest)
    ? (JSON.parse(readFileSync(manifest, 'utf8')) as { title?: string }).title
    : undefined;
  if (title !== undefined) document.setIn(['project', 'title'], title);
  document.setIn(['site', 'options', 'folders'], true);
}
const named = (document.toJS() as { project?: { plugins?: unknown } } | null)?.project?.plugins;
const listed: unknown[] = Array.isArray(named) ? named : [];
document.setIn(['project', 'plugins'], [...listed.filter(path => !String(path).endsWith('mondarth.mjs')), plugins]);
document.setIn(['site', 'template'], template);
writeFileSync(config, document.toString());

process.stdout.write(`Trying ${set}, copied to ${copy}\n`);
// mystmd answers on localhost alone unless told to keep HOST (--keep-host), for its content server and the template's.
const preview = [
  'start',
  '--port',
  String(port),
  '--server-port',
  String(port + 1000),
  ...(host === undefined ? [] : ['--keep-host']),
];
run(myst, build ? ['build', '--html'] : preview, copy, {
  MONDARTH_DOCS_DIR: copy,
  ...(host !== undefined && { HOST: host }),
});
if (build) process.stdout.write(`Built into ${join(copy, '_build', 'html')}\n`);
