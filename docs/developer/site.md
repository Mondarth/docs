# The site

`apps/site` is docs.mondarth.com: a SvelteKit app that takes each public set's uploads, keeps them, and serves them
({doc}`design`). It keeps its records in PostgreSQL (Drizzle; `drizzle/` holds its migrations) and the documentation in
its storage folder, which nginx serves from too.

## Uploads

`PUT /api/v1/sets/<product>/<set>/versions/<version>`, as `create-docs publish` sends it ({doc}`design`):

1. The key is checked: `Authorization: Bearer mdk_<prefix>_<secret>`, found by its prefix, its secret's SHA-256
   compared, and not revoked (`401` otherwise). It may upload its own set alone (`403`).
2. The archive is unpacked as it streams into `.staging/`, out of sight (`src/lib/server/archive.ts`). Only files
   and folders inside it are taken, each name once, with an `index.html` at its root, within the limits: 200 MB sent,
   50,000 files and 1 GB unpacked (`413` beyond them, `422` for anything else it refuses).
3. In one transaction, the version (made if new) is held, its next revision recorded, the folder moved into place as
   `r<n>/`, and its `current` link switched to it; the set's `latest` link moves to it if it is now the newest stable
   version (`src/lib/server/storage.ts`). The answer: `201 {"revision": n, "url": "…"}`.

## Keys

An administrator makes a set's key in the site's container, where it is shown once:

```shell
docker compose exec site pnpm keys create emma/extension --title "EMMA browser extension" --product-title EMMA
docker compose exec site pnpm keys list [emma/extension]
docker compose exec site pnpm keys revoke <prefix>
```

A set, and its product, are made with its first key: `--title` names a new set, `--product-title` a new product.

## Running it

| Variable | What |
| --- | --- |
| `DATABASE_URL` | the PostgreSQL connection string |
| `SITE_URL` | the site's address, as readers reach it |
| `STORAGE_DIR` | the storage folder, an absolute path |
| `LOG_LEVEL` | `debug`, `info` (the default), `warn` or `error` |
| `BODY_SIZE_LIMIT` | adapter-node's own limit on a request's body: `Infinity`, as the site counts an upload itself |

`pnpm build` builds the server (`build/index.js`), the migrations (`build/migrate.js`) and the keys command
(`build/keys.js`). SvelteKit checks the environment as it analyses the build, so a build needs the variables too, as
stand-ins.

## Tests

`pnpm --filter @mondarth/docs-site test`: the archive reader against what GNU tar writes, in its GNU and pax formats,
and against archives made to break it (links, devices, paths out of it, names twice, too many files or bytes); the
storage's revisions and links; SemVer's order; the keys; and uploads, against PostgreSQL in-process (PGlite) and a
storage folder of their own.
