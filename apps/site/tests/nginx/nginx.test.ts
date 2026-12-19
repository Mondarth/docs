import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { systemTarOf } from '../unit/support/tar.js';

/**
 * docs.mondarth.com behind nginx, as deployed: the site's own locations (deploy/nginx/docs-site.locations.conf), the
 * built app, and PostgreSQL. Pages go through the app, which fills in their notes; everything else is nginx's, from
 * storage; and while the app is stopped, pages are served as stored.
 */

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const PORTS = { database: 55492, app: 55493, nginx: 55494 };
const NAMES = { database: 'docs-site-nginx-test-db', nginx: 'docs-site-nginx-test' };
const DATABASE_URL = `postgres://postgres:test@127.0.0.1:${PORTS.database}/site`;
const NGINX = `http://127.0.0.1:${PORTS.nginx}`;

/** mystmd's site output for a set of two pages, which the site renders (rendition.ts). */
const SITE_OUTPUT: Record<string, string> = {
  'config.json': JSON.stringify({
    projects: [{ title: 'Rendered guide', index: 'index', pages: [{ slug: 'setup', title: 'Setup', level: 1 }] }],
  }),
  'content/index.json': JSON.stringify({
    slug: 'index',
    frontmatter: { title: 'Rendered guide' },
    mdast: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', value: 'Rendered words' }] }] },
  }),
  'content/setup.json': JSON.stringify({
    slug: 'setup',
    frontmatter: { title: 'Setup' },
    mdast: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', value: 'Set it up' }] }] },
  }),
  'myst.search.json': JSON.stringify({ version: '1', records: [] }),
  'mondarth-docs.json': JSON.stringify({ audience: 'public' }),
};

const PAGE = `<!doctype html><html><body><header><!--mdr:account--><a href="https://accounts.mondarth.com/">Sign in</a><!--/mdr:account--></header><article><!--mdr:versions--><!--/mdr:versions--><h1>Sample</h1></article></body></html>`;

let storage: string;
let app: ChildProcess | undefined;

const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' });
const environment = () => ({
  ...process.env,
  DATABASE_URL,
  SITE_URL: NGINX,
  STORAGE_DIR: storage,
  PORT: String(PORTS.app),
  BODY_SIZE_LIMIT: 'Infinity',
  // As deployed: the reader's address, as nginx forwards it.
  PROTOCOL_HEADER: 'x-forwarded-proto',
  HOST_HEADER: 'x-forwarded-host',
  LOG_LEVEL: 'warn',
});

/** Waits until the check passes, or fails after a while. */
async function until(what: string, check: () => Promise<boolean> | boolean): Promise<void> {
  for (let tries = 0; tries < 120; tries++) {
    try {
      if (await check()) return;
    } catch {
      // Not yet.
    }
    await sleep(500);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function startApp(): Promise<void> {
  app = spawn('node', ['build/index.js'], { cwd: SITE, env: environment(), stdio: 'ignore' });
  await until('the app', async () => (await fetch(`http://127.0.0.1:${PORTS.app}/healthz`)).ok);
}

beforeAll(async () => {
  storage = await mkdtemp(join(tmpdir(), 'docs-site-nginx-'));
  // nginx's workers read the storage as another user.
  await chmod(storage, 0o755);

  docker('rm', '-f', NAMES.database, NAMES.nginx);
  docker(
    'run',
    '-d',
    '--name',
    NAMES.database,
    '-e',
    'POSTGRES_PASSWORD=test',
    '-e',
    'POSTGRES_DB=site',
    '-p',
    `127.0.0.1:${PORTS.database}:5432`,
    'postgres:18-alpine',
  );
  await until('PostgreSQL', () =>
    docker('exec', NAMES.database, 'pg_isready', '-U', 'postgres', '-d', 'site').includes('accepting'),
  );
  // pg_isready answers a moment before the database takes connections from outside.
  await until('the migrations', () => {
    execFileSync('node', ['build/migrate.js'], { cwd: SITE, env: environment(), stdio: 'ignore' });
    return true;
  });
  const made = execFileSync('node', ['build/keys.js', 'create', 'sample/guide', '--title', 'Sample guide'], {
    cwd: SITE,
    env: environment(),
    encoding: 'utf8',
  });
  const key = made.trim().split('\n').at(-1) ?? '';

  await startApp();
  const upload = await fetch(`http://127.0.0.1:${PORTS.app}/api/v1/sets/sample/guide/versions/1.0.0`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/gzip' },
    body: new Uint8Array(
      await systemTarOf({ 'index.html': PAGE, 'guide/index.html': PAGE, '_static/site.css': 'body {}' }),
    ),
  });
  expect(upload.status).toBe(201);

  // A set uploaded as mystmd's site output: rendered by the built app, in its worker thread.
  const rendered = execFileSync('node', ['build/keys.js', 'create', 'sample/rendered', '--title', 'Rendered guide'], {
    cwd: SITE,
    env: environment(),
    encoding: 'utf8',
  });
  const renderedUpload = await fetch(`http://127.0.0.1:${PORTS.app}/api/v1/sets/sample/rendered/versions/2.0.0`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${rendered.trim().split('\n').at(-1) ?? ''}`,
      'content-type': 'application/gzip',
    },
    body: new Uint8Array(await systemTarOf(SITE_OUTPUT)),
  });
  expect(renderedUpload.status).toBe(201);

  const conf = join(storage, '..', `${NAMES.nginx}.conf`);
  await writeFile(
    conf,
    `events {}
http {
  include /etc/nginx/mime.types;
  server {
    listen ${PORTS.nginx};
    root /srv/docs;
    set $docs_app http://127.0.0.1:${PORTS.app};
    include /etc/nginx/docs-site.locations.conf;
  }
}
`,
  );
  docker(
    'run',
    '-d',
    '--name',
    NAMES.nginx,
    '--network',
    'host',
    '-v',
    `${conf}:/etc/nginx/nginx.conf:ro`,
    '-v',
    `${join(SITE, 'deploy/nginx/docs-site.locations.conf')}:/etc/nginx/docs-site.locations.conf:ro`,
    '-v',
    `${storage}:/srv/docs:ro`,
    'nginx:1.28-alpine',
  );
  await until('nginx', async () => (await fetch(`${NGINX}/healthz`)).ok);
});

afterAll(async () => {
  app?.kill();
  docker('rm', '-f', NAMES.database, NAMES.nginx);
  await rm(storage, { recursive: true, force: true });
});

const notes = (html: string) => /<!--mdr:versions-->([\s\S]*?)<!--\/mdr:versions-->/.exec(html)?.[1] ?? '';

describe('docs.mondarth.com behind nginx', () => {
  it("serves a set's pages through the app, which fills in the version's notes", async () => {
    for (const path of ['/sample/guide/1.0.0/', '/sample/guide/latest/', '/sample/guide/latest/guide/']) {
      const response = await fetch(`${NGINX}${path}`);
      expect(response.status, path).toBe(200);
      expect(notes(await response.text()), path).toContain('Version 1.0.0');
    }
  });

  it("serves the front pages, and a set's pages with the way to sign in, back to them", async () => {
    const home = await fetch(`${NGINX}/`);
    expect(home.status).toBe(200);
    expect(await home.text()).toContain('Sample guide');
    expect(await (await fetch(`${NGINX}/sample/guide/`)).text()).toContain('The latest version: 1.0.0');
    const page = await (await fetch(`${NGINX}/sample/guide/latest/`)).text();
    expect(page).toContain(`?next=${encodeURIComponent(`${NGINX}/sample/guide/latest/`)}`);
  });

  it("redirects a folder's page to its trailing slash", async () => {
    const response = await fetch(`${NGINX}/sample/guide/1.0.0/guide`, { redirect: 'manual' });
    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('/sample/guide/1.0.0/guide/');
    const root = await fetch(`${NGINX}/sample/guide/latest`, { redirect: 'manual' });
    expect(root.headers.get('location')).toBe('/sample/guide/latest/');
  });

  it("serves a set's other files itself, from storage", async () => {
    const response = await fetch(`${NGINX}/sample/guide/latest/_static/site.css`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/css');
    expect(await response.text()).toBe('body {}');
    expect((await fetch(`${NGINX}/sample/guide/latest/_static/missing.css`)).status).toBe(404);
  });

  it("answers a page that is not there with the app's 404", async () => {
    expect((await fetch(`${NGINX}/sample/guide/1.0.0/missing.html`)).status).toBe(404);
  });

  it("serves a set uploaded as mystmd's site output, rendered, its notes filled in, its theme nginx's", async () => {
    const page = await fetch(`${NGINX}/sample/rendered/latest/setup/`);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('Set it up');
    expect(notes(html)).toContain('Version 2.0.0');
    // The theme its pages link to: the renderer's, kept once and linked to, which nginx follows.
    const theme = await fetch(`${NGINX}/sample/rendered/latest/assets/mondarth.css`);
    expect(theme.status).toBe(200);
    expect(await theme.text()).toContain('--mdr-');
  });

  it('sends an address Sphinx gave a page to its folder, in a rendered set', async () => {
    const response = await fetch(`${NGINX}/sample/rendered/2.0.0/setup.html`, { redirect: 'manual' });
    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('/sample/rendered/2.0.0/setup/');
  });

  it('serves pages as stored while the app is stopped, and its own again once it is back', async () => {
    app?.kill();
    await until('the app to stop', async () => {
      try {
        await fetch(`http://127.0.0.1:${PORTS.app}/healthz`);
        return false;
      } catch {
        return true;
      }
    });

    for (const path of [
      '/sample/guide/1.0.0/',
      '/sample/guide/latest/',
      '/sample/guide/latest/guide/',
      '/sample/guide/latest/index.html',
    ]) {
      const response = await fetch(`${NGINX}${path}`);
      expect(response.status, path).toBe(200);
      const html = await response.text();
      expect(html, path).toContain('<h1>Sample</h1>');
      expect(notes(html), path).toBe('');
      expect(html, path).toContain('Sign in');
    }
    expect((await fetch(`${NGINX}/sample/guide/latest/_static/site.css`)).status).toBe(200);
    // A rendered set too, as its rendition is stored, its theme with it.
    const rendered = await fetch(`${NGINX}/sample/rendered/latest/setup/`);
    expect(rendered.status).toBe(200);
    expect(await rendered.text()).toContain('Set it up');
    expect((await fetch(`${NGINX}/sample/rendered/latest/assets/mondarth.css`)).status).toBe(200);
    // The app's own pages have nothing stored to fall back to.
    expect((await fetch(`${NGINX}/healthz`)).status).toBe(502);

    await startApp();
    expect(notes(await (await fetch(`${NGINX}/sample/guide/latest/`)).text())).toContain('Version 1.0.0');
  });
});
