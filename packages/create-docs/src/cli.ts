#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

import { type Finding, type Gh, check, gh, setupStep } from './check.js';
import { CreateDocsError } from './errors.js';
import { migrate } from './migrate.js';
import {
  AUDIENCES,
  type Audience,
  MANIFEST,
  type Manifest,
  SLUG,
  problemsOf,
  readManifest,
  requireManifest,
} from './manifest.js';
import { SITE, publish } from './publish.js';
import { type Report, readLock, scaffold } from './scaffold.js';
import { KEY_VARIABLE, PUBLISHERS, type Publisher, type SetLayout } from './templates.js';
import { documentedPackage, tagPrefixOf } from './version.js';

const HELP = `Adds a documentation set, built with mystmd and Mondarth's theme, to the repository, or brings it up to date.
Run it from the repository's root.

  create-docs [options]          write the set in --dir, or bring it up to date
  create-docs check [--dir]      check the repository is set up to publish the set
  create-docs version [--dir]    print the version of the package the set documents
  create-docs migrate [--dir]    move a Sphinx set to mystmd, in place, then bring it up to date
  create-docs publish --dir <dir> --version <version>
                                 upload a public set's build to docs.mondarth.com (key: ${KEY_VARIABLE})

Options:
  --dir <path>           the set's folder (docs)
  --product <name>       the product it documents, as in /<product>/<set>/ (emma)
  --set <name>           the set (extension)
  --title <title>        its title
  --audience <audience>  public (docs.mondarth.com) or internal (the repository's GitHub Pages)
  --version-from <path>  the JSON file with the version it documents: a package.json, or a module.json
  --source <url>         its source, linked from its footer
  --author <name>        its author (Mondarth)
  --name <name>          its scripts' name: docs:<name>:build (the set's)
  --tag-prefix <prefix>  the start of the package's release tags, which publish a public set (<package>-v)
  --branch <branch>      the branch whose pushes publish an internal set (main)
  --publish <who>        who publishes an internal set to GitHub Pages: its workflow (workflow), or the repository
                         itself (self), whose Pages site holds more than the set; its workflow then only builds it
  --force                replace what was changed by hand in the files it generates
  --yes                  ask nothing: what is not given takes its default
  --no-check             do not check the repository's setup afterwards
`;

/** What the command line reads and writes, and where it runs: the process's own, unless a test gives others. */
export interface Io {
  cwd: string;
  env: Record<string, string | undefined>;
  out: (text: string) => void;
  /** Asks the question, offering the default; undefined when nothing may be asked. */
  ask: ((question: string, fallback: string) => Promise<string>) | undefined;
  gh: Gh;
  send?: typeof fetch;
}

/** create-docs' own version, from its package.json. */
async function toolVersion(): Promise<string> {
  const path = join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
  return (JSON.parse(await readFile(path, 'utf8')) as { version: string }).version;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/** The set's folder, as given: a path inside the repository, with forward slashes. */
function checkedDir(dir: string): string {
  const normal = posix.normalize(dir.replaceAll('\\', '/')).replace(/\/+$/, '');
  if (!/^[\w.-]+(?:\/[\w.-]+)*$/.test(normal) || normal.split('/').includes('..') || normal === '.') {
    throw new CreateDocsError(`--dir ${dir}: a folder inside the repository, such as docs or packages/extension/docs`);
  }
  return normal;
}

/** The repository's GitHub address, from its origin, to link the set's source; undefined if it has none. */
async function originUrl(cwd: string): Promise<string | undefined> {
  try {
    const { stdout } = await promisify(execFile)('git', ['remote', 'get-url', 'origin'], { cwd });
    const match = /github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/.exec(stdout.trim());
    return match === null ? undefined : `https://github.com/${match[1] ?? ''}`;
  } catch {
    return undefined;
  }
}

const OPTIONS = {
  dir: { type: 'string', default: 'docs' },
  product: { type: 'string' },
  set: { type: 'string' },
  title: { type: 'string' },
  audience: { type: 'string' },
  'version-from': { type: 'string' },
  source: { type: 'string' },
  author: { type: 'string' },
  name: { type: 'string' },
  'tag-prefix': { type: 'string' },
  branch: { type: 'string' },
  publish: { type: 'string' },
  version: { type: 'string' },
  force: { type: 'boolean', default: false },
  yes: { type: 'boolean', default: false },
  'no-check': { type: 'boolean', default: false },
  help: { type: 'boolean', short: 'h', default: false },
} as const;

type Values = ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>['values'];

/** A value from its option, else asked for, else its default; a CreateDocsError if it is required and has none. */
async function valueOf(
  io: Io,
  values: Values,
  given: string | undefined,
  question: string,
  fallback = '',
): Promise<string> {
  if (given !== undefined) return given;
  if (values.yes || io.ask === undefined) {
    if (fallback === '') throw new CreateDocsError(`${question}: give it (see --help)`);
    return fallback;
  }
  const answer = (await io.ask(question, fallback)).trim();
  return answer === '' ? fallback : answer;
}

/** The manifest of a set not yet written, from the options, and what is asked for. */
async function newManifest(io: Io, values: Values, dir: string): Promise<Manifest> {
  const product = await valueOf(io, values, values.product, 'The product it documents (as in /<product>/<set>/)');
  const set = await valueOf(io, values, values.set, 'The set', dir.split('/').at(-2) ?? '');
  const title = await valueOf(io, values, values.title, 'Its title', `${product} ${set}`);
  const audience = await valueOf(io, values, values.audience, 'Its audience: public or internal', 'public');
  const besidePackage = dir.includes('/') ? posix.join(posix.dirname(dir), 'package.json') : 'package.json';
  const fromFallback = (await exists(join(io.cwd, besidePackage))) ? besidePackage : 'package.json';
  const from = await valueOf(
    io,
    values,
    values['version-from'],
    'The JSON file with the version it documents (a package.json, or a module.json)',
    fromFallback,
  );
  const source = values.source ?? (await originUrl(io.cwd));
  const manifest = {
    product,
    set,
    title,
    audience: audience as Audience,
    ...(values.author === undefined ? {} : { author: values.author }),
    ...(source === undefined ? {} : { source }),
    version: { from },
  };
  const problems = problemsOf(manifest);
  if (!AUDIENCES.includes(manifest.audience)) problems.unshift(`--audience ${audience}: public or internal`);
  if (!SLUG.test(product) || !SLUG.test(set))
    problems.unshift('--product and --set: lower-case words joined by hyphens');
  if (problems.length > 0) throw new CreateDocsError(problems.join('; '));
  return manifest;
}

/** Who publishes the set, as given: a CreateDocsError if it is neither. */
function publisherOf(given: string): Publisher {
  if (!(PUBLISHERS as readonly string[]).includes(given)) {
    throw new CreateDocsError(`--publish ${given}: workflow, or self`);
  }
  return given as Publisher;
}

const MARKS: Record<Report['outcome'], string> = {
  created: 'created  ',
  updated: 'updated  ',
  unchanged: 'unchanged',
  kept: 'kept     ',
  edited: 'EDITED   ',
  replaced: 'replaced ',
};

function printFindings(io: Io, findings: Finding[]): void {
  for (const finding of findings) io.out(`${finding.ok ? '✓' : '✗'} ${finding.message}\n`);
}

/** Writes the set, or brings it up to date, then says what is left to do, and checks the setup. */
async function create(io: Io, values: Values): Promise<number> {
  const root = io.cwd;
  if (!(await exists(join(root, 'package.json')))) {
    throw new CreateDocsError("Run create-docs from the repository's root, where its package.json is");
  }
  const dir = checkedDir(values.dir);
  if ((await exists(join(root, dir, 'conf.py'))) && !(await exists(join(root, dir, 'myst.yml')))) {
    throw new CreateDocsError(`${dir} is a Sphinx set: \`create-docs migrate --dir ${dir}\` moves it to mystmd first`);
  }
  const lock = await readLock(root, dir);
  const existing = await readManifest(join(root, dir));
  if (existing !== undefined) io.out(`Bringing ${dir} up to date: its manifest, ${dir}/mondarth-docs.json, is kept.\n`);
  const manifest = existing ?? (await newManifest(io, values, dir));
  const documented = await documentedPackage(root, manifest);

  // The scripts' name: the set's, unless another set's scripts have it.
  const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };
  const taken = (name: string): boolean => {
    const script = packageJson.scripts?.[`docs:${name}:build`];
    return script !== undefined && !script.includes(`-f ${dir}/compose.yaml`);
  };
  const name =
    values.name ?? lock?.layout.name ?? (taken(manifest.set) ? `${manifest.product}-${manifest.set}` : manifest.set);
  if (!SLUG.test(name)) throw new CreateDocsError(`--name ${name}: lower-case words joined by hyphens`);

  const layout: SetLayout = {
    manifest,
    dir,
    name,
    // The tags that publish a public set; an internal set is published from its branch, and has none.
    tagPrefix:
      values['tag-prefix'] ??
      lock?.layout.tagPrefix ??
      (manifest.audience === 'public' ? tagPrefixOf(manifest.version.from, documented.name) : ''),
    branch: values.branch ?? lock?.layout.branch ?? 'main',
    publish: publisherOf(values.publish ?? lock?.layout.publish ?? 'workflow'),
  };
  const reports = await scaffold({ root, layout, force: values.force, toolVersion: await toolVersion() });
  for (const report of reports) io.out(`${MARKS[report.outcome]}  ${report.path}\n`);
  const edited = reports.filter(report => report.outcome === 'edited');
  for (const report of edited) io.out(`\n${report.diff ?? ''}\n`);
  if (edited.length > 0) {
    io.out(`\n${edited.length} changed by hand, and kept: what create-docs writes is above. --force replaces them.\n`);
  }

  io.out(`
Next:
  pnpm install                  install create-docs, which the set's scripts and workflow use
  pnpm docs:${name}:dev         preview the set on http://localhost:8000
  pnpm docs:${name}:build       build it, as its workflow does

To publish it, once: ${setupStep(manifest, layout.branch)}
Then \`pnpm docs:${name}:check\` checks it.
`);
  if (!values['no-check']) {
    io.out('\nChecking the setup now:\n');
    printFindings(io, await check(manifest, layout.branch, io.gh));
  }
  return edited.length > 0 ? 1 : 0;
}

/** Runs create-docs with the arguments, and returns its exit status. */
export async function main(argv: string[], io: Io): Promise<number> {
  const { values, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  const [command = 'create', ...rest] = positionals;
  if (values.help) {
    io.out(HELP);
    return 0;
  }
  if (rest.length > 0) throw new CreateDocsError(`Unexpected ${rest.join(' ')} (see --help)`);
  const folder = join(io.cwd, checkedDir(values.dir));
  switch (command) {
    case 'create':
      return create(io, values);
    case 'check': {
      const manifest = await requireManifest(folder);
      const lock = await readLock(io.cwd, checkedDir(values.dir));
      const findings = await check(manifest, values.branch ?? lock?.layout.branch ?? 'main', io.gh);
      printFindings(io, findings);
      return findings.every(finding => finding.ok) ? 0 : 1;
    }
    case 'migrate': {
      const dir = checkedDir(values.dir);
      if (!(await exists(join(io.cwd, 'package.json')))) {
        throw new CreateDocsError("Run create-docs from the repository's root, where its package.json is");
      }
      const { done, notes } = await migrate(join(io.cwd, dir));
      io.out(`Moved ${dir} from Sphinx to mystmd:\n`);
      for (const line of done) io.out(`  ✓ ${line}\n`);
      if (notes.length > 0) {
        io.out('\nTo look at:\n');
        for (const line of notes) io.out(`  ! ${line}\n`);
      }
      io.out(`\nIts generated files, for mystmd:\n`);
      return create(io, { ...values, 'no-check': true });
    }
    case 'version': {
      io.out(`${(await documentedPackage(io.cwd, await requireManifest(folder))).version}\n`);
      return 0;
    }
    case 'publish': {
      if (values.version === undefined) throw new CreateDocsError('publish: give the --version to publish as');
      const manifest = await requireManifest(folder);
      const published = await publish({
        manifest,
        output: join(folder, '_build', 'site'),
        manifestFile: join(folder, MANIFEST),
        version: values.version,
        key: io.env[KEY_VARIABLE],
        site: io.env.MONDARTH_DOCS_URL ?? SITE,
        ...(io.send === undefined ? {} : { send: io.send }),
      });
      io.out(
        `Published ${manifest.product}/${manifest.set} ${values.version}, revision ${published.revision}: ${published.url}\n`,
      );
      return 0;
    }
    default:
      throw new CreateDocsError(`Unknown command ${command} (see --help)`);
  }
}

/** The process's own: its folder and environment, the terminal to ask in, when there is one, and the GitHub CLI. */
function processIo(): Io {
  const interactive = process.stdin.isTTY && process.stdout.isTTY;
  return {
    cwd: process.cwd(),
    env: process.env,
    out: text => process.stdout.write(text),
    ask: interactive
      ? async (question, fallback) => {
          const prompt = createInterface({ input: process.stdin, output: process.stdout });
          try {
            return await prompt.question(fallback === '' ? `${question}: ` : `${question} (${fallback}): `);
          } finally {
            prompt.close();
          }
        }
      : undefined,
    gh,
  };
}

// Run as the command, not when a test imports it.
if (
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === (await import('node:fs')).realpathSync(process.argv[1])
) {
  try {
    process.exitCode = await main(process.argv.slice(2), processIo());
  } catch (error) {
    if (!(error instanceof CreateDocsError) && !(error instanceof TypeError && 'code' in error)) throw error;
    process.stderr.write(`create-docs: ${error.message}\n`);
    process.exitCode = 1;
  }
}
