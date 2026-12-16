import { MAX_QUICK_ROOMS } from "./types.ts";
import type { Direction, GraphRoom, Relation, RoomGraph, RoomKind, SizeClass } from "./types.ts";

export type WizardAnswer = {
  name: string;
  kind: RoomKind;
  size: SizeClass;
  /** Id of an earlier answer ("r1" is the first answer); null for the first room. */
  nextTo: string | null;
  direction: Direction;
};

/** The longest room name, the same limit validateRoomGraph checks. */
const MAX_NAME = 60;

/** The graph id of the answer at `index` (0-based): "r1", "r2", ... */
export function answerId(index: number): string {
  return `r${index + 1}`;
}

function cleanName(name: string): string {
  let out = "";
  for (const ch of name.trim()) {
    if (out.length + ch.length > MAX_NAME) break;
    out += ch;
  }
  return out.trimEnd();
}

/** 0-based index of the answer an id names, when it comes before `before`; else null. */
function earlierIndex(id: string | null, before: number): number | null {
  const match = typeof id === "string" ? /^r([1-9]\d*)$/.exec(id) : null;
  if (!match) return null;
  const index = Number(match[1]) - 1;
  return index < before ? index : null;
}

/**
 * Turns the wizard's answers into a room graph. The first answer is the room
 * with the front door. Answers after the first MAX_QUICK_ROOMS are left out.
 */
export function graphFromAnswers(answers: WizardAnswer[]): RoomGraph {
  const rooms: GraphRoom[] = [];
  const relations: Relation[] = [];
  answers.slice(0, MAX_QUICK_ROOMS).forEach((answer, i) => {
    rooms.push({
      id: answerId(i), name: cleanName(answer.name), kind: answer.kind,
      size: answer.size, shape: "unknown",
    });
    if (i === 0) return;
    // An answer that names no earlier room hangs off the one before it.
    const from = earlierIndex(answer.nextTo, i) ?? i - 1;
    relations.push({
      from: answerId(from), to: answerId(i), direction: answer.direction,
      connects: "door", evidence: "",
    });
  });
  return { language: "en", entranceRoomId: answerId(0), rooms, relations, unclear: [] };
}

/** Lower case, with Arabic spelling variants and vowel marks folded together. */
function fold(name: string): string {
  return name
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");
}

/**
 * Checked in order: the specific words come before the general ones, so
 * "bathroom" is not read as "room" and "غرفة المعيشة" is not read as a bedroom.
 * Arabic patterns are written in folded spelling (see `fold`).
 */
const KIND_WORDS: readonly (readonly [RoomKind, RegExp])[] = [
  ["kitchen", /kitchen|مطبخ/],
  ["bathroom", /bath|toilet|restroom|washroom|shower|lavatory|\bwc\b|حمام|تواليت|دوره مياه|مرحاض/],
  ["balcony", /balcon|terrace|veranda|بلكون|شرفه|تراس|فراند/],
  ["garden", /garden|yard|جنين|حديق|حوش/],
  ["stairs", /stair|سلم|درج/],
  ["storage", /stor(e|age)|pantry|closet|cellar|مخزن|كرار|خزين/],
  ["living", /living|salon|saloon|lounge|sitting|dining|reception|صالون|صاله|معيش|جلوس|سفره|ريسبشن|انتريه/],
  ["hall", /hall|corridor|passage|entrance|entry|foyer|lobby|طرقه|مدخل|ممر|دهليز/],
  ["bedroom", /bed|room|اوضه|اوده|غرفه|حجره|نوم/],
];

/** A best guess at the kind of room from what the visitor called it; "other" when unsure. */
export function guessKind(name: string): RoomKind {
  const folded = fold(name);
  for (const [kind, words] of KIND_WORDS) {
    if (words.test(folded)) return kind;
  }
  return "other";
}
