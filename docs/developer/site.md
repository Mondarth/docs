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

## Serving

A set's page, `/<product>/<set>/<version or latest>/<path>`, is the stored file of the version's current revision
(`src/lib/server/pages.ts`): a folder's is its `index.html`, reached with a trailing slash (an address without one is
redirected to it), and nothing outside the set is found. The app fills the page's versions region
(`src/lib/server/serve.ts`, `src/lib/components/VersionNotes.svelte`): the version, with the set's others to change
to, newest first; that a newer version is published, for an older one; that it is a pre-release's; and when it was
corrected, if it was. Its styles come with it. Should the database fail, the page is served as stored.

nginx (`deploy/nginx/docs-site.locations.conf`, included by SWAG's site, `deploy/swag/docs-site.subdomain.conf.sample`)
sends a set's pages to the app and, should it not answer, serves them as stored; serves the set's other files (styles,
scripts, images) itself, from storage; and sends the rest (the front pages, the upload API) to the app. `pnpm
test:nginx` runs those locations in real nginx, in front of the built app and PostgreSQL, the app answering and
stopped.

## Readers, and the front pages

Who is reading is the accounts' to say, by the session cookie every Mondarth site shares, as the catalogue asks them:
the site asks their internal API, with `@mondarth/accounts-contract`'s `httpAccounts` and a key of its own
(`src/lib/server/account.ts`). Should they not answer, no one is signed in. The account menu, `@mondarth/ui`'s
`UserMenu`, is in the header of the site's own pages and in a set's page's account region, with its styles, as the
theme's stylesheet has the styles of its own version of `@mondarth/ui`: the way to sign in, back to the page, or the
reader's profile, subscription, the admin pages for an admin, and signing out (`/sign-out`, which asks the accounts to
end the session and sends the reader back to the page). A set's page with a reader's menu is theirs alone
(`Cache-Control: private`).

The site's own pages are its front page (the products, each with its sets), a product's (its sets), and a set's (its
versions, newest first, with when each was published and corrected), in the Mondarth shell. What the site writes is in
English or Spanish (Paraglide, `messages/`), as the reader picked, or else as their browser prefers; Spanish, translated
by machine, says so.

## Keys

An administrator makes a set's key in the site's container, where it is shown once:

```shell
docker compose exec site node build/keys.js create emma/extension --title "EMMA browser extension" --product-title EMMA
docker compose exec site node build/keys.js list [emma/extension]
docker compose exec site node build/keys.js revoke <prefix>
```

A set, and its product, are made with its first key: `--title` names a new set, `--product-title` a new product.

## Running it

| Variable | What |
| --- | --- |
| `DATABASE_URL` | the PostgreSQL connection string |
| `SITE_URL` | the site's address, as readers reach it |
| `STORAGE_DIR` | the storage folder, an absolute path |
| `LOG_LEVEL` | `debug`, `info` (the default), `warn` or `error` |
| `ACCOUNTS_URL` | the accounts' internal API, on the deployment's own network; none, and no one is signed in |
| `ACCOUNTS_KEY` | the site's key to it: one of the accounts' `INTERNAL_API_KEYS` |
| `ACCOUNTS_SITE_URL` | the accounts' website, where readers sign in: `https://accounts.mondarth.com` by default |
| `BODY_SIZE_LIMIT` | adapter-node's own limit on a request's body: `Infinity`, as the site counts an upload itself |
| `PROTOCOL_HEADER`, `HOST_HEADER` | `x-forwarded-proto` and `x-forwarded-host`, as nginx forwards the reader's address |

`pnpm build` builds the server (`build/index.js`), the migrations (`build/migrate.js`) and the keys command
(`build/keys.js`). SvelteKit checks the environment as it analyses the build, so a build needs the variables too, as
stand-ins.

## Tests

`pnpm --filter @mondarth/docs-site test:nginx` (after `pnpm build`, with Docker) is the site behind nginx, as above.

`pnpm --filter @mondarth/docs-site test`: the archive reader against what GNU tar writes, in its GNU and pax formats,
and against archives made to break it (links, devices, paths out of it, names twice, too many files or bytes); the
storage's revisions and links; SemVer's order; the keys; and uploads, against PostgreSQL in-process (PGlite) and a
storage folder of their own.
