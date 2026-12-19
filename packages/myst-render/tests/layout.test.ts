import { describe, expect, it } from 'vitest';

import { tabLevelsOf, textOf } from '../src/layout.ts';

import type { MystNode } from '../src/types.ts';

const heading = (depth: number): MystNode => ({ type: 'heading', depth, children: [{ type: 'text', value: 'H' }] });

describe('tabLevelsOf', () => {
  it("gives each tab set's panels the level under the heading it is under, the page's title the first", () => {
    const first: MystNode = { type: 'tabSet', children: [] };
    const second: MystNode = { type: 'tabSet', children: [] };
    const third: MystNode = { type: 'tabSet', children: [] };
    const deep: MystNode = { type: 'tabSet', children: [] };
    const levels = tabLevelsOf({
      type: 'root',
      children: [first, heading(2), second, { type: 'block', children: [heading(3), third] }, heading(6), deep],
    });
    expect([levels.get(first), levels.get(second), levels.get(third), levels.get(deep)]).toEqual([2, 3, 4, 6]);
  });
});

describe('textOf', () => {
  it("is a node's words, as plain text", () => {
    expect(
      textOf({
        type: 'cardTitle',
        children: [
          { type: 'text', value: 'A ' },
          { type: 'strong', children: [{ type: 'text', value: 'bold' }] },
        ],
      }),
    ).toBe('A bold');
    expect(textOf(undefined)).toBe('');
  });
});
