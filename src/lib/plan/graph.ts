import { rectsOverlap } from "../geometry/rect.ts";
import { MAX_ROOMS, ROOM_KINDS } from "./types.ts";
import type {
  Connection, Direction, GraphRoom, Opening, Plan, Relation, Room, RoomGraph,
  ShapeClass, SizeClass, Wall,
} from "./types.ts";

const MAX_NAME = 60;
const LANGUAGES: readonly RoomGraph["language"][] = ["ar", "en", "mixed"];
const SIZES: readonly SizeClass[] = ["tiny", "small", "medium", "large", "unknown"];
const SHAPES: readonly ShapeClass[] = ["square", "wide", "long", "narrow", "unknown"];
const DIRECTIONS: readonly Direction[] = ["left", "right", "ahead", "behind", "unknown"];
const CONNECTIONS: readonly Connection[] = ["door", "open", "window", "none", "unknown"];
const WALLS: readonly Wall[] = ["n", "e", "s", "w"];
const OPENING_TYPES: readonly Opening["type"][] = ["door", "window", "entrance"];

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isText(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[]): v is T {
  return typeof v === "string" && (allowed as readonly string[]).includes(v);
}

/** Checks the name and kind every room has; returns them when both are fine. */
function nameAndKind(r: Obj, label: string, errors: string[]): Pick<Room, "name" | "kind"> | null {
  const { name, kind } = r;
  if (typeof name !== "string") errors.push(`${label} needs a name.`);
  else if (name.length > MAX_NAME) errors.push(`${label} has a name longer than ${MAX_NAME} characters.`);
  if (!oneOf(kind, ROOM_KINDS)) errors.push(`${label} has an unknown kind.`);
  return typeof name === "string" && name.length <= MAX_NAME && oneOf(kind, ROOM_KINDS)
    ? { name, kind }
    : null;
}

function checkRoomCount(rooms: unknown[], errors: string[]): void {
  if (rooms.length < 1) errors.push("There must be at least one room.");
  if (rooms.length > MAX_ROOMS) {
    errors.push(`There are ${rooms.length} rooms; the most allowed is ${MAX_ROOMS}.`);
  }
}

/** Checks a room graph from the wizard or the model and reports every problem. */
export function validateRoomGraph(
  g: unknown,
): { ok: true; graph: RoomGraph } | { ok: false; errors: string[] } {
  if (!isObj(g)) return { ok: false, errors: ["The room graph must be an object."] };
  const errors: string[] = [];

  const language = g.language;
  if (!oneOf(language, LANGUAGES)) errors.push('The language must be "ar", "en" or "mixed".');

  const rooms: GraphRoom[] = [];
  const ids = new Set<string>();
  const rawRooms = Array.isArray(g.rooms) ? g.rooms : [];
  if (!Array.isArray(g.rooms)) errors.push("The rooms must be a list.");
  else checkRoomCount(rawRooms, errors);
  rawRooms.forEach((r: unknown, i) => {
    const label = `Room ${i + 1}`;
    if (!isObj(r)) return void errors.push(`${label} must be an object.`);
    const { id, size, shape } = r;
    if (!isText(id)) errors.push(`${label} needs an id.`);
    else if (ids.has(id)) errors.push(`${label} repeats the id "${id}".`);
    else ids.add(id);
    const named = nameAndKind(r, label, errors);
    if (!oneOf(size, SIZES)) errors.push(`${label} has an unknown size.`);
    if (!oneOf(shape, SHAPES)) errors.push(`${label} has an unknown shape.`);
    if (isText(id) && named && oneOf(size, SIZES) && oneOf(shape, SHAPES)) {
      rooms.push({ id, ...named, size, shape });
    }
  });

  const relations: Relation[] = [];
  const rawRelations = Array.isArray(g.relations) ? g.relations : [];
  if (!Array.isArray(g.relations)) errors.push("The relations must be a list.");
  rawRelations.forEach((r: unknown, i) => {
    const label = `Relation ${i + 1}`;
    if (!isObj(r)) return void errors.push(`${label} must be an object.`);
    const { from, to, direction, connects, evidence } = r;
    const before = errors.length;
    for (const [end, id] of [["from", from], ["to", to]] as const) {
      if (!isText(id)) errors.push(`${label} needs a "${end}" room id.`);
      else if (!ids.has(id)) errors.push(`${label} points ${end} a room "${id}" that does not exist.`);
    }
    if (isText(from) && from === to) errors.push(`${label} relates room "${from}" to itself.`);
    if (!oneOf(direction, DIRECTIONS)) errors.push(`${label} has an unknown direction.`);
    if (!oneOf(connects, CONNECTIONS)) errors.push(`${label} has an unknown "connects" value.`);
    if (typeof evidence !== "string") errors.push(`${label} needs evidence text (it may be empty).`);
    if (
      errors.length === before && isText(from) && isText(to) && oneOf(direction, DIRECTIONS)
      && oneOf(connects, CONNECTIONS) && typeof evidence === "string"
    ) {
      relations.push({ from, to, direction, connects, evidence });
    }
  });

  const entranceRoomId = g.entranceRoomId;
  if (!isText(entranceRoomId)) errors.push("The entrance room id is missing.");
  else if (!ids.has(entranceRoomId)) {
    errors.push(`The entrance room "${entranceRoomId}" does not exist.`);
  }

  // Relations count in both directions when asking whether the house holds together.
  const start = isText(entranceRoomId) && ids.has(entranceRoomId) ? entranceRoomId : [...ids][0];
  const reached = new Set<string>(start === undefined ? [] : [start]);
  const queue = [...reached];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const rel of relations) {
      const next = rel.from === id ? rel.to : rel.to === id ? rel.from : null;
      if (next === null || reached.has(next)) continue;
      reached.add(next);
      queue.push(next);
    }
  }
  for (const id of ids) {
    if (!reached.has(id)) errors.push(`Room "${id}" is not connected to the rest of the house.`);
  }

  const unclear = g.unclear;
  if (!Array.isArray(unclear) || !unclear.every((u): u is string => typeof u === "string")) {
    errors.push("The unclear notes must be a list of text.");
  }

  if (
    errors.length > 0 || !oneOf(language, LANGUAGES) || !isText(entranceRoomId)
    || !Array.isArray(unclear)
  ) {
    return { ok: false, errors };
  }
  return { ok: true, graph: { language, entranceRoomId, rooms, relations, unclear: [...unclear] } };
}

/** Checks a drawn plan and reports every problem. */
export function validatePlan(
  p: unknown,
): { ok: true; plan: Plan } | { ok: false; errors: string[] } {
  if (!isObj(p)) return { ok: false, errors: ["The plan must be an object."] };
  const errors: string[] = [];

  const rooms: Room[] = [];
  const keys = new Set<string>();
  const rawRooms = Array.isArray(p.rooms) ? p.rooms : [];
  if (!Array.isArray(p.rooms)) errors.push("The rooms must be a list.");
  else checkRoomCount(rawRooms, errors);
  rawRooms.forEach((r: unknown, i) => {
    const label = `Room ${i + 1}`;
    if (!isObj(r)) return void errors.push(`${label} must be an object.`);
    const { key, x, y, w, h } = r;
    if (!isText(key)) errors.push(`${label} needs a key.`);
    else if (keys.has(key)) errors.push(`${label} repeats the key "${key}".`);
    else keys.add(key);
    const named = nameAndKind(r, label, errors);
    const placed = Number.isInteger(x) && Number.isInteger(y);
    const sized = Number.isInteger(w) && Number.isInteger(h) && (w as number) >= 1 && (h as number) >= 1;
    if (!placed) errors.push(`${label} needs whole-number x and y.`);
    if (!sized) errors.push(`${label} needs a whole-number width and height of at least 1.`);
    if (isText(key) && named && placed && sized) {
      rooms.push({ key, ...named, x: x as number, y: y as number, w: w as number, h: h as number });
    }
  });
  rooms.forEach((a, i) => {
    for (const b of rooms.slice(i + 1)) {
      if (rectsOverlap(a, b)) errors.push(`Rooms "${a.key}" and "${b.key}" overlap.`);
    }
  });

  const openings: Opening[] = [];
  const ids = new Set<string>();
  const rawOpenings = Array.isArray(p.openings) ? p.openings : [];
  if (!Array.isArray(p.openings)) errors.push("The openings must be a list.");
  let entrances = 0;
  rawOpenings.forEach((o: unknown, i) => {
    const label = `Opening ${i + 1}`;
    if (!isObj(o)) return void errors.push(`${label} must be an object.`);
    const { id, type, a, b, wall, offset } = o;
    const before = errors.length;
    if (!isText(id)) errors.push(`${label} needs an id.`);
    else if (ids.has(id)) errors.push(`${label} repeats the id "${id}".`);
    else ids.add(id);
    if (!oneOf(type, OPENING_TYPES)) errors.push(`${label} must be a door, a window or the entrance.`);
    else if (type === "entrance") entrances++;
    if (!isText(a)) errors.push(`${label} needs a room.`);
    else if (!keys.has(a)) errors.push(`${label} is on a room "${a}" that does not exist.`);
    if (b !== null && !isText(b)) errors.push(`${label} must lead to a room or to outside (null).`);
    else if (b !== null && !keys.has(b)) errors.push(`${label} leads to a room "${b}" that does not exist.`);
    else if (b !== null && b === a) errors.push(`${label} leads from room "${b}" to itself.`);
    if (!oneOf(wall, WALLS)) errors.push(`${label} must be on wall n, e, s or w.`);
    const along = typeof offset === "number" && offset >= 0 && offset <= 1;
    if (!along) errors.push(`${label} needs an offset between 0 and 1.`);
    if (
      errors.length === before && isText(id) && oneOf(type, OPENING_TYPES) && isText(a)
      && (b === null || isText(b)) && oneOf(wall, WALLS) && along
    ) {
      openings.push({ id, type, a, b, wall, offset });
    }
  });
  if (entrances !== 1) errors.push(`A plan needs exactly one entrance; this one has ${entrances}.`);

  return errors.length > 0 ? { ok: false, errors } : { ok: true, plan: { rooms, openings } };
}
