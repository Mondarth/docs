/**
 * Writes the developer documentation's coverage page (docs/developer/myst-render-coverage.md) from the renderer's
 * record of its coverage (src/coverage.ts). Run after changing it: `pnpm --filter @mondarth/myst-render coverage`.
 */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { coveragePage } from '../src/coverage.ts';

const page = join(import.meta.dirname, '..', '..', '..', 'docs', 'developer', 'myst-render-coverage.md');
await writeFile(page, coveragePage());
process.stdout.write(`Wrote ${page}\n`);
