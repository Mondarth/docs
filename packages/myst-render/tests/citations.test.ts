import { describe, expect, it } from 'vitest';

import { allowedHtml, citeAnchor, referencesOf } from '../src/citations.ts';

describe('allowedHtml', () => {
  it("keeps a reference's italics, bold, scripts and links to https addresses", () => {
    expect(
      allowedHtml(
        'Knuth (1984). <i>The Computer Journal</i>, <b>27</b>, H<sub>2</sub>O. <a target="_blank" rel="noreferrer" href="https://doi.org/10.1093/x">10.1093/x</a>',
      ),
    ).toBe(
      'Knuth (1984). <i>The Computer Journal</i>, <b>27</b>, H<sub>2</sub>O. <a href="https://doi.org/10.1093/x" rel="noreferrer">10.1093/x</a>',
    );
  });

  it('keeps anything else as its text, escaped', () => {
    expect(allowedHtml('<script>alert(1)</script>A')).toBe('alert(1)A');
    expect(allowedHtml('<i onclick="alert(1)">A</i>')).toBe('<i>A</i>');
    expect(allowedHtml('<img src=x onerror=alert(1)>B')).toBe('B');
    expect(allowedHtml('a < b > c "d"')).toBe('a &lt; b &gt; c &quot;d&quot;');
  });

  it('links to https addresses alone, and closes what it opens', () => {
    expect(allowedHtml('<a href="javascript:alert(1)">x</a>')).toBe('x');
    expect(allowedHtml('<a href="http://example.org">x</a>')).toBe('x');
    expect(allowedHtml('<a href="https://example.org">x')).toBe('<a href="https://example.org" rel="noreferrer">x</a>');
    expect(allowedHtml('x</a>')).toBe('x');
  });
});

describe('referencesOf', () => {
  it("lists a page's references in mystmd's order, each with its anchor", () => {
    const page = {
      references: {
        cite: {
          order: ['b', 'a', 'missing'],
          data: { a: { label: 'a', html: 'A.' }, b: { label: 'b', html: '<i>B</i>.' } },
        },
      },
    };
    expect(referencesOf(page)).toEqual([
      { label: 'b', anchor: 'cite-b', html: '<i>B</i>.' },
      { label: 'a', anchor: 'cite-a', html: 'A.' },
    ]);
    expect(referencesOf({})).toEqual([]);
    expect(citeAnchor('knuth1984')).toBe('cite-knuth1984');
  });
});
