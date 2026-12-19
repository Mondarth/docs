import { createServer, type IncomingMessage } from 'node:http';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

import { afterEach, describe, expect, it } from 'vitest';

import { CreateDocsError } from '../src/errors.js';
import { packFolder, publish } from '../src/publish.js';
import { INTERNAL, PUBLIC, repository } from './fixtures.js';

/** A stand-in for docs.mondarth.com: answers each upload as given, and keeps what it was sent. */
async function site(answer: (request: IncomingMessage) => { status: number; body?: unknown }) {
  const received: {
    method: string | undefined;
    url: string | undefined;
    headers: IncomingMessage['headers'];
    body: Buffer;
  }[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      received.push({
        method: request.method,
        url: request.url,
        headers: request.headers,
        body: Buffer.concat(chunks),
      });
      const { status, body } = answer(request);
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(body === undefined ? '' : JSON.stringify(body));
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  servers.push(server);
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return { url: `http://127.0.0.1:${port}`, received };
}
const servers: ReturnType<typeof createServer>[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

/** A set's built site output, as `mondarth-docs site` writes it, and its manifest beside. */
async function built(): Promise<{ output: string; manifestFile: string }> {
  const root = await repository();
  const output = join(root, 'docs/_build/site');
  await mkdir(join(output, 'content'), { recursive: true });
  await writeFile(join(output, 'config.json'), '{}');
  await writeFile(join(output, 'content/index.json'), '{}');
  const manifestFile = join(root, 'docs/mondarth-docs.json');
  await writeFile(manifestFile, JSON.stringify(PUBLIC));
  return { output, manifestFile };
}

describe('publishing a public set', () => {
  it('uploads the build as the version, with the key, and says what the site published', async () => {
    const stand = await site(() => ({
      status: 201,
      body: { revision: 2, url: 'https://docs.mondarth.com/emma/extension/0.16.2/' },
    }));
    const { output, manifestFile } = await built();
    const published = await publish({
      manifest: PUBLIC,
      output,
      manifestFile,
      version: '0.16.2',
      key: 'secret',
      site: `${stand.url}/`,
    });

    expect(published).toEqual({ revision: 2, url: 'https://docs.mondarth.com/emma/extension/0.16.2/' });
    const [upload] = stand.received;
    expect(upload?.method).toBe('PUT');
    expect(upload?.url).toBe('/api/v1/sets/emma/extension/versions/0.16.2');
    expect(upload?.headers.authorization).toBe('Bearer secret');
    expect(upload?.headers['content-type']).toBe('application/gzip');
    // The body is the site output, as a gzipped tar with its config.json at its root, and the manifest beside it.
    const folder = join(output, '..', 'unpacked');
    await mkdir(folder);
    await writeFile(join(folder, 'upload.tgz'), upload?.body ?? Buffer.alloc(0));
    const listing = execFileSync('tar', ['-tzf', join(folder, 'upload.tgz')], { encoding: 'utf8' });
    expect(listing.split('\n')).toEqual(
      expect.arrayContaining(['./config.json', './content/index.json', 'mondarth-docs.json']),
    );
  });

  it('says docs.mondarth.com is not available yet, while it takes no uploads', async () => {
    const { output, manifestFile } = await built();
    const stand = await site(() => ({ status: 404 }));
    await expect(
      publish({ manifest: PUBLIC, output, manifestFile, version: '1.0.0', key: 'k', site: stand.url }),
    ).rejects.toThrow(/not available yet/);
    const unreachable = (): Promise<Response> => Promise.reject(new Error('ENOTFOUND docs.mondarth.com'));
    await expect(
      publish({ manifest: PUBLIC, output, manifestFile, version: '1.0.0', key: 'k', send: unreachable }),
    ).rejects.toThrow(/not available yet, or cannot be reached/);
  });

  it("says when the key is refused, or another set's, with what the site said", async () => {
    const { output, manifestFile } = await built();
    const refused = await site(() => ({ status: 401, body: { message: 'unknown key' } }));
    await expect(
      publish({ manifest: PUBLIC, output, manifestFile, version: '1.0.0', key: 'k', site: refused.url }),
    ).rejects.toThrow(
      'docs.mondarth.com refused the key: unknown key. Is MONDARTH_DOCS_KEY_EMMA_EXTENSION the key for emma/extension?',
    );
    const forbidden = await site(() => ({ status: 403 }));
    await expect(
      publish({ manifest: PUBLIC, output, manifestFile, version: '1.0.0', key: 'k', site: forbidden.url }),
    ).rejects.toThrow("another set's");
  });

  it('refuses before uploading: no key, not a version, nothing built, or an internal set', async () => {
    const { output, manifestFile } = await built();
    const attempt = (overrides: object) =>
      publish({
        manifest: PUBLIC,
        output,
        manifestFile,
        version: '1.0.0',
        key: 'k',
        site: 'http://127.0.0.1:9',
        ...overrides,
      });
    await expect(attempt({ key: undefined })).rejects.toThrow(
      'as the repository secret MONDARTH_DOCS_KEY_EMMA_EXTENSION, and pass it to this step as the environment variable MONDARTH_DOCS_KEY',
    );
    await expect(attempt({ version: 'latest' })).rejects.toThrow(/not a version/);
    await expect(attempt({ output: join(output, 'nothing') })).rejects.toThrow(
      /no config.json: build the site output first \(mondarth-docs site\)/,
    );
    await expect(attempt({ manifest: INTERNAL })).rejects.toThrow(CreateDocsError);
  });

  it('packs a folder with its files at the root, and files beside them', async () => {
    const { output, manifestFile } = await built();
    expect((await packFolder(output, [manifestFile])).byteLength).toBeGreaterThan(0);
  });
});
