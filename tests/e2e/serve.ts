/**
 * Serves built documentation for the end-to-end tests, as a static host would: a page's search fetches its index,
 * which a file:// page cannot. The renderer's tests serve its fixture (DOCS_HTML, from the repository's root); without
 * it, this repository's documentation (docs/_build/html).
 */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', process.env.DOCS_HTML ?? join('docs', '_build', 'html'));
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
