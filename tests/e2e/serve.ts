/**
 * Serves the built documentation (docs/_build/html) for the end-to-end tests, as a static host would: Sphinx's search
 * fetches its index, which a file:// page cannot.
 */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', 'docs', '_build', 'html');
const PORT = Number(process.env.PORT ?? 8091);
const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname));
  const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
  if (!file.startsWith(ROOT)) {
    response.writeHead(403).end();
    return;
  }
  readFile(file).then(
    body => {
      response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
    },
    () => {
      response.writeHead(404).end('Not found');
    },
  );
}).listen(PORT);
