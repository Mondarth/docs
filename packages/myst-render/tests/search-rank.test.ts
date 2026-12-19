import { describe, expect, it } from 'vitest';

import { rank } from '../src/search-rank.ts';

import type { MystSearchIndex } from '../src/types.ts';

const INDEX: MystSearchIndex = {
  version: '1',
  records: [
    { hierarchy: { lvl1: 'Toolchain' }, type: 'lvl1', url: '/developer/toolchain' },
    {
      hierarchy: { lvl1: 'Toolchain' },
      type: 'content',
      url: '/developer/toolchain',
      content: 'The toolchain image builds every set.',
    },
    { hierarchy: { lvl1: 'Design', lvl2: 'Colours' }, type: 'lvl2', url: '/developer/design#colours' },
    {
      hierarchy: { lvl1: 'Design', lvl2: 'Colours' },
      type: 'content',
      url: '/developer/design#colours',
      content: 'Colours come from the design tokens, built by the toolchain.',
    },
    { hierarchy: { lvl1: 'Café' }, type: 'lvl1', url: '/cafe', content: 'Somewhere to sit.' },
  ],
};

describe('rank', () => {
  it('finds the records holding every word sought, a heading first, as a link from the root', () => {
    const hits = rank(INDEX, 'toolchain');
    expect(hits.map(hit => hit.href)).toEqual(['developer/toolchain/', 'developer/design/#colours']);
    expect(hits[1]?.title).toBe('Design › Colours');
  });

  it('gives each place once, at its best', () => {
    expect(rank(INDEX, 'toolchain').filter(hit => hit.href === 'developer/toolchain/')).toHaveLength(1);
  });

  it('needs every word', () => {
    expect(rank(INDEX, 'toolchain colours').map(hit => hit.href)).toEqual(['developer/design/#colours']);
    expect(rank(INDEX, 'toolchain nowhere')).toEqual([]);
  });

  it('matches the start of words, without regard to case or accents', () => {
    expect(rank(INDEX, 'CAFE').map(hit => hit.href)).toEqual(['cafe/']);
    expect(rank(INDEX, 'tool').length).toBeGreaterThan(0);
  });

  it('finds nothing for nothing sought', () => {
    expect(rank(INDEX, '  ')).toEqual([]);
  });

  it('gives the text around the first word found', () => {
    expect(rank(INDEX, 'tokens')[0]?.excerpt).toContain('design tokens');
  });
});
