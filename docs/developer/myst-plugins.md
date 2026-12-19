# The mystmd plugins

`packages/myst-plugins` (`@mondarth/myst-plugins`) adds to mystmd what Mondarth's documentation sets use that it has
not: roles and directives Sphinx had, and a redirect. It builds into one file, `dist/mondarth.mjs`, which a set names
in its `myst.yml`:

```yaml
project:
  plugins:
    - path/to/mondarth.mjs
```

The toolchain image will hold it, and `create-docs` write that line (110f and 110g of the move to mystmd).

## What it adds

`` {program}`pdt` ``, `` {command}`pdt build` ``
: A program, by its name, and a command, as typed: each set strong, as Sphinx set them.

`{rubric}`
: A heading that starts no section of the page, and so stands in no contents: a strong paragraph. Its argument may
  hold inline MyST, in a `~~~` fence where it holds backticks: `` ~~~{rubric} Install `docker` ``.

`{todo}`, `{todolist}`
: Something left to do, as a "Todo" note, and a list of every todo in the set, each linking to where it is. Both are
  shown in an internal set alone: the plugin reads the set's audience from its manifest, `mondarth-docs.json`, in the
  folder mystmd builds in, or from `MONDARTH_DOCS_AUDIENCE` where that is set; without either, a set is internal. Each
  todo is labelled `todo-<page>-<n>`, by its page's path and its place there.

`{redirect}`
: The page has moved: `` ```{redirect} https://docs.mondarth.com/emma/module/latest/help/ `` or, within the set,
  `/guide/setup`. The renderer ([](myst-render.md)) writes the page as one that sends the reader on at once
  (`<meta http-equiv="refresh">`), naming where in its head and saying where for anyone it does not send. It works
  wherever a set is served, GitHub Pages too, which no server's rules would. A target that is neither is an error
  mystmd reports (⛔), which fails a set's build: mystmd itself still exits as if it succeeded, so the toolchain reads
  its log.

## Substitutions: a preprocessor

MyST's substitutions (`{{pdt}}`, as `myst_substitutions` in a Sphinx `conf.py`) are a preprocessor, in the plugins
too. A substitution's value is MyST, such as `` {program}`pdt` ``, which mystmd must parse where it lands; a transform
runs after parsing, too late, so the preprocessor writes each `{{ name }}` as its value in a page's source, before
mystmd parses it. The values are the set's manifest's (`mondarth-docs.json`):

```json
{
  "substitutions": { "pdt": "{program}`pdt`" }
}
```

As MyST-parser's did, a substitution in code is left alone: in a fenced code block, a directive whose content is not
MyST (`{code}`, `{code-block}`, `{sourcecode}`, `{code-cell}`, `{literalinclude}`, `{mermaid}`, `{math}`, `{raw}`), or
inline code; in any other directive, `{note}` or `{todo}` say, it is written. A name with no value is left as written.
The preprocessor returns a source map, so mystmd reports what it finds in a page at its place as written.

mystmd's releases have no preprocessors yet: they are in Mondarth's fork (Mondarth/mystmd, `feat/preprocessors`),
offered upstream in jupyter-book/mystmd#852, which the toolchain image builds mystmd from ([](myst-theme.md)). A
mystmd release ignores the preprocessor, and leaves `{{ name }}` as written.

## How the todolist is filled

mystmd processes every page before it resolves any page's cross-references. As each page is processed, the plugin's
transform labels its todos and refills the one list every `{todolist}` shares, so the list's links are resolved as any
other, to each todo's page. The list is given to each todolist by the transform, not the directive: mystmd copies what
a directive returns.

## Building and testing

```bash
pnpm --filter @mondarth/myst-plugins build   # dist/mondarth.mjs
pnpm --filter @mondarth/myst-plugins test    # the tests, of the built file: build it first
```

The tests build `tests/project`, a set using every plugin, with the pinned mystmd and the built file, as an internal set
and as a public one. They fail on any warning from mystmd, and on any node type the plugins write that the renderer's
coverage ([](myst-render-coverage.md)) does not list. The renderer's fixture uses the plugins too, so its end-to-end
tests follow a todolist's link and a redirect in each browser.
