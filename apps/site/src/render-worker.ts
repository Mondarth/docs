/**
 * Renders a revision of mystmd's site output in a worker thread (`build/render-worker.js`), as an upload asks, so that
 * the server's main thread goes on answering readers while a set's pages are rendered (rendition.ts). Given the
 * storage's folder and the revision, it posts back the rendition, or the error.
 */
import { parentPort, workerData } from 'node:worker_threads';

import { loadRenderer } from '#lib/server/renderer.js';
import { renderRevision } from '#lib/server/rendition.js';

import type { RevisionAt } from '#lib/server/rendition.js';

const { root, at } = workerData as { root: string; at: RevisionAt };
try {
  const renderer = await loadRenderer();
  const rendered = await renderRevision({ root }, renderer, at);
  parentPort?.postMessage({ ok: true, rendered, renderer: renderer.id });
} catch (error) {
  parentPort?.postMessage({ ok: false, message: error instanceof Error ? error.message : String(error) });
}
