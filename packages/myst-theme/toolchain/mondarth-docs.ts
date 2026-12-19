/**
 * `mondarth-docs`: the toolchain image's commands (ghcr.io/mondarth/myst), run in the set's folder (/docs), as the
 * Sphinx toolchain's were:
 *
 *   mondarth-docs html       build the pages into _build/html; anything mystmd warns of fails it, each reported first
 *   mondarth-docs site       build mystmd's site output, for docs.mondarth.com, into _build/site; the same
 *   mondarth-docs livehtml   preview the set on port 8000, reloading as it changes (mystmd's content server, which
 *                            the pages reload from, on DOCS_RELOAD_PORT, 8001); warnings do not stop it
 *
 * mystmd is Mondarth's fork's (Mondarth/mystmd), for preprocessors; the set's myst.yml names the image's site template
 * and Mondarth's plugins (TEMPLATE and PLUGINS).
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** mystmd's command line, as the image holds it. */
export const MYST = process.env.MONDARTH_MYST ?? '/opt/mondarth/mystmd/myst.cjs';

/** The image's site template, and Mondarth's plugins, as a set's myst.yml names them. */
export const TEMPLATE = '/opt/mondarth/theme';
export const PLUGINS = '/opt/mondarth/plugins/mondarth.mjs';

const USAGE = `Usage: mondarth-docs <html | site | livehtml>

  html       build the pages into _build/html; anything mystmd warns of fails it
  site       build mystmd's site output into _build/site, for docs.mondarth.com; the same
  livehtml   preview on port 8000, reloading as the set changes (and 8001, which the pages reload from)
`;

/** Strips a terminal's colours from a line of mystmd's output. */
function plain(line: string): string {
  // eslint-disable-next-line no-control-regex -- the escape that starts each colour
  return line.replace(/\u001b\[[0-9;]*m/g, '');
}

/**
 * Whether a line of mystmd's output reports a problem: a warning (⚠️) or an error (⛔️), as mystmd and the renderer
 * mark them.
 * @param line - The line
 * @returns Whether it does
 */
export function isProblem(line: string): boolean {
  return /^\s*(?:-\s*)?(?:⚠️|⛔️?)/u.test(plain(line));
}

/**
 * What is missing from a set's myst.yml for the image to build it, each said: none, where nothing is.
 * @param config - The set's myst.yml, as text
 * @returns What is missing
 */
export function configProblems(config: string): string[] {
  const problems: string[] = [];
  if (!config.includes(TEMPLATE)) problems.push(`its site template: site.template: ${TEMPLATE}`);
  if (!config.includes(PLUGINS)) problems.push(`Mondarth's plugins: project.plugins: [${PLUGINS}]`);
  return problems;
}

/**
 * Runs mystmd, passing its output through as it comes.
 * @param args - mystmd's arguments
 * @param env - Its environment's additions
 * @returns Its exit code, and how many problems it reported
 */
function myst(args: readonly string[], env: Record<string, string>): Promise<{ code: number; problems: number }> {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [MYST, ...args], {
      env: { ...process.env, MONDARTH_DOCS_DIR: process.cwd(), ...env },
      stdio: ['inherit', 'pipe', 'pipe'],
    });
    let problems = 0;
    for (const [stream, out] of [
      [child.stdout, process.stdout],
      [child.stderr, process.stderr],
    ] as const) {
      let rest = '';
      stream.on('data', (chunk: Buffer) => {
        out.write(chunk);
        const lines = (rest + chunk.toString()).split('\n');
        rest = lines.pop() ?? '';
        problems += lines.filter(isProblem).length;
      });
      stream.on('end', () => {
        if (isProblem(rest)) problems += 1;
      });
    }
    child.on('close', code => {
      resolve({ code: code ?? 1, problems });
    });
  });
}

/**
 * Runs a command.
 * @param argv - The command and its arguments
 * @returns The exit code
 */
export async function main(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv;
  if (command === undefined || command === 'help' || command === '--help' || rest.length > 0) {
    process.stdout.write(USAGE);
    return command === undefined || rest.length > 0 ? 2 : 0;
  }
  const config = join(process.cwd(), 'myst.yml');
  if (!existsSync(config)) {
    process.stderr.write(`No myst.yml in ${process.cwd()}: the toolchain builds the set in its folder.\n`);
    return 1;
  }
  const missing = configProblems(readFileSync(config, 'utf8'));
  if (missing.length > 0) {
    process.stderr.write(`myst.yml does not name ${missing.join(', or ')}.\n`);
    return 1;
  }
  switch (command) {
    case 'html':
    case 'site': {
      // mystmd's content server and the template's render command meet on IPv4's loopback: `localhost` alone may be
      // IPv6's in a container, which the server and the client need not both take.
      const { code, problems } = await myst(['build', `--${command}`], { HOST: '127.0.0.1' });
      if (code !== 0) return code;
      if (problems > 0) {
        process.stderr.write(
          `\nmystmd reported ${String(problems)} problem${problems === 1 ? '' : 's'}: the build fails.\n`,
        );
        return 1;
      }
      return 0;
    }
    case 'livehtml': {
      // The content server's port is in each page, for its reload: the same inside the container and out.
      const reload = process.env.DOCS_RELOAD_PORT ?? '8001';
      const { code } = await myst(['start', '--keep-host', '--port', '8000', '--server-port', reload], {
        HOST: '0.0.0.0',
      });
      return code;
    }
    default:
      process.stderr.write(`Unknown command ${command}\n${USAGE}`);
      return 2;
  }
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
