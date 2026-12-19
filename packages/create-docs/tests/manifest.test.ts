import { describe, expect, it } from 'vitest';

import { CreateDocsError } from '../src/errors.js';
import { manifestText, parseManifest, problemsOf } from '../src/manifest.js';
import { PUBLIC } from './fixtures.js';

describe('a manifest', () => {
  it('is usable with its product, set, title, audience and version', () => {
    expect(problemsOf(PUBLIC)).toEqual([]);
  });

  it('says each field that is wrong', () => {
    const problems = problemsOf({ product: 'EMMA', set: 'a b', title: ' ', audience: 'everyone', author: 1 });
    expect(problems.join('\n')).toMatch(/"product"/);
    for (const field of ['"set"', '"title"', '"audience"', '"author"', '"version"']) {
      expect(problems.join('\n')).toContain(field);
    }
  });

  it('refuses a title its workflow could not hold: more than one line, or an expression', () => {
    expect(problemsOf({ ...PUBLIC, title: 'One\nTwo' }).join()).toContain('one line');
    expect(problemsOf({ ...PUBLIC, title: 'Docs ${{ secrets.X }}' }).join()).toContain('${{');
    expect(problemsOf({ ...PUBLIC, title: "EMMA: the extension's guide" })).toEqual([]);
  });

  it("takes its version from any JSON file, such as a module's module.json", () => {
    expect(problemsOf({ ...PUBLIC, version: { from: 'packages/module/module.json' } })).toEqual([]);
    expect(problemsOf({ ...PUBLIC, version: { from: 'VERSION' } }).join()).toContain('"version"');
  });

  it('takes substitutions, each a name and its value as text', () => {
    expect(problemsOf({ ...PUBLIC, substitutions: { pdt: '{program}`pdt`' } })).toEqual([]);
    for (const substitutions of [['pdt'], { pdt: 3 }, 'pdt']) {
      expect(problemsOf({ ...PUBLIC, substitutions })).toEqual([
        '"substitutions" must be an object of names and their values, each text',
      ]);
    }
  });

  it('keeps its substitutions as it is written again', () => {
    const manifest = { ...PUBLIC, substitutions: { pdt: '{program}`pdt`' } };
    expect(parseManifest(manifestText(manifest), 'mondarth-docs.json')).toEqual(manifest);
  });

  it('names the file when it cannot be used', () => {
    expect(() => parseManifest('{', 'docs/mondarth-docs.json')).toThrow(CreateDocsError);
    expect(() => parseManifest('[]', 'docs/mondarth-docs.json')).toThrow(
      /docs\/mondarth-docs\.json: not a JSON object/,
    );
  });

  it('is written in a fixed order, read back as it was', () => {
    const text = manifestText({ ...PUBLIC, author: 'Ulenar' });
    expect(Object.keys(JSON.parse(text) as object)).toEqual([
      'product',
      'set',
      'title',
      'audience',
      'author',
      'source',
      'version',
    ]);
    expect(parseManifest(text, 'm')).toEqual({ ...PUBLIC, author: 'Ulenar' });
  });
});
