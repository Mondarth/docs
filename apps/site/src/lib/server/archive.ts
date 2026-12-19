/**
 * An upload's archive, unpacked: a gzipped tar of a set's built HTML, or of mystmd's site output for the site to render
 * (`myst build --site`, `_build/site`), read as it streams, into a folder of its own.
 *
 * Only what documentation is made of is taken: files and folders, under the folder. Links, devices and the like, a
 * path that leads out of the folder, a name met twice, more files or bytes than the limits allow, and an archive with
 * neither an index.html at its root nor mystmd's config.json and content/ are refused, with what was wrong. The tar formats GNU tar and others write are read: ustar
 * names with their prefix, GNU's long names, and pax's extended headers, whose path is taken and the rest ignored.
 */
import { createWriteStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';

/** How much an upload may hold, unpacked. */
export interface ArchiveLimits {
  /** Files, at most. */
  files: number;
  /** Bytes of all its files together, at most. */
  bytes: number;
}

/** What an archive holds: a set's built HTML, or mystmd's site output, for the site to render. */
export type Format = 'html' | 'site';

/** What was unpacked. */
export interface Unpacked {
  files: number;
  bytes: number;
  format: Format;
}

/** An archive that cannot be taken: the site answers 422, or 413 when it is too large. */
export class ArchiveError extends Error {
  override name = 'ArchiveError';
  constructor(
    message: string,
    /** Whether it was refused for its size alone. */
    readonly tooLarge = false,
  ) {
    super(message);
  }
}

const BLOCK = 512;

/** Reads a stream of bytes as it comes: exactly so many at a time, or what is left at its end. */
class Bytes {
  private readonly chunks: Buffer[] = [];
  private held = 0;
  private done = false;
  private readonly iterator: AsyncIterator<Buffer>;

  constructor(source: AsyncIterable<Buffer>) {
    this.iterator = source[Symbol.asyncIterator]();
  }

  /** Exactly `count` bytes, or fewer, at the end of the stream. */
  async read(count: number): Promise<Buffer> {
    while (this.held < count && !this.done) {
      const next = await this.iterator.next();
      if (next.done === true) this.done = true;
      else {
        this.chunks.push(next.value);
        this.held += next.value.length;
      }
    }
    const all = Buffer.concat(this.chunks);
    const taken = all.subarray(0, count);
    this.chunks.length = 0;
    if (all.length > count) this.chunks.push(all.subarray(count));
    this.held = Math.max(0, all.length - count);
    return taken;
  }

  /** The bytes, `count` of them, in chunks as they come, for a file's content. */
  async *stream(count: number): AsyncGenerator<Buffer> {
    let left = count;
    while (left > 0) {
      const chunk = await this.read(Math.min(left, 64 * 1024));
      if (chunk.length === 0) throw new ArchiveError('The archive ends within a file');
      left -= chunk.length;
      yield chunk;
    }
  }
}

/** A header's text field: up to its first NUL. */
function text(block: Buffer, start: number, length: number): string {
  const field = block.subarray(start, start + length);
  const end = field.indexOf(0);
  return field.subarray(0, end < 0 ? field.length : end).toString('utf8');
}

/** A header's number field, in octal; a number in base 256 (its first bit set) is more than documentation needs. */
function octal(block: Buffer, start: number, length: number): number {
  if (((block[start] ?? 0) & 0x80) !== 0) throw new ArchiveError('The archive holds a file too large to take', true);
  const digits = text(block, start, length).trim();
  if (!/^[0-7]*$/.test(digits)) throw new ArchiveError('The archive has a header that is not a tar header');
  return digits === '' ? 0 : Number.parseInt(digits, 8);
}

/** Whether the header's checksum is right: its bytes' sum, its own field counted as spaces. */
function checksumHolds(block: Buffer): boolean {
  let sum = 0;
  for (let at = 0; at < BLOCK; at++) sum += at >= 148 && at < 156 ? 0x20 : (block[at] ?? 0);
  return sum === octal(block, 148, 8);
}

/** The path a pax extended header gives, if it gives one: records of `<length> <key>=<value>\n`, lengths in bytes. */
function paxPath(records: Buffer): string | undefined {
  let path: string | undefined;
  let at = 0;
  while (at < records.length && records[at] !== 0) {
    const space = records.indexOf(0x20, at);
    const length = Number.parseInt(records.subarray(at, space).toString('ascii'), 10);
    if (space < 0 || !Number.isInteger(length) || length <= space - at || at + length > records.length) {
      throw new ArchiveError('The archive has a bad pax header');
    }
    const record = records.subarray(space + 1, at + length - 1).toString('utf8');
    const equals = record.indexOf('=');
    if (record.slice(0, equals) === 'path') path = record.slice(equals + 1);
    at += length;
  }
  return path;
}

/** The entry's path in the folder, checked: no way out of it. Empty for the archive's root itself. */
export function safePath(name: string): string {
  if (name.includes('\0') || name.includes('\\'))
    throw new ArchiveError(`The archive holds a name it may not: ${name}`);
  if (name.startsWith('/')) throw new ArchiveError(`The archive holds an absolute path: ${name}`);
  const parts = name.split('/').filter(part => part !== '' && part !== '.');
  if (parts.includes('..')) throw new ArchiveError(`The archive holds a path leading out of it: ${name}`);
  return parts.join('/');
}

/**
 * Unpacks the gzipped tar into the folder, which must exist and be empty, within the limits.
 * @throws {ArchiveError} If it is not one the site takes, saying why
 */
export async function unpack(
  gzipped: AsyncIterable<Uint8Array>,
  folder: string,
  limits: ArchiveLimits,
): Promise<Unpacked> {
  const gunzip = createGunzip();
  const source = Readable.from(gzipped);
  source.on('error', error => gunzip.destroy(error));
  source.pipe(gunzip);
  gunzip.on('error', () => undefined);
  const bytes = new Bytes(gunzip as AsyncIterable<Buffer>);

  const seen = new Set<string>();
  const unpacked = { files: 0, bytes: 0 };
  let longName: string | undefined;
  try {
    for (;;) {
      const block = await bytes.read(BLOCK);
      if (block.length === 0) throw new ArchiveError('The archive ends without its end');
      if (block.length < BLOCK) throw new ArchiveError('The archive ends within a header');
      if (block.every(byte => byte === 0)) break;
      if (!checksumHolds(block)) throw new ArchiveError('The archive is not a tar archive, or is damaged');

      const type = String.fromCharCode(block[156] ?? 0);
      const size = octal(block, 124, 12);
      const padding = (BLOCK - (size % BLOCK)) % BLOCK;

      // Headers that name the entry after them.
      if (type === 'L' || type === 'x' || type === 'g') {
        if (size > 64 * 1024) throw new ArchiveError('The archive has a header too long to take');
        const data = await bytes.read(size);
        await bytes.read(padding);
        if (type === 'L') longName = data.toString('utf8').replace(/\0+$/, '');
        if (type === 'x') longName = paxPath(data) ?? longName;
        continue;
      }

      const prefix = text(block, 345, 155);
      const name = longName ?? (prefix === '' ? text(block, 0, 100) : `${prefix}/${text(block, 0, 100)}`);
      longName = undefined;
      const path = safePath(name);

      if (type === '5') {
        if (path !== '') await mkdir(join(folder, path), { recursive: true });
        await bytes.read(size + padding);
        continue;
      }
      if (type !== '0' && type !== '\0' && type !== '7') {
        throw new ArchiveError(`The archive holds what is not a file or a folder: ${name}`);
      }
      if (path === '') throw new ArchiveError('The archive holds a file with no name');
      if (seen.has(path)) throw new ArchiveError(`The archive holds ${name} twice`);
      seen.add(path);

      unpacked.files += 1;
      unpacked.bytes += size;
      if (unpacked.files > limits.files)
        throw new ArchiveError(`The archive holds more than ${limits.files} files`, true);
      if (unpacked.bytes > limits.bytes)
        throw new ArchiveError(`The archive holds more than ${limits.bytes} bytes`, true);

      const target = join(folder, path);
      await mkdir(dirname(target), { recursive: true });
      await pipeline(Readable.from(bytes.stream(size)), createWriteStream(target, { flags: 'wx' }));
      await bytes.read(padding);
    }
  } catch (error) {
    if (error instanceof ArchiveError) throw error;
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'Z_DATA_ERROR' || code === 'Z_BUF_ERROR') throw new ArchiveError('The upload is not gzipped');
    if (code === 'EEXIST' || code === 'ENOTDIR' || code === 'EISDIR') {
      throw new ArchiveError('The archive holds a file and a folder of one name');
    }
    throw error;
  } finally {
    source.destroy();
    gunzip.destroy();
  }

  const isFile = (path: string): Promise<boolean> =>
    stat(join(folder, path)).then(
      found => found.isFile(),
      () => false,
    );
  const isFolder = (path: string): Promise<boolean> =>
    stat(join(folder, path)).then(
      found => found.isDirectory(),
      () => false,
    );
  if (await isFile('index.html')) return { ...unpacked, format: 'html' };
  if ((await isFile('config.json')) && (await isFolder('content'))) return { ...unpacked, format: 'site' };
  throw new ArchiveError("The archive has no index.html at its root, nor mystmd's site output (config.json, content/)");
}
