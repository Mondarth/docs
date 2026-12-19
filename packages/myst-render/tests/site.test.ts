import { describe, expect, it } from 'vitest';

import { addressOf, allPagesOf, leadsTo, neighboursOf, relative, siteOf } from '../src/site.ts';

import type { MystConfig } from '../src/types.ts';

describe('addressOf', () => {
  it('makes each dot a folder, as mystmd does with site.options.folders', () => {
    expect(addressOf('developer.design')).toBe('developer/design');
  });

  it("makes a folder's index the folder, and the set's index its root", () => {
    expect(addressOf('developer.index')).toBe('developer');
    expect(addressOf('index')).toBe('');
  });

  it('leaves a page named for its folder alone', () => {
    expect(addressOf('reindex')).toBe('reindex');
  });
});

describe('relative', () => {
  it('leads from a page to another, as a folder', () => {
    expect(relative('developer/design', '/user/api')).toBe('../../user/api/');
  });

  it('keeps the anchor', () => {
    expect(relative('a', '/b#c')).toBe('../b/#c');
    expect(relative('', '/#top')).toBe('./#top');
  });

  it("leads to the set's root", () => {
    expect(relative('a/b', '/')).toBe('../../');
    expect(relative('', '/')).toBe('./');
  });

  it('takes the shortest way, through the folders the two share', () => {
    expect(relative('guide/writing', '/guide/writing')).toBe('./');
    expect(relative('guide/writing', '/guide/code')).toBe('../code/');
    expect(relative('guide/writing', '/guide')).toBe('../');
    expect(relative('guide', '/guide/code#x')).toBe('code/#x');
    expect(relative('guide/writing', '/guide/writing#x')).toBe('./#x');
  });

  it('leads to a file by its name', () => {
    expect(relative('a', '/build/shot.png')).toBe('../build/shot.png');
    expect(relative('build', '/build/shot.png')).toBe('shot.png');
    expect(relative('', '/assets/mondarth.css')).toBe('assets/mondarth.css');
  });
});

const CONFIG: MystConfig = {
  projects: [
    {
      title: 'Docs',
      index: 'index',
      pages: [
        { slug: 'guide.index', title: 'Guide', level: 1 },
        { slug: 'guide.writing', title: 'Writing', level: 2 },
        { slug: 'guide.code', title: 'Code', level: 2 },
        { title: 'Reference', level: 1 },
        { slug: 'reference.glossary', title: 'Glossary', level: 2 },
      ],
      hiddenPages: [{ slug: 'reference.terms', title: 'Terms', level: 2 }],
    },
  ],
};

describe('siteOf', () => {
  const site = siteOf(CONFIG);

  it("orders the pages as the contents do, the set's index first", () => {
    expect(site.pages.map(page => page.address)).toEqual([
      '',
      'guide',
      'guide/writing',
      'guide/code',
      'reference/glossary',
    ]);
    expect(site.title).toBe('Docs');
  });

  it('nests each entry in the one before it at a lower level, headings over pages as well as pages', () => {
    expect(site.contents.map(node => [node.title, node.children.map(child => child.title)])).toEqual([
      ['Guide', ['Writing', 'Code']],
      ['Reference', ['Glossary']],
    ]);
    expect(site.contents[1]?.address).toBeUndefined();
  });

  it('keeps hidden pages apart: out of the contents and the order, but among all the pages', () => {
    expect(site.hidden).toEqual([{ slug: 'reference.terms', title: 'Terms', address: 'reference/terms' }]);
    expect(site.pages.map(page => page.slug)).not.toContain('reference.terms');
    expect(site.contents.flatMap(node => node.children.map(child => child.title))).not.toContain('Terms');
    expect(
      allPagesOf(site)
        .map(page => page.address)
        .at(-1),
    ).toBe('reference/terms');
    expect(neighboursOf(site, 'reference/terms')).toEqual({});
    expect(siteOf({ projects: [{ index: 'index', pages: [] }] }).hidden).toEqual([]);
  });

  it('refuses a site with no project, or several', () => {
    expect(() => siteOf({ projects: [] })).toThrow(/one project/);
  });

  it('knows which entries lead to a page', () => {
    const [guide, reference] = site.contents;
    expect(guide && leadsTo(guide, 'guide/code')).toBe(true);
    expect(reference && leadsTo(reference, 'guide/code')).toBe(false);
  });

  it('gives the pages before and after one, and none past either end', () => {
    const { previous, next } = neighboursOf(site, 'guide/writing');
    expect(previous?.address).toBe('guide');
    expect(next?.address).toBe('guide/code');
    expect(neighboursOf(site, '').previous).toBeUndefined();
    expect(neighboursOf(site, 'reference/glossary').next).toBeUndefined();
    expect(neighboursOf(site, 'nowhere')).toEqual({});
  });
});
