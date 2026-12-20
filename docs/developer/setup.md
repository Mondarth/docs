# Setting up

You need Node.js 26 or later, [pnpm](https://pnpm.io) 12 and Docker. Python is never installed on the host: the
documentation builds in a container.

:::{note}
Mondarth generally stays on the latest LTS release of Node.js, where practicable, its published packages included. The version a repository runs is in its `.nvmrc`, which CI reads and which a version manager such as fnm or nvm picks up.
:::

```shell
pnpm install          # also installs the git hooks
pnpm devserve:docs    # this documentation with live reload, on http://localhost:8090
```

## Commands

From the repository root:

| Command                   | What it does                                                     |
| ------------------------- | ---------------------------------------------------------------- |
| `pnpm typecheck`          | Types, with TypeScript 7 (`typecheck:fallback` uses TypeScript 6) |
| `pnpm lint`               | ESLint, warnings as errors                                       |
| `pnpm format:check`       | Prettier                                                         |
| `pnpm test`               | The repository's own tests, the renderer and plugins built, then each package's |
| `pnpm build:docs`         | This documentation, into `docs/_build/html`; warnings fail it    |
| `pnpm devserve:docs`      | This documentation with live reload, on <http://localhost:8090>  |
| `pnpm test:e2e` | This documentation, as the toolchain image builds it, in three browsers (after `build:docs`) |
| `pnpm test:e2e:render`    | The renderer's fixture in three browsers (after `pnpm --filter @mondarth/myst-render fixture`) |
| `pnpm commit`             | A Conventional Commit, through Commitizen's prompt               |
| `pnpm release:dry-run`    | What would be released, without releasing it                    |
