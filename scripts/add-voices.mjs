/**
 * Switches on the example house's voice notes: npm run add-voices
 * Checks each recording in public/demo/audio, then writes its real length and
 * "ready" into src/demo/house.ts. A clip that is missing stays pending.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const AUDIO = new URL("../public/demo/audio/", import.meta.url);
const HOUSE = new URL("../src/demo/house.ts", import.meta.url);
const CLIPS = ["aida-kitchen", "aida-pantry", "aida-bedroom", "hany-salon", "karim-children", "laila-hall"];
const MAX_BYTES = 1024 * 1024;
const MIN_SECONDS = 5;
const MAX_SECONDS = 30;

/** The first box of a type directly inside a stretch of an MP4 file. */
function box(buf, type) {
  let at = 0;
  while (at + 8 <= buf.length) {
    let size = buf.readUInt32BE(at);
    let head = 8;
    if (size === 1 && at + 16 <= buf.length) {
      size = Number(buf.readBigUInt64BE(at + 8));
      head = 16;
    } else if (size === 0) size = buf.length - at;
    if (size < head) return null;
    if (buf.toString("latin1", at + 4, at + 8) === type) return buf.subarray(at + head, at + size);
    at += size;
  }
  return null;
}

/** Length in seconds, or a sentence saying what is wrong with the file. */
function inspect(buf) {
  if (buf.length > MAX_BYTES) return `is ${(buf.length / MAX_BYTES).toFixed(1)} MB; the limit is 1 MB. Shorten it or export at a lower quality.`;
  const moov = box(buf, "ftyp") ? box(buf, "moov") : null;
  const mvhd = moov ? box(moov, "mvhd") : null;
  if (!mvhd || mvhd.length < 32) return "is not an M4A file. Export it from the recorder as M4A (AAC); renaming it is not enough.";
  if (!moov.includes("mp4a")) return "is not AAC, so some browsers cannot play it. On iPhone: Settings, Voice Memos, Audio Quality, Compressed.";
  const long = mvhd[0] === 1;
  const scale = mvhd.readUInt32BE(long ? 20 : 12);
  const units = long ? Number(mvhd.readBigUInt64BE(24)) : mvhd.readUInt32BE(16);
  const seconds = Math.round(units / scale);
  if (!(seconds >= MIN_SECONDS && seconds <= MAX_SECONDS)) return `lasts ${seconds} s; it should be ${MIN_SECONDS} to ${MAX_SECONDS} s.`;
  return seconds;
}

function swap(text, pattern, to, clip) {
  if (!pattern.test(text)) throw new Error(`Could not find ${clip} in src/demo/house.ts; nothing was written.`);
  return text.replace(pattern, to);
}

let source = readFileSync(HOUSE, "utf8");
let ready = 0;
let wrong = 0;
for (const clip of CLIPS) {
  const file = new URL(`${clip}.m4a`, AUDIO);
  const found = existsSync(file) ? inspect(readFileSync(file)) : null;
  if (typeof found === "string") {
    wrong++;
    console.log(`FIX      ${clip}.m4a ${found}`);
  } else if (found === null) console.log(`MISSING  ${clip}.m4a`);
  else {
    ready++;
    console.log(`READY    ${clip}.m4a, ${found} s`);
    source = swap(source, new RegExp(`(voice\\("p-${clip}", \\w+, "\\w+", [\\d.]+, [\\d.]+, )\\d+`), `$1${found}`, clip);
  }
  source = swap(
    source,
    new RegExp(`("audio/${clip}\\.m4a": \\{ status: ")\\w+`),
    `$1${typeof found === "number" ? "ready" : "pending"}`,
    clip,
  );
}
writeFileSync(HOUSE, source);
console.log(`\n${ready} of ${CLIPS.length} voice notes are on.${ready ? " Next: npm run check" : " Save the recordings in public/demo/audio."}`);
if (wrong) process.exitCode = 1;
