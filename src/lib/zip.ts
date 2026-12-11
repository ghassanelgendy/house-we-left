/**
 * A small ZIP writer with no dependencies. Files are stored as they are (no
 * compression): photos and recordings are compressed already, and the rest is
 * small. Names are UTF-8 (general purpose bit 11), so Arabic names survive.
 * No ZIP64: the archive must stay under 4 GB and 65,535 files.
 */

export interface ZipEntry {
  /** Path inside the archive, with "/" between folders. */
  name: string;
  data: Uint8Array;
  /** Modification time; now when omitted. */
  date?: Date;
  /** The CRC-32 of `data`, when already worked out (crc32Chunked); computed here when omitted. */
  crc?: number;
}

const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const END_SIG = 0x06054b50;
const VERSION = 20;
const UTF8_FLAG = 0x0800;
const STORE = 0;
const LIMIT = 0xffffffff;

let table: Uint32Array | null = null;

function crcTable(): Uint32Array {
  if (table) return table;
  table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}

function crcUpdate(c: number, data: Uint8Array, from: number, to: number): number {
  const t = crcTable();
  for (let i = from; i < to; i++) c = (t[(c ^ data[i]!) & 0xff] as number) ^ (c >>> 8);
  return c;
}

/** CRC-32 (IEEE 802.3), as ZIP uses it. */
export function crc32(data: Uint8Array): number {
  return (crcUpdate(0xffffffff, data, 0, data.length) ^ 0xffffffff) >>> 0;
}

/** Bytes checked between two pauses in `crc32Chunked`. */
export const CRC_CHUNK = 1 << 20;

/**
 * The same CRC-32, worked out a chunk at a time with a pause (`pause`, by
 * default a zero timeout) between chunks, so a page stays responsive while
 * a large recording is checked.
 */
export async function crc32Chunked(
  data: Uint8Array,
  chunk: number = CRC_CHUNK,
  pause: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 0)),
): Promise<number> {
  let c = 0xffffffff;
  for (let at = 0; at < data.length; at += chunk) {
    c = crcUpdate(c, data, at, Math.min(at + chunk, data.length));
    if (at + chunk < data.length) await pause();
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** MS-DOS time and date, in local time as unzip tools expect; clamped to 1980..2107. */
function dosDateTime(d: Date): { time: number; date: number } {
  const year = Math.min(Math.max(d.getFullYear(), 1980), 2107);
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

/** A name safe to store: forward slashes, no leading slash, no "." or ".." parts. */
function cleanName(name: string): string {
  const parts = name.replace(/\\/g, "/").split("/").filter((p) => p !== "" && p !== "." && p !== "..");
  if (parts.length === 0) throw new Error(`A file in the archive has no usable name: "${name}".`);
  return parts.join("/");
}

/**
 * The archive as a list of parts, in order: each file's small header
 * followed by the file's own bytes (not copied), then the central directory
 * and end record. `new Blob(parts)` makes the ZIP without first building one
 * large buffer. An entry's `crc` is used when given (see crc32Chunked).
 * Throws when a name repeats or the archive would be too large.
 */
export function createZipParts(files: ZipEntry[]): Uint8Array<ArrayBuffer>[] {
  if (files.length > 0xffff) throw new Error("Too many files for one archive.");
  const encoder = new TextEncoder();
  const seen = new Set<string>();
  const prepared = files.map((f) => {
    const name = cleanName(f.name);
    if (seen.has(name)) throw new Error(`Two files in the archive are both called "${name}".`);
    seen.add(name);
    const nameBytes = encoder.encode(name);
    if (nameBytes.length > 0xffff) throw new Error(`The name "${name.slice(0, 40)}…" is too long.`);
    return { nameBytes, data: f.data, crc: f.crc ?? crc32(f.data), ...dosDateTime(f.date ?? new Date()) };
  });

  let localSize = 0;
  for (const p of prepared) localSize += 30 + p.nameBytes.length + p.data.length;
  let centralSize = 0;
  for (const p of prepared) centralSize += 46 + p.nameBytes.length;
  const total = localSize + centralSize + 22;
  if (localSize > LIMIT || total > LIMIT) throw new Error("The archive would be larger than 4 GB.");

  /** Writes little-endian numbers and bytes into one part. */
  const writer = (size: number) => {
    const out = new Uint8Array(size);
    const view = new DataView(out.buffer);
    let at = 0;
    return {
      out,
      u16: (v: number) => { view.setUint16(at, v, true); at += 2; },
      u32: (v: number) => { view.setUint32(at, v >>> 0, true); at += 4; },
      bytes: (b: Uint8Array) => { out.set(b, at); at += b.length; },
    };
  };

  const parts: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let offset = 0;
  for (const p of prepared) {
    offsets.push(offset);
    const w = writer(30 + p.nameBytes.length);
    w.u32(LOCAL_SIG);
    w.u16(VERSION);
    w.u16(UTF8_FLAG);
    w.u16(STORE);
    w.u16(p.time);
    w.u16(p.date);
    w.u32(p.crc);
    w.u32(p.data.length);
    w.u32(p.data.length);
    w.u16(p.nameBytes.length);
    w.u16(0);
    w.bytes(p.nameBytes);
    parts.push(w.out);
    // The file's own bytes, as they are: no copy.
    if (p.data.length > 0) parts.push(p.data as Uint8Array<ArrayBuffer>);
    offset += w.out.length + p.data.length;
  }

  const centralStart = offset;
  const w = writer(centralSize + 22);
  prepared.forEach((p, i) => {
    w.u32(CENTRAL_SIG);
    w.u16(VERSION);
    w.u16(VERSION);
    w.u16(UTF8_FLAG);
    w.u16(STORE);
    w.u16(p.time);
    w.u16(p.date);
    w.u32(p.crc);
    w.u32(p.data.length);
    w.u32(p.data.length);
    w.u16(p.nameBytes.length);
    w.u16(0); // extra field
    w.u16(0); // comment
    w.u16(0); // disk number
    w.u16(0); // internal attributes
    w.u32(0); // external attributes
    w.u32(offsets[i] as number);
    w.bytes(p.nameBytes);
  });

  w.u32(END_SIG);
  w.u16(0);
  w.u16(0);
  w.u16(prepared.length);
  w.u16(prepared.length);
  w.u32(centralSize);
  w.u32(centralStart);
  w.u16(0);
  parts.push(w.out);
  return parts;
}

/** The whole archive as one buffer (the parts joined). Throws like createZipParts. */
export function createZip(files: ZipEntry[]): Uint8Array {
  const parts = createZipParts(files);
  let size = 0;
  for (const part of parts) size += part.length;
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
