import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { CreateDocsError } from './errors.js';
import type { Manifest } from './manifest.js';
import { KEY_VARIABLE, keySecretOf } from './templates.js';
import { checkedVersion } from './version.js';

/**
 * Uploads a public set's built site output to docs.mondarth.com, as one of its versions, for the site to render in
 * the Mondarth shell. The upload, as the site takes it:
 *
 *   PUT <site>/api/v1/sets/<product>/<set>/versions/<version>
 *   Authorization: Bearer <the set's key>
 *   Content-Type: application/gzip
 *   <mystmd's site output (`mondarth-docs site`, `_build/site`), as a gzipped tar, its config.json at its root, with
 *    the set's manifest, mondarth-docs.json, which the site frames its pages from>
 *
 * Each upload is a revision of its version: the site serves the newest, keeps the earlier ones, and moves the set's
 * `latest` only to a newer version than it had. It answers 201 with what it published, as {@link Published}.
 */

/** The site, unless MONDARTH_DOCS_URL names another, as a test's stand-in. */
export const SITE = 'https://docs.mondarth.com';

/** What the site published. */
export interface Published {
  /** The revision of its version this upload became: 1 for a version's first. */
  revision: number;
  /** Where the version is served. */
  url: string;
}

/** What to upload, where, and how: the site, the request and the packing replaceable, as tests replace them. */
export interface PublishOptions {
  manifest: Manifest;
  /** The built site output's folder: `_build/site`, as `mondarth-docs site` writes it. */
  output: string;
  /** The set's manifest file, uploaded beside the output, which the site frames the set's pages from. */
  manifestFile: string;
  version: string;
  /** The set's upload key. */
  key: string | undefined;
  site?: string;
  /** Sends the request: fetch, unless a test gives another. */
  send?: typeof fetch;
  /** Packs the folder, and the files beside it, into a gzipped tar: `tar`, unless a test gives another. */
  pack?: (folder: string, beside?: readonly string[]) => Promise<Uint8Array>;
}

/**
 * The folder as a gzipped tar, its files at the root, and any files given beside them, by the system's tar.
 * @param folder - The folder
 * @param beside - Files to put at the archive's root too, each by its own name
 * @returns The archive
 */
export function packFolder(folder: string, beside: readonly string[] = []): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    execFile(
      'tar',
      ['-czf', '-', '-C', folder, '.', ...beside.flatMap(file => ['-C', dirname(file), basename(file)])],
      { encoding: 'buffer', maxBuffer: 1024 * 1024 * 1024 },
      (error, stdout) => {
        if (error === null) resolve(new Uint8Array(stdout));
        else reject(new CreateDocsError(`Cannot pack ${folder}: ${error.message}`));
      },
    );
  });
}

/** What the site said, when it refused the upload: its message, or what the status means. */
async function refusal(response: Response, manifest: Manifest): Promise<string> {
  const set = `${manifest.product}/${manifest.set}`;
  let said = '';
  try {
    const body = (await response.json()) as { message?: unknown };
    if (typeof body.message === 'string') said = `: ${body.message}`;
  } catch {
    // Not the site's JSON: what the status means is all there is.
  }
  switch (response.status) {
    case 401:
      return `docs.mondarth.com refused the key${said}. Is ${keySecretOf(manifest)} the key for ${set}?`;
    case 403:
      return `The key may not publish ${set}${said}: it is another set's`;
    case 413:
      return `The documentation is larger than docs.mondarth.com takes${said}`;
    default:
      return `docs.mondarth.com refused the upload (${response.status})${said}`;
  }
}

/** Uploads the built site output as the version, and says what the site published. */
export async function publish(options: PublishOptions): Promise<Published> {
  const { manifest, output, manifestFile, key, send = fetch, pack = packFolder } = options;
  const version = checkedVersion(options.version);
  const site = (options.site ?? SITE).replace(/\/+$/, '');
  if (manifest.audience !== 'public') {
    throw new CreateDocsError(`${manifest.product}/${manifest.set} is internal: it is published to GitHub Pages`);
  }
  if (key === undefined || key === '') {
    throw new CreateDocsError(
      `No upload key: add ${manifest.product}/${manifest.set}'s key for docs.mondarth.com as the repository secret` +
        ` ${keySecretOf(manifest)}, and pass it to this step as the environment variable ${KEY_VARIABLE}`,
    );
  }
  try {
    await access(join(output, 'config.json'));
  } catch {
    throw new CreateDocsError(`${output} has no config.json: build the site output first (mondarth-docs site)`);
  }

  const url = `${site}/api/v1/sets/${manifest.product}/${manifest.set}/versions/${encodeURIComponent(version)}`;
  const body = await pack(output, [manifestFile]);
  let response: Response;
  try {
    response = await send(url, {
      method: 'PUT',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/gzip' },
      body,
    });
  } catch (error) {
    throw new CreateDocsError(`docs.mondarth.com is not available yet, or cannot be reached (${String(error)})`);
  }
  // A site that does not take uploads yet answers as a site without the address.
  if (response.status === 404 || response.status === 405 || response.status === 501) {
    throw new CreateDocsError(`docs.mondarth.com is not available yet: it does not take uploads (${response.status})`);
  }
  if (!response.ok) throw new CreateDocsError(await refusal(response, manifest));

  const published = (await response.json()) as Partial<Published>;
  if (typeof published.revision !== 'number' || typeof published.url !== 'string') {
    throw new CreateDocsError('docs.mondarth.com took the upload, but did not say what it published');
  }
  return { revision: published.revision, url: published.url };
}
