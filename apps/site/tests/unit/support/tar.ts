import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

/** One entry of a hand-made tar archive. */
export interface Entry {
  name: string;
  /** The tar type: '0' a file, '5' a folder, '2' a link, and so on. */
  type?: string;
  content?: string;
  linkname?: string;
  prefix?: string;
  /** A size field to write, whatever the content. */
  size?: string;
  checksum?: 'wrong';
}

function field(block: Buffer, start: number, length: number, value: string): void {
  block.write(value.slice(0, length), start, length, 'utf8');
}

/** A tar header, as ustar writes it, its checksum right unless asked otherwise. */
function header(entry: Entry, size: number): Buffer {
  const block = Buffer.alloc(512);
  field(block, 0, 100, entry.name);
  field(block, 100, 8, '0000644\0');
  field(block, 124, 12, entry.size ?? `${size.toString(8).padStart(11, '0')}\0`);
  field(block, 136, 12, '00000000000\0');
  block.fill(0x20, 148, 156);
  field(block, 156, 1, entry.type ?? '0');
  field(block, 157, 100, entry.linkname ?? '');
  field(block, 257, 8, 'ustar\x0000');
  field(block, 345, 155, entry.prefix ?? '');
  let sum = 0;
  for (const byte of block) sum += byte;
  field(block, 148, 8, `${(entry.checksum === 'wrong' ? sum + 1 : sum).toString(8).padStart(6, '0')}\0 `);
  return block;
}

/** A gzipped tar of the entries, ended as tar ends an archive. */
export function tarOf(entries: Entry[], { end = true }: { end?: boolean } = {}): Buffer {
  const parts: Buffer[] = [];
  for (const entry of entries) {
    const content = Buffer.from(entry.content ?? '');
    parts.push(header(entry, content.length), content, Buffer.alloc((512 - (content.length % 512)) % 512));
  }
  if (end) parts.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(parts));
}

/** A gzipped tar of the files, made by the system's tar in the format given, as create-docs makes them. */
export async function systemTarOf(files: Record<string, string>, format: 'gnu' | 'pax' = 'gnu'): Promise<Buffer> {
  const folder = await mkdtemp(join(tmpdir(), 'site-tar-'));
  try {
    for (const [path, content] of Object.entries(files)) {
      await mkdir(dirname(join(folder, path)), { recursive: true });
      await writeFile(join(folder, path), content);
    }
    return execFileSync('tar', [`--format=${format}`, '-czf', '-', '-C', folder, '.'], { maxBuffer: 64 * 1024 * 1024 });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** The bytes, as a request's body streams them, in chunks of the size given. */
export async function* chunked(bytes: Uint8Array, size = 1000): AsyncGenerator<Uint8Array> {
  for (let at = 0; at < bytes.length; at += size) {
    // A chunk at a time, as a request's body comes.
    await Promise.resolve();
    yield bytes.subarray(at, at + size);
  }
}
