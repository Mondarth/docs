/**
 * An upload of a set's version, as create-docs publishes it: the contract in the design (docs/developer/design.md).
 */
import { LIMITS, upload } from '#lib/server/uploads.js';
import { connection, siteUrl, storage } from '#lib/server/runtime.js';

import type { RequestHandler } from './$types';

/** The request's body, as it streams. */
async function* streamOf(body: ReadableStream<Uint8Array> | null): AsyncGenerator<Uint8Array> {
  if (body === null) return;
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally {
    reader.releaseLock();
  }
}

export const PUT: RequestHandler = async ({ params, request, locals }) => {
  const answer = await upload(
    { db: connection.db, storage, siteUrl, limits: LIMITS, log: locals.log },
    {
      product: params.product,
      set: params.set,
      version: params.version,
      authorization: request.headers.get('authorization'),
      body: streamOf(request.body),
    },
  );
  return Response.json(answer.body, { status: answer.status });
};
