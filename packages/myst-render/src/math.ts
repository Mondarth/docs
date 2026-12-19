/**
 * Maths, rendered as the page is (KaTeX): HTML a reader sees, in KaTeX's stylesheet and fonts, which a page with maths
 * links (the theme's `katex/`), and MathML beside it, which screen readers read. Nothing is left for a script to do.
 */
import katex from 'katex';

/**
 * A formula, as HTML and MathML.
 * @param tex - Its TeX
 * @param display - Whether it is set apart, as a block, or inline in its text
 * @returns The HTML; for TeX KaTeX cannot read, its source, marked as KaTeX marks an error
 */
export function renderMath(tex: string, display: boolean): string {
  return katex.renderToString(tex, { displayMode: display, output: 'htmlAndMathml', throwOnError: false });
}

/**
 * What is wrong with a formula's TeX, for a build to report.
 * @param tex - Its TeX
 * @returns KaTeX's message, or undefined if it reads it
 */
export function mathProblem(tex: string): string | undefined {
  try {
    katex.renderToString(tex, { output: 'mathml', throwOnError: true });
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
