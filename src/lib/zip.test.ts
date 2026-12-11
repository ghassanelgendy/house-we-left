import { test } from "node:test";
import assert from "node:assert/strict";
import { crc32, createZip } from "./zip.ts";

const text = (s: string) => new TextEncoder().encode(s);
const when = new Date(2026, 11, 11, 14, 30, 20);

interface Read { name: string; flags: number; method: number; crc: number; size: number; offset: number; data: Uint8Array }

/** Reads an archive back through its end record and central directory, checking each local header. */
function readZip(zip: Uint8Array): Read[] {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50, "end record signature");
  const count = view.getUint16(end + 10, true);
  assert.equal(view.getUint16(end + 8, true), count);
  const cdSize = view.getUint32(end + 12, true);
  const cdOffset = view.getUint32(end + 16, true);
  assert.equal(cdOffset + cdSize, end, "central directory ends where the end record starts");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const files: Read[] = [];
  let at = cdOffset;
  for (let i = 0; i < count; i++) {
    assert.equal(view.getUint32(at, true), 0x02014b50, "central header signature");
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 24, true);
    assert.equal(view.getUint32(at + 20, true), size, "stored: compressed size equals size");
    const nameLen = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    const offset = view.getUint32(at + 42, true);
    const name = decoder.decode(zip.subarray(at + 46, at + 46 + nameLen));
    assert.equal(view.getUint32(offset, true), 0x04034b50, "local header signature");
    assert.equal(view.getUint32(offset + 14, true), crc, "local crc matches central");
    const localName = view.getUint16(offset + 26, true);
    const localExtra = view.getUint16(offset + 28, true);
    const start = offset + 30 + localName + localExtra;
    const data = zip.subarray(start, start + size);
    assert.equal(crc32(data), crc, `crc of ${name}`);
    files.push({ name, flags, method, crc, size, offset, data });
    at += 46 + nameLen + extra + comment;
  }
  assert.equal(at, end);
  return files;
}

test("crc32 matches the standard check value", () => {
  assert.equal(crc32(text("123456789")), 0xcbf43926);
  assert.equal(crc32(new Uint8Array(0)), 0);
});

test("a two-file archive has the right headers, offsets and counts", () => {
  const a = text("{\"hello\": \"world\"}\n");
  const b = new Uint8Array([0, 1, 2, 3, 255, 254]);
  const zip = createZip([{ name: "house.json", data: a, date: when }, { name: "media/p1.bin", data: b, date: when }]);
  const files = readZip(zip);
  assert.deepEqual(files.map((f) => f.name), ["house.json", "media/p1.bin"]);
  assert.equal(files[0]!.offset, 0);
  assert.equal(files[1]!.offset, 30 + "house.json".length + a.length);
  for (const f of files) {
    assert.equal(f.method, 0);
    assert.equal(f.flags & 0x0800, 0x0800);
  }
  assert.deepEqual([...files[1]!.data], [...b]);
  assert.equal(zip.length, 30 * 2 + 10 + 12 + a.length + b.length + 46 * 2 + 10 + 12 + 22);
  // The DOS time and date of 2026-12-11 14:30:20.
  const view = new DataView(zip.buffer);
  assert.equal(view.getUint16(10, true), (14 << 11) | (30 << 5) | 10);
  assert.equal(view.getUint16(12, true), ((2026 - 1980) << 9) | (12 << 5) | 11);
});

test("Arabic names survive as UTF-8 and an empty file works", () => {
  const zip = createZip([
    { name: "plan-تيتا عايدة.svg", data: text("<svg/>"), date: when },
    { name: "empty.txt", data: new Uint8Array(0), date: when },
  ]);
  const files = readZip(zip);
  assert.equal(files[0]!.name, "plan-تيتا عايدة.svg");
  assert.equal(files[1]!.size, 0);
  assert.equal(files[1]!.crc, 0);
});

test("an empty archive is just the end record", () => {
  const zip = createZip([]);
  assert.equal(zip.length, 22);
  assert.deepEqual(readZip(zip), []);
});

test("unsafe paths are cleaned and repeated names refused", () => {
  const files = readZip(createZip([{ name: "../../etc/x.txt", data: text("x"), date: when }, { name: "\\a\\b.txt", data: text("y"), date: when }]));
  assert.deepEqual(files.map((f) => f.name), ["etc/x.txt", "a/b.txt"]);
  assert.throws(() => createZip([{ name: "a.txt", data: text("1") }, { name: "./a.txt", data: text("2") }]));
  assert.throws(() => createZip([{ name: "../", data: text("1") }]));
});
