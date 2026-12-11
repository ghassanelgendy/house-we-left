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

/** CRC-32 (IEEE 802.3), as ZIP uses it. */
export function crc32(data: Uint8Array): number {
  const t = crcTable();
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = (t[(c ^ data[i]!) & 0xff] as number) ^ (c >>> 8);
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

/** The whole archive as bytes. Throws when a name repeats or the archive would be too large. */
export function createZip(files: ZipEntry[]): Uint8Array {
  if (files.length > 0xffff) throw new Error("Too many files for one archive.");
  const encoder = new TextEncoder();
  const seen = new Set<string>();
  const prepared = files.map((f) => {
    const name = cleanName(f.name);
    if (seen.has(name)) throw new Error(`Two files in the archive are both called "${name}".`);
    seen.add(name);
    const nameBytes = encoder.encode(name);
    if (nameBytes.length > 0xffff) throw new Error(`The name "${name.slice(0, 40)}…" is too long.`);
    return { nameBytes, data: f.data, crc: crc32(f.data), ...dosDateTime(f.date ?? new Date()) };
  });

  let localSize = 0;
  for (const p of prepared) localSize += 30 + p.nameBytes.length + p.data.length;
  let centralSize = 0;
  for (const p of prepared) centralSize += 46 + p.nameBytes.length;
  const total = localSize + centralSize + 22;
  if (localSize > LIMIT || total > LIMIT) throw new Error("The archive would be larger than 4 GB.");

  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (v: number) => { view.setUint16(at, v, true); at += 2; };
  const u32 = (v: number) => { view.setUint32(at, v >>> 0, true); at += 4; };
  const bytes = (b: Uint8Array) => { out.set(b, at); at += b.length; };

  const offsets: number[] = [];
  for (const p of prepared) {
    offsets.push(at);
    u32(LOCAL_SIG);
    u16(VERSION);
    u16(UTF8_FLAG);
    u16(STORE);
    u16(p.time);
    u16(p.date);
    u32(p.crc);
    u32(p.data.length);
    u32(p.data.length);
    u16(p.nameBytes.length);
    u16(0);
    bytes(p.nameBytes);
    bytes(p.data);
  }

  const centralStart = at;
  prepared.forEach((p, i) => {
    u32(CENTRAL_SIG);
    u16(VERSION);
    u16(VERSION);
    u16(UTF8_FLAG);
    u16(STORE);
    u16(p.time);
    u16(p.date);
    u32(p.crc);
    u32(p.data.length);
    u32(p.data.length);
    u16(p.nameBytes.length);
    u16(0); // extra field
    u16(0); // comment
    u16(0); // disk number
    u16(0); // internal attributes
    u32(0); // external attributes
    u32(offsets[i] as number);
    bytes(p.nameBytes);
  });

  u32(END_SIG);
  u16(0);
  u16(0);
  u16(prepared.length);
  u16(prepared.length);
  u32(centralSize);
  u32(centralStart);
  u16(0);
  return out;
}
