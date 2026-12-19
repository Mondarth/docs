/**
 * What mystmd writes in its site output (`myst build --site`, `_build/site`), as far as the renderer reads it, and what
 * the renderer is given and gives back.
 */

/** One node of a page's content, mystmd's mdast. */
export interface MystNode {
  readonly type: string;
  readonly value?: string;
  readonly children?: readonly MystNode[];
  readonly url?: string;
  /** An iframe's address. */
  readonly src?: string;
  /** Whether a tab is the one a tab set shows first. */
  readonly selected?: boolean;
  /** A grid's columns at each width, narrowest first. */
  readonly columns?: readonly number[];
  readonly depth?: number;
  readonly identifier?: string;
  readonly label?: string;
  readonly html_id?: string;
  readonly lang?: string;
  readonly kind?: string;
  readonly class?: string;
  readonly name?: string;
  readonly ordered?: boolean;
  readonly start?: number;
  /** Whether a list's items stand apart, as paragraphs; none, and they are as tight as lines. */
  readonly spread?: boolean;
  readonly header?: boolean;
  readonly align?: 'left' | 'right' | 'center' | null;
  readonly alt?: string;
  readonly title?: string;
  readonly width?: string;
  readonly enumerator?: string;
  /** Whether a link is to one of the content's files, as `{download}` writes, which the output then holds. */
  readonly static?: boolean;
}

/** A page's file in the site output, `content/<slug>.json`. */
export interface MystPage {
  readonly slug: string;
  readonly frontmatter: {
    readonly title?: string;
    readonly description?: string;
    /** Whether the content keeps the page's title as its first heading, rather than mystmd lifting it out. */
    readonly content_includes_title?: boolean;
  };
  readonly mdast: MystNode;
  /** What the page cites, as mystmd formats it from the set's bibliography. */
  readonly references?: {
    readonly cite?: {
      /** The labels cited, in the order the references list them. */
      readonly order: readonly string[];
      readonly data: Readonly<Record<string, { readonly label: string; readonly html: string }>>;
    };
  };
}

/** One entry of a project's contents, in `config.json`: a page (with its slug) or a heading over pages (without). */
export interface MystContentsEntry {
  readonly title: string;
  readonly slug?: string;
  /** Its depth in the contents, 1 for the top. */
  readonly level: number;
}

/** The site's configuration, `config.json`, as far as the renderer reads it. */
export interface MystConfig {
  readonly projects: readonly {
    readonly title?: string;
    /** The slug of the project's first page. */
    readonly index: string;
    readonly pages: readonly MystContentsEntry[];
    /** The pages its contents list as hidden: built, but left out of the contents. */
    readonly hiddenPages?: readonly MystContentsEntry[];
  }[];
}

/** The search index, `myst.search.json`: a record for each page and each of its sections. */
export interface MystSearchIndex {
  readonly version: string;
  readonly records: readonly {
    readonly hierarchy: Readonly<Partial<Record<`lvl${1 | 2 | 3 | 4 | 5 | 6}`, string>>>;
    readonly type: string;
    readonly url: string;
    readonly content?: string;
  }[];
}

/** A footer link, as the shell's footer lists them. */
export interface FooterLink {
  readonly label: string;
  readonly href: string;
}

/** What frames every page, the same across a set: the shell's brand, footer, and the way to sign in. */
export interface ShellOptions {
  /** The site's name beside the logo. */
  readonly siteName: string;
  /** Where the logo leads. */
  readonly homeUrl: string;
  /** The logo link's accessible name. */
  readonly homeLabel: string;
  readonly footerLinks: readonly FooterLink[];
  /** The version the set documents, shown in the footer. */
  readonly version: string;
  /** Where a reader signs in (a public set's), in the region docs.mondarth.com fills in; none, for no way to sign in. */
  readonly signInUrl?: string;
  /** The pages' language, as an HTML `lang`. */
  readonly lang: string;
  /** The words the shell and the pages' frame say, in the pages' language. */
  readonly messages: Messages;
}

/** The words the shell and the pages' frame say. */
export interface Messages {
  readonly skip: string;
  readonly contents: string;
  readonly closeContents: string;
  readonly onThisPage: string;
  readonly pages: string;
  readonly previous: string;
  readonly next: string;
  readonly search: string;
  readonly searchLabel: string;
  readonly searchTitle: string;
  /** What the search page says of its results: `{count}` and `{query}` are filled in. */
  readonly searchFound: string;
  /** What the search page says where the reader's browser runs no script. */
  readonly searchNeedsScript: string;
  readonly signIn: string;
  readonly version: string;
  /** What a drawn diagram is called, where its source gives it no title of its own (mermaid's `accTitle`). */
  readonly diagram: string;
  /** What a page that has moved says, before the link to where it is now. */
  readonly moved: string;
  /** What an embedded video is called, where its source gives it no title of its own. */
  readonly video: string;
  /** The heading of a page's references, where they end it. */
  readonly references: string;
}

/** Something in a page's content the renderer has no rendering for: shown as its text alone, and reported. */
export interface Problem {
  readonly slug: string;
  /** The node's type, and for a directive or role its name. */
  readonly what: string;
}
