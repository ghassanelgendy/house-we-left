/**
 * Reads a Bedrock Converse response and returns the RoomGraph from its
 * `record_rooms` tool call, checked by validateRoomGraph. Never throws.
 *
 * Nothing is changed silently. The only repairs are ones the schema itself
 * allows, and each one is written to `notes`:
 *   - an enum value the schema does not know becomes "unknown" (size, shape,
 *     direction, connects), "other" (kind) or "mixed" (language);
 *   - fields the schema does not have are dropped;
 *   - rooms past MAX_QUICK_ROOMS are dropped, with the relations that name them;
 *   - a room repeated with the same id and the same fields is kept once;
 *   - evidence longer than MAX_EVIDENCE is shortened; `unclear` past
 *     MAX_UNCLEAR items, or items that are not text, are dropped.
 * Anything else (a wrong type, a missing field, a repeated id with other
 * fields, a relation to a missing room) is left for the validator to refuse.
 */
import { validateRoomGraph } from "../plan/graph.ts";
import { MAX_QUICK_ROOMS, ROOM_KINDS } from "../plan/types.ts";
import type { RoomGraph } from "../plan/types.ts";
import {
  CONNECTIONS, DIRECTIONS, LANGUAGES, MAX_EVIDENCE, MAX_UNCLEAR, SHAPE_CLASSES, SIZE_CLASSES, TOOL_NAME,
} from "./prompt.ts";

export type ParsedOutput = { graph: RoomGraph; notes: string[] } | { error: string };

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** A string outside `allowed` becomes `fallback` (noted); anything else is returned as it is. */
function enumOr(v: unknown, allowed: readonly string[], fallback: string, label: string, notes: string[]): unknown {
  if (typeof v !== "string" || allowed.includes(v)) return v;
  notes.push(`${label}: "${v.slice(0, 40)}" is not a known value; used "${fallback}".`);
  return fallback;
}

/** The input of the record_rooms tool call, or why there is none. */
function toolInput(raw: unknown): { input: unknown } | { error: string } {
  if (!isObj(raw)) return { error: "The model's answer is not an object." };
  if (raw.stopReason === "max_tokens") return { error: "The model's answer was cut off." };
  const output = raw.output;
  const message = isObj(output) ? output.message : undefined;
  const content = isObj(message) ? message.content : undefined;
  if (!Array.isArray(content)) return { error: "The model's answer has no message content." };
  for (const block of content) {
    if (!isObj(block) || !isObj(block.toolUse)) continue;
    if (block.toolUse.name !== TOOL_NAME) continue;
    return { input: block.toolUse.input };
  }
  return { error: `The model did not call ${TOOL_NAME}.` };
}

function cleanRooms(raw: unknown, notes: string[]): { rooms: unknown; dropped: Set<string> } {
  const dropped = new Set<string>();
  if (!Array.isArray(raw)) return { rooms: raw, dropped };
  const rooms: unknown[] = [];
  const seen = new Map<string, string>();
  raw.forEach((r: unknown, i) => {
    if (!isObj(r)) return void rooms.push(r);
    const label = `Room ${i + 1}`;
    const room = {
      id: r.id,
      name: typeof r.name === "string" ? r.name.trim() : r.name,
      kind: enumOr(r.kind, ROOM_KINDS, "other", `${label} kind`, notes),
      size: enumOr(r.size, SIZE_CLASSES, "unknown", `${label} size`, notes),
      shape: enumOr(r.shape, SHAPE_CLASSES, "unknown", `${label} shape`, notes),
    };
    const extra = Object.keys(r).filter((k) => !(k in room));
    if (extra.length > 0) notes.push(`${label}: dropped extra fields ${extra.join(", ")}.`);
    const same = JSON.stringify(room);
    if (typeof room.id === "string" && seen.get(room.id) === same) {
      notes.push(`${label} repeats room "${room.id}" exactly; kept once.`);
      return;
    }
    if (typeof room.id === "string" && !seen.has(room.id)) seen.set(room.id, same);
    if (rooms.length >= MAX_QUICK_ROOMS) {
      if (typeof room.id === "string") dropped.add(room.id);
      return;
    }
    rooms.push(room);
  });
  if (dropped.size > 0) {
    notes.push(`Dropped ${dropped.size} room(s) past the limit of ${MAX_QUICK_ROOMS}: ${[...dropped].join(", ")}.`);
  }
  return { rooms, dropped };
}

function cleanRelations(raw: unknown, dropped: Set<string>, notes: string[]): unknown {
  if (!Array.isArray(raw)) return raw;
  const relations: unknown[] = [];
  let cut = 0;
  raw.forEach((r: unknown, i) => {
    if (!isObj(r)) return void relations.push(r);
    const label = `Relation ${i + 1}`;
    if ((typeof r.from === "string" && dropped.has(r.from)) || (typeof r.to === "string" && dropped.has(r.to))) {
      cut++;
      return;
    }
    let evidence = r.evidence;
    if (typeof evidence === "string" && [...evidence].length > MAX_EVIDENCE) {
      evidence = [...evidence].slice(0, MAX_EVIDENCE).join("");
      notes.push(`${label}: evidence shortened to ${MAX_EVIDENCE} characters.`);
    }
    const relation = {
      from: r.from,
      to: r.to,
      direction: enumOr(r.direction, DIRECTIONS, "unknown", `${label} direction`, notes),
      connects: enumOr(r.connects, CONNECTIONS, "unknown", `${label} connects`, notes),
      evidence,
    };
    const extra = Object.keys(r).filter((k) => !(k in relation));
    if (extra.length > 0) notes.push(`${label}: dropped extra fields ${extra.join(", ")}.`);
    relations.push(relation);
  });
  if (cut > 0) notes.push(`Dropped ${cut} relation(s) to rooms past the limit.`);
  return relations;
}

function cleanUnclear(raw: unknown, notes: string[]): unknown {
  if (raw === undefined) {
    notes.push("No unclear list; used an empty one.");
    return [];
  }
  if (!Array.isArray(raw)) return raw;
  const texts = raw.filter((u): u is string => typeof u === "string" && u.trim() !== "").map((u) => u.trim());
  if (texts.length < raw.length) notes.push(`Dropped ${raw.length - texts.length} unclear item(s) that were not text.`);
  if (texts.length > MAX_UNCLEAR) notes.push(`Kept the first ${MAX_UNCLEAR} unclear items.`);
  return texts.slice(0, MAX_UNCLEAR);
}

/** The RoomGraph inside a Converse response, or a plain-English reason it cannot be used. */
export function parseModelOutput(raw: unknown): ParsedOutput {
  try {
    const found = toolInput(raw);
    if ("error" in found) return found;
    const input = found.input;
    if (!isObj(input)) return { error: `The ${TOOL_NAME} input is not an object.` };

    const notes: string[] = [];
    const known = ["language", "entranceRoomId", "rooms", "relations", "unclear"];
    const extra = Object.keys(input).filter((k) => !known.includes(k));
    if (extra.length > 0) notes.push(`Dropped extra fields ${extra.join(", ")}.`);

    const { rooms, dropped } = cleanRooms(input.rooms, notes);
    const candidate = {
      language: enumOr(input.language, LANGUAGES, "mixed", "Language", notes),
      entranceRoomId: input.entranceRoomId,
      rooms,
      relations: cleanRelations(input.relations, dropped, notes),
      unclear: cleanUnclear(input.unclear, notes),
    };
    const checked = validateRoomGraph(candidate);
    if (!checked.ok) return { error: checked.errors.join(" ") };
    return { graph: checked.graph, notes };
  } catch {
    // Getters or proxies in a hand-made object; a real response is plain JSON.
    return { error: "The model's answer could not be read." };
  }
}
