import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { IMAGE_PLUGINS, IMAGE_TEMPLATE } from '../../packages/create-docs/src/templates.js';

/**
 * A set's myst.yml names where the toolchain image holds the site template and Mondarth's plugins, as create-docs
 * writes it: these check the image holds them there, and its command looks for them there.
 */
const toolchain = readFileSync('packages/myst-theme/toolchain/mondarth-docs.ts', 'utf8');
const dockerfile = readFileSync('packages/myst-theme/Dockerfile', 'utf8');

describe("the toolchain image's paths, as create-docs writes them", () => {
  it('are those its command looks for', () => {
    expect(toolchain).toContain(`export const TEMPLATE = '${IMAGE_TEMPLATE}';`);
    expect(toolchain).toContain(`export const PLUGINS = '${IMAGE_PLUGINS}';`);
  });

  it('are where the image holds them', () => {
    expect(dockerfile).toMatch(new RegExp(`COPY --from=build \\S+/template.yml \\S+ ${IMAGE_TEMPLATE}/`));
    expect(dockerfile).toContain(`/repo/packages/myst-plugins/dist/mondarth.mjs ${IMAGE_PLUGINS}`);
  });
});
