/**
 * The site's upload keys, made, listed and revoked from its container:
 *
 *   docker compose exec site node build/keys.js create emma/extension --title "EMMA browser extension" [--product-title EMMA] [--note …]
 *   docker compose exec site node build/keys.js list [emma/extension]
 *   docker compose exec site node build/keys.js revoke <prefix>
 *
 * A key is shown once, as it is made: it is kept as a hash alone.
 */
import { parseArgs } from 'node:util';

import { DatabaseUrl } from '#lib/server/config.js';
import { connect } from '#lib/server/db/connect.js';
import { KeyError, createKey, listKeys, parseSet, revokeKey } from '#lib/server/keys.js';

import type { Database } from '#lib/server/db/database.js';

const USAGE = `keys create <product>/<set> [--title <title>] [--product-title <title>] [--note <note>]
keys list [<product>/<set>]
keys revoke <prefix>`;

/** Runs the command with its arguments, writing what it says, and returns its exit status. */
export async function run(db: Database, argv: string[], out: (line: string) => void): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { title: { type: 'string' }, 'product-title': { type: 'string' }, note: { type: 'string' } },
  });
  const [command, target, ...rest] = positionals;
  if (rest.length > 0) throw new KeyError(USAGE);
  switch (command) {
    case 'create': {
      const { key, prefix } = await createKey(db, {
        ...parseSet(target ?? ''),
        ...(values.title === undefined ? {} : { title: values.title }),
        ...(values['product-title'] === undefined ? {} : { productTitle: values['product-title'] }),
        ...(values.note === undefined ? {} : { note: values.note }),
      });
      const secret = `MONDARTH_DOCS_KEY_${target ?? ''}`.toUpperCase().replaceAll(/[-/]/g, '_');
      out(
        `A key for ${target}, prefix ${prefix}. It is shown this once: keep it as its repository's secret ${secret}.`,
      );
      out(key);
      return 0;
    }
    case 'list': {
      const listed = await listKeys(db, target === undefined ? undefined : parseSet(target));
      for (const key of listed) {
        const state = key.revokedAt === null ? 'in use' : `revoked ${key.revokedAt.toISOString()}`;
        out(
          `${key.prefix}  ${key.product}/${key.set}  ${key.createdAt.toISOString()}  ${state}${key.note === null ? '' : `  ${key.note}`}`,
        );
      }
      if (listed.length === 0) out('No keys.');
      return 0;
    }
    case 'revoke': {
      if (target === undefined) throw new KeyError(USAGE);
      if (await revokeKey(db, target)) {
        out(`Revoked ${target}.`);
        return 0;
      }
      out(`No key in use has the prefix ${target}.`);
      return 1;
    }
    default:
      throw new KeyError(USAGE);
  }
}

// Run as the command, not when a test imports it.
if (process.argv[1]?.endsWith('keys.js') === true) {
  const connection = connect(DatabaseUrl.parse(process.env.DATABASE_URL));
  try {
    process.exitCode = await run(connection.db, process.argv.slice(2), line => process.stdout.write(`${line}\n`));
  } catch (error) {
    if (!(error instanceof KeyError) && !(error instanceof TypeError && 'code' in error)) throw error;
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  } finally {
    await connection.close();
  }
}
