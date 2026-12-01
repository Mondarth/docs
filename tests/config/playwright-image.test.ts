import { readFileSync } from 'node:fs';
import { parse, parseAllDocuments } from 'yaml';
import { describe, expect, it } from 'vitest';

/**
 * The browser tests run in Playwright's own image, whose browsers are those of one Playwright release: the
 * @playwright/test the tests run with must be the same release, or it looks for browsers the image has not. Dependabot
 * moves @playwright/test, not a job's container image, so this fails a bump that leaves the image behind.
 */

const workflow = parse(readFileSync('.github/workflows/ci.yml', 'utf8')) as {
  jobs: Record<string, { container?: { image?: string } }>;
};
interface Lockfile {
  importers?: Record<string, { devDependencies?: Record<string, { version: string }> }>;
}

/** The lockfile's document of the workspace's own dependencies: pnpm 12 writes more than one document in the file. */
const lockfile = parseAllDocuments(readFileSync('pnpm-lock.yaml', 'utf8'))
  .map(document => document.toJS() as Lockfile | null)
  .find(document => document?.importers?.['.']?.devDependencies !== undefined);

describe("the browser tests' image", () => {
  it('is the release of Playwright the tests run with', () => {
    const image = workflow.jobs.e2e?.container?.image ?? '';
    const version = /^mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)-\w+$/.exec(image)?.[1];
    const installed = lockfile?.importers?.['.']?.devDependencies?.['@playwright/test']?.version;
    expect(version, image).toBeDefined();
    expect(installed).toBeDefined();
    expect(installed?.split('(')[0]).toBe(version);
  });
});
