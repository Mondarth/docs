import { describe, expect, it } from 'vitest';

import { PLUGINS, TEMPLATE, configProblems, isProblem, main } from '../toolchain/mondarth-docs.ts';

describe('isProblem', () => {
  it("is a line mystmd marks as a warning or an error, coloured or not, in its strict summary's list too", () => {
    expect(isProblem('⚠️  index.md:3 Usage of the {doc} role is not recommended')).toBe(true);
    expect(isProblem('⛔️ index.md:7 unknown directive: nonexistent')).toBe(true);
    expect(isProblem('\u001b[33m⚠️  index.md:3 something\u001b[39m')).toBe(true);
    expect(isProblem('  - ⛔ Linking "a" to an implicit heading reference')).toBe(true);
    expect(isProblem('⚠️  reference.images: math is not fully rendered')).toBe(true);
  });

  it('is no other line', () => {
    expect(isProblem('📖 Built index.md in 35 ms.')).toBe(false);
    expect(isProblem('🔌 Mondarth loaded: 4 directives')).toBe(false);
    expect(isProblem('A line mentioning ⚠️ later on')).toBe(false);
    expect(isProblem('')).toBe(false);
  });
});

describe('configProblems', () => {
  it("is nothing for a myst.yml naming the image's template and plugins", () => {
    expect(configProblems(`project:\n  plugins:\n    - ${PLUGINS}\nsite:\n  template: ${TEMPLATE}\n`)).toEqual([]);
  });

  it('says what a myst.yml does not name', () => {
    expect(configProblems('project:\n  title: T\n')).toEqual([
      `its site template: site.template: ${TEMPLATE}`,
      `Mondarth's plugins: project.plugins: [${PLUGINS}]`,
    ]);
  });
});

describe('main', () => {
  it('says how it is used, without a command or with more than one', async () => {
    expect(await main([])).toBe(2);
    expect(await main(['html', 'extra'])).toBe(2);
    expect(await main(['help'])).toBe(0);
  });
});
