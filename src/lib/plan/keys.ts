import type { RoomKind } from "./types.ts";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const SUFFIXES = ALPHABET.length ** 4;

function suffix(n: number): string {
  let out = "";
  for (let i = 0; i < 4; i++) {
    out = ALPHABET[n % ALPHABET.length] + out;
    n = Math.floor(n / ALPHABET.length);
  }
  return out;
}

/** A new key such as "kitchen-x7q2" that is not in `taken`. */
export function newRoomKey(
  kind: RoomKind,
  taken: Iterable<string>,
  random: () => number = Math.random,
): string {
  const used = new Set(taken);
  const drawn = random();
  // A broken generator (NaN, Infinity) counts as 0.
  const start = Number.isFinite(drawn)
    ? Math.min(SUFFIXES - 1, Math.max(0, Math.floor(drawn * SUFFIXES)))
    : 0;
  // Counting on from a taken suffix always ends, whatever `random` returns.
  for (let i = 0; i < SUFFIXES; i++) {
    const key = `${kind}-${suffix((start + i) % SUFFIXES)}`;
    if (!used.has(key)) return key;
  }
  throw new Error(`No free room key left for kind "${kind}".`);
}

/** Repeatable generator of numbers in [0, 1) for a given seed text (mulberry32). */
export function seededRandom(seed: string): () => number {
  let a = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    a = Math.imul(a ^ seed.charCodeAt(i), 16777619);
  }
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
