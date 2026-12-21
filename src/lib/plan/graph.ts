import { LOCALES } from "../i18n/locales.ts";
import { clash, segmentOffset, sharedWall, wallPoint } from "../geometry/rect.ts";
import type { WallSegment } from "../geometry/rect.ts";
import { FURNITURE_KINDS, MAX_FURNITURE_LABEL, MAX_QUICK_ROOMS, MAX_ROOMS, ROOM_KINDS } from "./types.ts";
import type {
  Connection, Direction, FurnitureItem, FurnitureKind, GraphRoom, Opening, Plan, Relation, Room, RoomGraph,
  Rect, ShapeClass, SizeClass, Wall,
} from "./types.ts";

/** The shortest side a room may have, in grid units. */
export const MIN_ROOM_SIDE = 2;

const MAX_NAME = 60;
/** Slack for offsets that are fractions of a wall length. */
const EPSILON = 1e-9;
const WALL_NAMES: Record<Wall, string> = { n: "north", e: "east", s: "south", w: "west" };
const LANGUAGES: readonly RoomGraph["language"][] = [...LOCALES.map((l) => l.code), "mixed"];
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

function checkRoomCount(rooms: unknown[], errors: string[], max: number): void {
  if (rooms.length < 1) errors.push("There must be at least one room.");
  if (rooms.length > max) {
    errors.push(`There are ${rooms.length} rooms; the most allowed is ${max}.`);
  }
}

/** Checks a room graph from the wizard or the model and reports every problem. */
export function validateRoomGraph(
  g: unknown,
): { ok: true; graph: RoomGraph } | { ok: false; errors: string[] } {
  if (!isObj(g)) return { ok: false, errors: ["The room graph must be an object."] };
  const errors: string[] = [];

  const language = g.language;
  if (!oneOf(language, LANGUAGES)) errors.push(`The language must be one of ${LANGUAGES.map((l) => `"${l}"`).join(", ")}.`);

  const rooms: GraphRoom[] = [];
  const ids = new Set<string>();
  const rawRooms = Array.isArray(g.rooms) ? g.rooms : [];
  if (!Array.isArray(g.rooms)) errors.push("The rooms must be a list.");
  else checkRoomCount(rawRooms, errors, MAX_QUICK_ROOMS);
  rawRooms.forEach((r: unknown, i) => {
    const label = `Room ${i + 1}`;
    if (!isObj(r)) return void errors.push(`${label} must be an object.`);
    const { id, size, shape } = r;
    // Only ids must be unique. Two rooms may share a name on purpose (two "bedroom"s).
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

/** True when the point lies inside the rectangle or on its boundary. */
function covers(r: Rect, p: { x: number; y: number }): boolean {
  return p.x >= r.x - EPSILON && p.x <= r.x + r.w + EPSILON
    && p.y >= r.y - EPSILON && p.y <= r.y + r.h + EPSILON;
}

/** True when the opening's point on `a` lies on the shared stretch of wall. */
function onSegment(a: Rect, o: Pick<Opening, "wall" | "offset">, seg: WallSegment): boolean {
  if (o.wall !== seg.wall) return false;
  const p = wallPoint(a, o.wall, o.offset);
  const along = o.wall === "n" || o.wall === "s" ? p.x : p.y;
  return along >= seg.from - EPSILON && along <= seg.to + EPSILON;
}

/** The first other room that covers the point where this opening of `a` sits. */
function blocker(a: Room, o: Pick<Opening, "wall" | "offset">, rooms: Room[]): Room | undefined {
  const p = wallPoint(a, o.wall, o.offset);
  return rooms.find((r) => r.key !== a.key && covers(r, p));
}

/**
 * Checks a drawn plan and reports every problem: the shape of the data, rooms
 * that overlap, and openings that do not sit where the rooms really are.
 */
export function validatePlan(
  p: unknown,
): { ok: true; plan: Plan } | { ok: false; errors: string[] } {
  if (!isObj(p)) return { ok: false, errors: ["The plan must be an object."] };
  const errors: string[] = [];

  const rooms: Room[] = [];
  const keys = new Set<string>();
  const rawRooms = Array.isArray(p.rooms) ? p.rooms : [];
  if (!Array.isArray(p.rooms)) errors.push("The rooms must be a list.");
  else checkRoomCount(rawRooms, errors, MAX_ROOMS);
  rawRooms.forEach((r: unknown, i) => {
    const label = `Room ${i + 1}`;
    if (!isObj(r)) return void errors.push(`${label} must be an object.`);
    const { key, x, y, w, h } = r;
    if (!isText(key)) errors.push(`${label} needs a key.`);
    else if (keys.has(key)) errors.push(`${label} repeats the key "${key}".`);
    else keys.add(key);
    const named = nameAndKind(r, label, errors);
    const placed = Number.isInteger(x) && Number.isInteger(y);
    const sized = Number.isInteger(w) && Number.isInteger(h)
      && (w as number) >= MIN_ROOM_SIDE && (h as number) >= MIN_ROOM_SIDE;
    if (!placed) errors.push(`${label} needs whole-number x and y.`);
    if (!sized) {
      errors.push(`${label} needs a whole-number width and height of at least ${MIN_ROOM_SIDE}.`);
    }
    if (isText(key) && named && placed && sized) {
      rooms.push({ key, ...named, x: x as number, y: y as number, w: w as number, h: h as number });
    }
  });
  rooms.forEach((a, i) => {
    for (const b of rooms.slice(i + 1)) {
      if (clash(a, b)) errors.push(`Rooms "${a.key}" and "${b.key}" overlap.`);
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
      const opening: Opening = { id, type, a, b, wall, offset };
      openings.push(opening);
      checkOpeningPlace(opening, label, rooms, errors);
    }
  });
  if (entrances !== 1) errors.push(`A plan needs exactly one entrance; this one has ${entrances}.`);

  let furniture: FurnitureItem[] | undefined;
  if (p.furniture !== undefined) {
    if (!Array.isArray(p.furniture)) {
      errors.push("The furniture must be a list.");
    } else if (p.furniture.length > 60) {
      errors.push("At most 60 pieces of furniture are allowed.");
    } else {
      furniture = [];
      for (let i = 0; i < p.furniture.length; i++) {
        const f = p.furniture[i];
        if (!isObj(f)) { errors.push(`Furniture ${i + 1} must be an object.`); continue; }
        const { id, roomKey, kind, u, v, rot, label } = f;
        if (!isText(id) || !isText(roomKey) || !keys.has(roomKey)) {
          errors.push(`Furniture ${i + 1} needs an id and a valid roomKey.`);
          continue;
        }
        if (typeof kind !== "string" || !FURNITURE_KINDS.includes(kind as FurnitureKind)) {
          errors.push(`Furniture ${i + 1} has an unknown kind.`);
          continue;
        }
        if (typeof u !== "number" || typeof v !== "number" || u < 0 || u > 1 || v < 0 || v > 1) {
          errors.push(`Furniture ${i + 1} needs u and v between 0 and 1.`);
          continue;
        }
        if (rot !== 0 && rot !== 90 && rot !== 180 && rot !== 270) {
          errors.push(`Furniture ${i + 1} needs rot of 0, 90, 180, or 270.`);
          continue;
        }
        if (label !== undefined && (typeof label !== "string" || label.length < 1 || label.length > MAX_FURNITURE_LABEL || /[\u0000-\u001f]/.test(label))) {
          errors.push(`Furniture ${i + 1} has a name that is empty, too long (over ${MAX_FURNITURE_LABEL}) or has control characters.`);
          continue;
        }
        furniture.push({ id, roomKey, kind: kind as FurnitureKind, u, v, rot, ...(label !== undefined && kind === "custom" ? { label } : {}) });
      }
    }
  }

  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, plan: furniture !== undefined ? { rooms, openings, furniture } : { rooms, openings } };
}

/** Checks that an opening sits on a wall its rooms really share, or on a free outside wall. */
function checkOpeningPlace(o: Opening, label: string, rooms: Room[], errors: string[]): void {
  const a = rooms.find((r) => r.key === o.a);
  // A room that failed its own checks has been reported already.
  if (!a) return;
  const side = `the ${WALL_NAMES[o.wall]} wall of room "${a.key}"`;
  if (o.type === "entrance") {
    if (o.b !== null) {
      errors.push(`${label} is the entrance of room "${a.key}", so it must lead outside, not to room "${o.b}".`);
      return;
    }
    const other = blocker(a, o, rooms);
    if (other) errors.push(`${label}, the entrance on ${side}, is blocked by room "${other.key}".`);
    return;
  }
  if (o.b === null) return;
  const b = rooms.find((r) => r.key === o.b);
  if (!b) return;
  const seg = sharedWall(a, b);
  if (!seg) {
    errors.push(`${label} joins rooms "${a.key}" and "${b.key}", but they do not share a wall.`);
  } else if (seg.wall !== o.wall) {
    errors.push(
      `${label} is on ${side}, but room "${b.key}" is on its ${WALL_NAMES[seg.wall]} wall.`,
    );
  } else if (!onSegment(a, o, seg)) {
    errors.push(`${label} is on ${side}, but not on the part of it that room "${b.key}" touches.`);
  }
}

/** Entrance offset moved to the nearest free point of its wall, in half-unit steps. */
function freeOffset(a: Room, o: Opening, rooms: Room[]): number {
  if (!blocker(a, o, rooms)) return o.offset;
  const length = o.wall === "n" || o.wall === "s" ? a.w : a.h;
  const at = o.offset * length;
  // Corners are skipped: a door needs wall on both sides of it.
  for (let d = 0.5; at - d > 0 || at + d < length; d += 0.5) {
    for (const along of [at - d, at + d]) {
      if (along <= 0 || along >= length) continue;
      const offset = along / length;
      if (!blocker(a, { wall: o.wall, offset }, rooms)) return offset;
    }
  }
  return o.offset;
}

/**
 * Puts openings back where the rooms now are, after rooms were moved or
 * resized. Returns a copy; the plan passed in is not changed.
 *
 * A door or window between two rooms is dropped when the rooms no longer
 * share a wall, and moved to the middle of the shared stretch when it has
 * fallen off it. The entrance is always kept; when another room now covers
 * it, it moves to the nearest free point on the same wall, if there is one.
 */
export function repairOpenings(plan: Plan): Plan {
  const rooms = plan.rooms.map((r) => ({ ...r }));
  const byKey = new Map(rooms.map((r) => [r.key, r]));
  const openings: Opening[] = [];
  for (const o of plan.openings) {
    const a = byKey.get(o.a);
    if (o.type === "entrance") {
      openings.push(a && o.b === null ? { ...o, offset: freeOffset(a, o, rooms) } : { ...o });
      continue;
    }
    if (o.b === null) {
      openings.push({ ...o });
      continue;
    }
    const b = byKey.get(o.b);
    const seg = a && b && a !== b ? sharedWall(a, b) : null;
    if (!a || !seg) continue;
    openings.push(
      onSegment(a, o, seg) ? { ...o } : { ...o, wall: seg.wall, offset: segmentOffset(a, seg) },
    );
  }
  const furniture = plan.furniture
    ?.filter((f) => byKey.has(f.roomKey))
    .map((f) => ({ ...f }));
  return furniture !== undefined ? { rooms, openings, furniture } : { rooms, openings };
}
