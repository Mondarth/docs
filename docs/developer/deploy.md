# Deploying the site

docs.mondarth.com runs beside the catalogue's deployment, on the same host, behind the same SWAG: the site's server,
its database and its migration (`apps/site/deploy/compose.yaml`), and SWAG serving it, with the documentation's files
straight from the site's storage.

## Before it

The catalogue's deployment
: Its accounts tell the site who is reading, on a network of the two, `mondarth-docs-accounts`, which the catalogue's
  deployment makes ([Mondarth/fvtt-package-catalogue](https://github.com/Mondarth/fvtt-package-catalogue), from its
  release with the docs site's settings). So it is up first. In its `.env`, set `DOCS_SITE_URL` (this site's address)
  and `DOCS_ACCOUNTS_KEY` (`openssl rand -hex 32`), and `docker compose up -d` it: the accounts then send readers back
  here once signed in, and take the site's key.

The storage folder
: The documentation is kept on the host, in a folder the site's user (uid 1000) writes, and SWAG reads:

  ```shell
  sudo install -d -o 1000 -g 1000 /srv/mondarth-docs
  ```

A subdomain
: `docs.` on the domain the other sites share, with SWAG's certificate covering it (its `SUBDOMAINS`).

## Running it

From `apps/site/deploy/`, in a folder of its own on the host:

```shell
cp .env.example .env    # the database's password, the site's and the accounts' addresses, the key, the folder
docker compose up -d
```

`ACCOUNTS_KEY` is the catalogue deployment's `DOCS_ACCOUNTS_KEY`; `DOCS_STORAGE`, the storage folder. The migration
runs first, and the site starts once it has succeeded. To upgrade: `docker compose pull && docker compose up -d`.

The `rerender` service runs once as each image starts, after the migration, and exits: it renders again what an
earlier renderer rendered ([](site.md)), the site serving the last good renditions meanwhile. `docker compose logs
rerender` says what it did; if it exits `1`, a revision it could not render keeps its last good rendition, named in its
log.

## SWAG

1. Copy `apps/site/deploy/swag/docs-site.subdomain.conf.sample` to SWAG's
   `/config/nginx/proxy-confs/docs-site.subdomain.conf`, and `apps/site/deploy/nginx/docs-site.locations.conf` beside
   it, as `docs-site.locations.conf`; set `server_name` if the subdomain is not `docs`.
2. Mount the storage folder into SWAG, read-only, in SWAG's own compose file: `- /srv/mondarth-docs:/srv/docs:ro`.
3. Restart SWAG.

SWAG then sends a set's pages to the site, and serves them as stored while it is down; its other files, from the
storage folder itself ([](site.md)).

## Each set's key

A public set uploads with a key of its own, which an administrator makes in the site's container, and gives to the
set's repository as the secret named for it, `MONDARTH_DOCS_KEY_<PRODUCT>_<SET>` ([](create-docs.md)):

```shell
docker compose exec site node build/keys.js create emma/extension --title "EMMA browser extension" --product-title EMMA
docker compose exec site node build/keys.js list
docker compose exec site node build/keys.js revoke <prefix>
```

- **`create`** makes the set, and its product, if they are new. A new set needs its title (`--title`). A new product
  takes its title from `--product-title`, or its name without one. `--note` records why the key was made, which `list`
  shows.
- **The key**, `mdk_<prefix>_<secret>`, is shown this once: the site keeps only its hash. Put it straight into the
  set's repository, where `gh secret set MONDARTH_DOCS_KEY_EMMA_EXTENSION` asks for it. A lost key can't be shown
  again: make another, and revoke the old one by its prefix.
- **`list`** shows each key's prefix, set, date and state, for one set if named (`list emma/extension`).

## Its releases

The site is released as `@mondarth/docs-site-v<version>`, and its image is pushed to `ghcr.io/mondarth/docs-site` as
`<version>`, `<major>.<minor>`, `<major>` and `latest` ([](releases.md)). Before its first release, its starting tag,
`@mondarth/docs-site-v0.0.0`, is pushed on `main`, as each package's is.
