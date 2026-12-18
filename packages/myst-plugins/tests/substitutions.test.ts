import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { TraceMap, originalPositionFor } from '@jridgewell/trace-mapping';
import { afterEach, describe, expect, it } from 'vitest';

import { substitute, substitutionsOf } from '../src/substitutions.ts';

const values = new Map([
  ['pdt', '{program}`pdt`'],
  ['intro', 'One\n\nTwo'],
]);

/**
 * The text of a substitution's result.
 * @param result - What substitute returned
 * @returns Its text
 */
function textOf(result: ReturnType<typeof substitute>): string {
  return typeof result === 'string' ? result : result.source;
}

describe('substitute', () => {
  it("writes each substitution as its value, its name's spaces aside", () => {
    expect(textOf(substitute('Run {{pdt}}, or {{ pdt }}.', values))).toBe('Run {program}`pdt`, or {program}`pdt`.');
  });

  it('leaves a name with no value as it is written', () => {
    expect(textOf(substitute('Keep {{ other }} as it is, and {{pdt}}.', values))).toBe(
      'Keep {{ other }} as it is, and {program}`pdt`.',
    );
  });

  it('leaves substitutions in code alone: fenced blocks, of either fence, and inline code', () => {
    const page = [
      '```text',
      '{{pdt}} in a block',
      '```',
      '~~~~',
      '{{pdt}} too',
      '~~~~',
      'Then `{{pdt}}` and {{pdt}}',
    ].join('\n');
    expect(textOf(substitute(page, values))).toBe(
      ['```text', '{{pdt}} in a block', '```', '~~~~', '{{pdt}} too', '~~~~', 'Then `{{pdt}}` and {program}`pdt`'].join(
        '\n',
      ),
    );
  });

  it("writes substitutions in a directive's MyST, but not in a directive's code", () => {
    const page = [
      '```{note}',
      'Use {{pdt}}.',
      '```',
      '````{tip}',
      '```{code} shell',
      '{{pdt}} build',
      '```',
      'And {{pdt}} after it.',
      '````',
      '```{mermaid}',
      'graph LR; {{pdt}}',
      '```',
      '```{raw:latex}',
      '{{pdt}}',
      '```',
    ].join('\n');
    expect(textOf(substitute(page, values))).toBe(
      [
        '```{note}',
        'Use {program}`pdt`.',
        '```',
        '````{tip}',
        '```{code} shell',
        '{{pdt}} build',
        '```',
        'And {program}`pdt` after it.',
        '````',
        '```{mermaid}',
        'graph LR; {{pdt}}',
        '```',
        '```{raw:latex}',
        '{{pdt}}',
        '```',
      ].join('\n'),
    );
  });

  it('closes a fenced block only at a fence as long, of its own character', () => {
    const page = ['````', '```', '{{pdt}}', '````', '{{pdt}}'].join('\n');
    expect(textOf(substitute(page, values))).toBe(['````', '```', '{{pdt}}', '````', '{program}`pdt`'].join('\n'));
  });

  it('returns the page as it is, with nothing to substitute', () => {
    expect(substitute('Nothing here.', values)).toBe('Nothing here.');
    expect(substitute('{{pdt}}', new Map())).toBe('{{pdt}}');
  });

  it('maps the page as preprocessed back to it as written, past values that add lines', () => {
    const result = substitute('{{intro}}\n\nEnd', values);
    if (typeof result === 'string') throw new Error('expected a map');
    expect(result.source).toBe('One\n\nTwo\n\nEnd');
    // "End": line 5 as preprocessed, line 3 as written.
    // The map as JSON, as a tool would read it.
    const map = new TraceMap(result.map.toString());
    expect(originalPositionFor(map, { line: 5, column: 0 })).toMatchObject({ line: 3, column: 0 });
  });
});

describe('substitutionsOf', () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir !== undefined) await rm(dir, { recursive: true, force: true });
  });

  it("reads the set's manifest's substitutions", async () => {
    dir = await mkdtemp(join(tmpdir(), 'subs-'));
    await writeFile(join(dir, 'mondarth-docs.json'), JSON.stringify({ substitutions: { pdt: '{program}`pdt`' } }));
    expect([...substitutionsOf(dir)]).toEqual([['pdt', '{program}`pdt`']]);
  });

  it('is none without a manifest, or substitutions in it', async () => {
    dir = await mkdtemp(join(tmpdir(), 'subs-'));
    expect(substitutionsOf(dir).size).toBe(0);
    await writeFile(join(dir, 'mondarth-docs.json'), JSON.stringify({ title: 'T' }));
    expect(substitutionsOf(dir).size).toBe(0);
  });

  it('refuses substitutions that are not names with text values', async () => {
    dir = await mkdtemp(join(tmpdir(), 'subs-'));
    await writeFile(join(dir, 'mondarth-docs.json'), JSON.stringify({ substitutions: { pdt: 3 } }));
    expect(() => substitutionsOf(dir)).toThrow(/substitution "pdt" must be text/);
    await writeFile(join(dir, 'mondarth-docs.json'), JSON.stringify({ substitutions: ['pdt'] }));
    expect(() => substitutionsOf(dir)).toThrow(/must be an object/);
  });
});
