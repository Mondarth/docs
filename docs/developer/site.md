# The site

`apps/site` is docs.mondarth.com: a SvelteKit app that takes each public set's uploads, keeps them, and serves them
([](design.md)). It keeps its records in PostgreSQL (Drizzle; `drizzle/` holds its migrations) and the documentation in
its storage folder, which nginx serves from too.

## Uploads

`PUT /api/v1/sets/<product>/<set>/versions/<version>`, as `create-docs publish` sends it ([](design.md)):

1. The key is checked: `Authorization: Bearer mdk_<prefix>_<secret>`, found by its prefix, its secret's SHA-256
   compared, and not revoked (`401` otherwise). It may upload its own set alone (`403`).
2. The archive is unpacked as it streams into `.staging/`, out of sight (`src/lib/server/archive.ts`). Only files
   and folders inside it are taken, each name once, within the limits: 200 MB sent, 50,000 files and 1 GB unpacked
   (`413` beyond them, `422` for anything else it refuses). It is mystmd's site output, `config.json` and `content/` at
   its root, which `create-docs publish` sends, with the set's `mondarth-docs.json` beside them; or a set's built HTML,
   an `index.html` at its root, as the Sphinx sets were published.
3. In one transaction, the version (made if new) is held, and its next revision kept and recorded:
   - site output is kept as `r<n>/site/`, then rendered (below) into `r<n>/html-<renderer>/`;
   - built HTML is kept as `r<n>/`, served as it is.

   Its `current` link is switched to what is served; the set's `latest` link moves to it if it is now the newest
   stable version (`src/lib/server/storage.ts`). The answer: `201 {"revision": n, "url": "…"}`, once it is served.

## Renditions

The site renders site output with the renderer (`@mondarth/myst-render`, [](myst-render.md)), in the Mondarth shell its
manifest frames, the version uploaded in its footer (`src/lib/server/rendition.ts`). An upload's is rendered in a worker
thread (`build/render-worker.js`), so the server's main thread goes on answering readers. A rendition is rendered beside
its folder, then renamed into place: what is served is a rendition whole, or the one before.

The renderer is loaded from its built files as the server runs (`RENDERER_DIR`, `/app/renderer` in the image), not
bundled into it, and named by a hash of them, its library and its theme (`src/lib/server/renderer.ts`): a revision
records the renderer that made its rendition. Its theme, the stylesheet and scripts every page links to (`assets/`), is
kept once in the storage, by its own hash (`.theme/<hash>/`), and each rendition links to it.

When the site's image brings a new renderer, the re-render job (`node build/rerender.js`, the deployment's `rerender`
service, run as the image starts) renders each version's served revision of site output again: into a new folder,
`current` switched to it at once, the renderer recorded, the old rendition removed. A revision it cannot render keeps
the rendition it had, served still; the job logs it, renders the rest, and exits `1`. It then removes the themes no
rendition links to. The site does not wait for it. The image is built from the site's release, the renderer as it is
then: a change to the renderer reaches docs.mondarth.com with the site's next release.

A page Sphinx addressed as a file (`guide/setup.html`) is redirected to its folder (`guide/setup/`), where a rendition
has it.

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
| `RENDERER_DIR` | the renderer's built files (`index.js`, `assets/`): `/app/renderer` in the image; the workspace's package's, else |
| `PROTOCOL_HEADER`, `HOST_HEADER` | `x-forwarded-proto` and `x-forwarded-host`, as nginx forwards the reader's address |

`pnpm build` builds the server (`build/index.js`), the migrations (`build/migrate.js`), the keys command
(`build/keys.js`), and the renditions' worker and re-render job (`build/render-worker.js`, `build/rerender.js`), the
renderer left out of them. SvelteKit checks the environment as it analyses the build, so a build needs the variables too, as
stand-ins.

## Tests

`pnpm --filter @mondarth/docs-site test:nginx` (after `pnpm build`, with Docker) is the site behind nginx, as above.

`pnpm --filter @mondarth/docs-site test`: the archive reader against what GNU tar writes, in its GNU and pax formats,
and against archives made to break it (links, devices, paths out of it, names twice, too many files or bytes); the
storage's revisions and links; SemVer's order; the keys; and uploads, against PostgreSQL in-process (PGlite) and a
storage folder of their own.
