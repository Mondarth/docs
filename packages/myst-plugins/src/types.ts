/**
 * mystmd's plugin interface, as far as these plugins use it: its JavaScript plugins' directives, roles and transforms
 * (mystmd.org/guide/javascript-plugins). Written here rather than taken from myst-common, whose release lags mystmd's
 * and would pin a second copy of mystmd's types beside the mystmd the sets build with.
 */

/** A node of a page's content, mdast as mystmd writes it. */
export interface Node {
  type: string;
  value?: string;
  children?: Node[];
  [key: string]: unknown;
}

/** The file being processed, as mystmd's vfile gives it. */
export interface File {
  /** The file's path: absolute, as mystmd builds. */
  readonly path: string;
}

/** What a directive or role is given to run with. */
export interface Context {
  /** Parses MyST into a tree whose root holds what it parsed: an arrow function, which needs no `this`. */
  readonly parseMyst: (source: string, offset?: number) => Node;
}

/** What a directive is given: its argument, options and body, as its spec reads them. */
export interface DirectiveData {
  readonly name: string;
  readonly arg?: string;
  readonly options?: Readonly<Record<string, unknown>>;
  readonly body?: string;
}

/** A directive: `:::{name} arg`, with options and a body. */
export interface DirectiveSpec {
  readonly name: string;
  readonly alias?: readonly string[];
  readonly doc: string;
  readonly arg?: { readonly type: StringConstructor; readonly required?: boolean; readonly doc?: string };
  readonly body?: { readonly type: StringConstructor; readonly required?: boolean; readonly doc?: string };
  run(data: DirectiveData, file: File, context: Context): Node[];
}

/** What a role is given: the text between its backticks. */
export interface RoleData {
  readonly name: string;
  readonly body?: string;
}

/** A role: `` {name}`text` ``. */
export interface RoleSpec {
  readonly name: string;
  readonly alias?: readonly string[];
  readonly doc: string;
  readonly body: { readonly type: StringConstructor; readonly required?: boolean };
  run(data: RoleData, file: File, context: Context): Node[];
}

/** A transform, run over each page: once it is parsed (`document`), or once every page is (`project`). */
export interface TransformSpec {
  readonly name: string;
  readonly doc: string;
  readonly stage: 'document' | 'project';
  plugin(): (tree: Node, file: File) => void;
}

/** Where the source a preprocessor is given comes from. */
export interface PreprocessorContext {
  readonly path: string;
  readonly kind: 'markdown' | 'notebook-cell';
}

/** A source map (version 3), from a preprocessor's output back to its input. */
export interface SourceMap {
  readonly version: number;
  readonly mappings: string;
  readonly sources: readonly (string | null)[];
  readonly names: readonly string[];
}

/**
 * A preprocessor: a page's source text changed before mystmd parses it. mystmd runs these from Mondarth's fork
 * (Mondarth/mystmd, `feat/preprocessors`, offered upstream in jupyter-book/mystmd#852); mystmd's releases ignore them.
 */
export interface PreprocessorSpec {
  readonly name: string;
  readonly doc: string;
  run(source: string, context: PreprocessorContext): string | { source: string; map?: SourceMap };
}

/** A plugin, as a plugin file's default export. */
export interface Plugin {
  readonly name: string;
  readonly directives: readonly DirectiveSpec[];
  readonly roles: readonly RoleSpec[];
  readonly transforms: readonly TransformSpec[];
  readonly preprocessors: readonly PreprocessorSpec[];
}
