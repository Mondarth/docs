/**
 * Renders a revision off the server's main thread: in a worker thread running `build/render-worker.js`, as the built
 * server finds it beside itself; where it is not built, as in tests and `vite dev`, on the thread that asks.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';

import { loadRenderer } from './renderer.js';
import { renderRevision } from './rendition.js';

import type { RevisionAt, Rendered } from './rendition.js';
import type { Storage } from './storage.js';

/** The worker's script: RENDER_WORKER, or the built server's own, `build/render-worker.js`. */
export function workerScript(env: NodeJS.ProcessEnv = process.env): string {
  return env.RENDER_WORKER ?? join(process.cwd(), 'build', 'render-worker.js');
}

/**
 * Renders a revision, off the main thread where the worker is built.
 * @param storage - The storage
 * @param at - The revision
 * @returns The rendition, and the renderer that made it
 */
export async function renderOffThread(
  storage: Storage,
  at: RevisionAt,
): Promise<{ rendered: Rendered; renderer: string }> {
  const script = workerScript();
  if (!existsSync(script)) {
    const renderer = await loadRenderer();
    return { rendered: await renderRevision(storage, renderer, at), renderer: renderer.id };
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(script, { workerData: { root: storage.root, at } });
    worker.once(
      'message',
      (message: { ok: true; rendered: Rendered; renderer: string } | { ok: false; message: string }) => {
        if (message.ok) resolve({ rendered: message.rendered, renderer: message.renderer });
        else reject(new Error(`The rendition failed: ${message.message}`));
        void worker.terminate();
      },
    );
    worker.once('error', reject);
    worker.once('exit', code => {
      if (code !== 0) reject(new Error(`The rendition's worker stopped (${String(code)})`));
    });
  });
}
