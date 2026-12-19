/**
 * Builds the fixture, as a set's build would: mystmd's site output (`myst build --site`), then the pages rendered from
 * it with the built renderer (`pnpm build` first), into `_build/html`, which the end-to-end tests serve. Fails on
 * anything mystmd warns of, or the renderer has no full rendering for: the fixture is to use only what renders.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ENGLISH, directorySink, directorySource, renderSite } from '@mondarth/myst-render';

const here = dirname(fileURLToPath(import.meta.url));
const myst = join(here, '..', '..', 'node_modules', '.bin', 'myst');
const plugins = join(here, '..', '..', '..', 'myst-plugins', 'dist', 'mondarth.mjs');
if (!existsSync(plugins)) throw new Error(`Build Mondarth's plugins first: pnpm --filter @mondarth/myst-plugins build`);

await rm(join(here, '_build'), { recursive: true, force: true });
const built = spawnSync(myst, ['build', '--site'], {
  cwd: here,
  encoding: 'utf8',
  env: { ...process.env, NO_COLOR: '1' },
});
if (built.status !== 0) throw new Error(`mystmd failed to build the fixture:\n${built.stdout}${built.stderr}`);
// mystmd's --strict misses some of what it reports (an unknown directive), and never fails on a warning: read its log.
const warnings = `${built.stdout}\n${built.stderr}`.split('\n').filter(line => /⚠️|⛔/u.test(line));
if (warnings.length > 0) throw new Error(`mystmd warned of the fixture:\n${warnings.join('\n')}`);

const report = await renderSite(
  directorySource(join(here, '_build', 'site')),
  directorySink(join(here, '_build', 'html')),
  {
    siteName: 'Docs',
    homeUrl: 'https://docs.mondarth.com/',
    homeLabel: 'Mondarth Docs: home',
    footerLinks: [
      { label: 'Source', href: 'https://github.com/Mondarth/docs' },
      { label: 'Terms', href: 'https://mondarth.com/terms' },
      { label: 'Privacy', href: 'https://mondarth.com/privacy' },
    ],
    version: 'dev',
    lang: 'en',
    messages: ENGLISH,
  },
);
if (report.problems.length > 0) {
  throw new Error(
    `The fixture uses what has no full rendering:\n${report.problems.map(p => `${p.slug}: ${p.what}`).join('\n')}`,
  );
}
process.stdout.write(`Rendered the fixture: ${String(report.pages)} pages, ${String(report.files)} files.\n`);
