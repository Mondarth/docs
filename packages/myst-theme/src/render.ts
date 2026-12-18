/**
 * `myst build --html`: mystmd runs this, as the template's `build.render`, with the set's content on its content server
 * (CONTENT_CDN), for the pages to be written to BUILD_DIRECTORY. Every page is rendered, with the search page, the
 * content's files and the theme's; what a page holds that the renderer does not handle is reported, each as a warning
 * line (⚠️), as mystmd reports its own, for a build to fail on.
 */
import { directorySink, renderSite, serverSource } from '@mondarth/myst-render';

import { readManifest, setFolder, shellOf } from './shell.ts';

const cdn = process.env.CONTENT_CDN;
const out = process.env.BUILD_DIRECTORY;
if (cdn === undefined || out === undefined) {
  process.stderr.write('The Mondarth template renders when mystmd runs it: `myst build --html`.\n');
  process.exit(1);
}

const report = await renderSite(serverSource(cdn), directorySink(out), shellOf(readManifest(setFolder())));
for (const { slug, what } of report.problems) {
  process.stderr.write(`⚠️  ${slug}: ${what} is not fully rendered (see the renderer's coverage)\n`);
}
process.stdout.write(`Rendered ${String(report.pages)} pages and ${String(report.files)} files into ${out}\n`);
