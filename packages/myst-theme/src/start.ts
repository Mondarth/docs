/**
 * `myst start`: mystmd runs this, as the template's `build.start`, beside its content server (CONTENT_CDN_PORT), and
 * waits for the line naming its address. Each page is rendered as it is asked for, from what the content server has
 * then, so an edit shows at once; and a page reloads itself when mystmd says the content has changed (its socket's
 * RELOAD), which only the preview's pages are given the script for.
 */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SEARCH, renderPage, renderSearchPage, serverSource, siteOf } from '@mondarth/myst-render';

import { readManifest, setFolder, shellOf } from './shell.ts';

import type { MystConfig, MystPage } from '@mondarth/myst-render';
import type { ServerResponse } from 'node:http';

const contentPort = process.env.CONTENT_CDN_PORT;
if (contentPort === undefined) {
  process.stderr.write('The Mondarth template previews when mystmd runs it: `myst start`.\n');
  process.exit(1);
}
const cdn = `http://localhost:${contentPort}`;
const source = serverSource(cdn);
const shell = shellOf(readManifest(setFolder()));
const theme = dirname(fileURLToPath(import.meta.resolve('@mondarth/myst-render/assets/mondarth.css')));

const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

/** The preview's script: reload when mystmd's content server says the content has changed. */
const RELOAD = `<script type="module">
const socket = new WebSocket(\`ws://\${location.hostname}:${contentPort}/socket\`);
socket.addEventListener('message', event => { if (JSON.parse(event.data).type === 'RELOAD') location.reload(); });
</script>`;

/**
 * Sends a page, with the preview's script.
 * @param response - The response
 * @param html - The page
 * @param status - Its status
 */
function sendPage(response: ServerResponse, html: string, status = 200): void {
  response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(html.replace('</body>', `${RELOAD}</body>`));
}

/**
 * Sends a file.
 * @param response - The response
 * @param path - The file's path, for its type
 * @param data - Its content
 */
function sendFile(response: ServerResponse, path: string, data: Uint8Array): void {
  response.writeHead(200, { 'Content-Type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream' });
  response.end(data);
}

const server = createServer((request, response) => {
  void (async () => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    if (path.startsWith('/assets/')) {
      const file = normalize(join(theme, path.slice('/assets/'.length)));
      if (!file.startsWith(theme + sep)) throw new Error('outside the theme');
      sendFile(response, file, await readFile(file));
      return;
    }
    if (path.startsWith('/build/')) {
      sendFile(response, path, await source.file(path.slice('/build'.length)));
      return;
    }
    if (path === '/myst.search.json') {
      sendFile(response, path, new TextEncoder().encode(JSON.stringify(await source.json('myst.search.json'))));
      return;
    }
    // A page is a folder: its address ends in a slash, as its links are relative to it.
    if (!path.endsWith('/')) {
      response.writeHead(301, { Location: `${path}/` }).end();
      return;
    }
    const address = path.replace(/^\/+|\/+$/g, '');
    const site = siteOf((await source.json('config.json')) as MystConfig);
    if (address === SEARCH) {
      sendPage(response, renderSearchPage(site, shell));
      return;
    }
    const entry = site.pages.find(page => page.address === address);
    if (entry === undefined) {
      sendPage(response, `<!doctype html><title>Not found</title><body><p>No page at ${path}.</p></body>`, 404);
      return;
    }
    const page = (await source.json(`content/${entry.slug}.json`)) as MystPage;
    const { html, unrendered } = await renderPage(site, page, shell);
    for (const what of unrendered) process.stderr.write(`⚠️  ${entry.slug}: ${what} is not fully rendered\n`);
    sendPage(response, html);
  })().catch((error: unknown) => {
    if (!response.headersSent) response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(`Not found: ${String(error)}`);
  });
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, process.env.HOST ?? 'localhost', () => {
  // mystmd waits for a line naming the address, then shows it.
  process.stdout.write(`Mondarth preview on http://localhost:${String(port)}\n`);
});
