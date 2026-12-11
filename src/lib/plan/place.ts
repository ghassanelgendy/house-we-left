import { centre, rectsOverlap, segmentOffset, sharedWall } from "../geometry/rect.ts";
import { newRoomKey, seededRandom } from "./keys.ts";
import { reachableKeys } from "./walk.ts";
import type {
  Connection, Direction, GraphRoom, Opening, Placement, Rect, Relation, Room, RoomGraph,
  RoomKind, ShapeClass, SizeClass, Wall,
} from "./types.ts";

/** Width and height in grid units for each size class and shape. */
const SIZE_TABLE: Record<SizeClass, Record<ShapeClass, readonly [number, number]>> = {
  tiny:    { square: [2, 2], wide: [3, 2], long: [2, 3], narrow: [2, 3], unknown: [2, 2] },
  small:   { square: [3, 3], wide: [4, 3], long: [3, 4], narrow: [2, 4], unknown: [3, 3] },
  medium:  { square: [4, 4], wide: [6, 4], long: [4, 6], narrow: [2, 6], unknown: [4, 4] },
  large:   { square: [6, 6], wide: [8, 5], long: [5, 8], narrow: [3, 8], unknown: [6, 6] },
  unknown: { square: [4, 4], wide: [6, 4], long: [4, 6], narrow: [2, 6], unknown: [4, 4] },
};

const WALL_OF: Record<Exclude<Direction, "unknown">, Wall> = {
  ahead: "n", right: "e", behind: "s", left: "w",
};
const OPPOSITE: Record<Wall, Wall> = { n: "s", s: "n", e: "w", w: "e" };
/** Order in which walls are tried when the stated one is full; the entrance side is last. */
const FALLBACK: readonly Wall[] = ["n", "e", "w", "s"];

/** The wall of `from` that a relation asks `to` to touch; null when unknown. */
function wallFor(direction: Direction): Wall | null {
  return direction === "unknown" ? null : WALL_OF[direction];
}

/** First free position touching `wall` of `ref`: centred, then sliding out, nearest first. */
function spotOnWall(ref: Rect, wall: Wall, w: number, h: number, placed: Rect[]): Rect | null {
  const flat = wall === "n" || wall === "s";
  const centred = flat ? ref.x + Math.floor((ref.w - w) / 2) : ref.y + Math.floor((ref.h - h) / 2);
  // Limits that keep at least 1 unit of shared wall.
  const min = flat ? ref.x - w + 1 : ref.y - h + 1;
  const max = flat ? ref.x + ref.w - 1 : ref.y + ref.h - 1;
  for (let d = 0; centred + d <= max || centred - d >= min; d++) {
    for (const along of d === 0 ? [centred] : [centred + d, centred - d]) {
      if (along < min || along > max) continue;
      const spot: Rect = flat
        ? { x: along, y: wall === "n" ? ref.y - h : ref.y + ref.h, w, h }
        : { x: wall === "w" ? ref.x - w : ref.x + ref.w, y: along, w, h };
      if (!placed.some((p) => rectsOverlap(spot, p))) return spot;
    }
  }
  return null;
}

function distance(a: Rect, b: Rect): number {
  const ca = centre(a);
  const cb = centre(b);
  return Math.hypot(ca.x - cb.x, ca.y - cb.y);
}

/** Turns a room graph into a plan. The same graph always gives the same plan. */
export function placeRooms(g: RoomGraph, mintKey?: (kind: RoomKind) => string): Placement {
  const specs = new Map<string, GraphRoom>();
  for (const r of g.rooms) if (!specs.has(r.id)) specs.set(r.id, r);
  const entranceId = specs.has(g.entranceRoomId) ? g.entranceRoomId : g.rooms[0]?.id;
  if (entranceId === undefined) return { plan: { rooms: [], openings: [] }, unplaced: [] };

  const taken = new Set<string>();
  // Fields are listed in a fixed order so property order in the input cannot change the keys.
  const random = seededRandom(JSON.stringify([
    g.entranceRoomId,
    g.rooms.map((r) => [r.id, r.name, r.kind, r.size, r.shape]),
    g.relations.map((r) => [r.from, r.to, r.direction, r.connects]),
  ]));
  const keys = new Map<string, string>();
  for (const [id, spec] of specs) {
    const minted = mintKey?.(spec.kind);
    // A caller's key that is already in use is replaced, so keys stay unique.
    const key = minted !== undefined && !taken.has(minted)
      ? minted
      : newRoomKey(spec.kind, taken, random);
    taken.add(key);
    keys.set(id, key);
  }

  /** Placed rooms by graph id, in the order they were placed. */
  const placed = new Map<string, Room>();
  /** For each room but the first: the room it was attached to and how they connect. */
  const attachedTo = new Map<string, { id: string; connects: Connection }>();
  /** Space no room may take; never a host and never part of the plan. */
  const keepOut: Rect[] = [];

  function put(id: string, rect: Rect): void {
    const spec = specs.get(id)!;
    placed.set(id, { key: keys.get(id)!, name: spec.name, kind: spec.kind, ...rect });
  }

  function attach(id: string, refId: string, wall: Wall | null, connects: Connection): void {
    const spec = specs.get(id)!;
    const [w, h] = SIZE_TABLE[spec.size][spec.shape];
    const ref = placed.get(refId)!;
    const all: Rect[] = [...placed.values(), ...keepOut];
    const tries: { hostId: string; wall: Wall }[] = [];
    if (wall) tries.push({ hostId: refId, wall });
    for (const other of FALLBACK) if (other !== wall) tries.push({ hostId: refId, wall: other });
    const others = [...placed.keys()].filter((k) => k !== refId);
    // Array.sort is stable, so equal distances keep placement order.
    others.sort((a, b) => distance(placed.get(a)!, ref) - distance(placed.get(b)!, ref));
    for (const hostId of others) for (const other of FALLBACK) tries.push({ hostId, wall: other });

    for (const t of tries) {
      const spot = spotOnWall(placed.get(t.hostId)!, t.wall, w, h, all);
      if (!spot) continue;
      put(id, spot);
      attachedTo.set(id, { id: t.hostId, connects });
      return;
    }
    // Unreachable: the outermost placed room always has a wall with free space.
    throw new Error(`No free position for room "${id}".`);
  }

  /** Breadth-first over relations (either direction), in input order. */
  function spread(startId: string): void {
    const queue = [startId];
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      for (const rel of g.relations) {
        const other = rel.from === id ? rel.to : rel.to === id ? rel.from : null;
        if (other === null || placed.has(other) || !specs.has(other)) continue;
        const wall = wallFor(rel.direction);
        // `to` lies in `direction` of `from`, so seen from `to` it is the opposite wall.
        attach(other, id, wall && rel.to === id ? OPPOSITE[wall] : wall, rel.connects);
        queue.push(other);
      }
    }
  }

  const first = specs.get(entranceId)!;
  const [w, h] = SIZE_TABLE[first.size][first.shape];
  put(entranceId, { x: 0, y: 0, w, h });
  // The ground just outside the front door stays clear, so no room covers the entrance.
  keepOut.push({ x: Math.floor((w - 1) / 2), y: h, w: 2 - (w % 2), h: 2 });
  spread(entranceId);
  for (const id of specs.keys()) {
    if (placed.has(id)) continue;
    attach(id, entranceId, null, "unknown");
    spread(id);
  }

  const openings: Opening[] = [
    { id: "entrance", type: "entrance", a: keys.get(entranceId)!, b: null, wall: "s", offset: 0.5 },
  ];
  const joined = new Set<string>();
  function addDoor(aId: string, bId: string): void {
    const a = placed.get(aId);
    const b = placed.get(bId);
    const pair = [aId, bId].sort().join("\n");
    const seg = a && b && aId !== bId && !joined.has(pair) ? sharedWall(a, b) : null;
    if (!a || !b || !seg) return;
    joined.add(pair);
    openings.push({
      id: `door-${openings.length}`, type: "door", a: a.key, b: b.key,
      wall: seg.wall, offset: segmentOffset(a, seg),
    });
  }

  for (const [id, host] of attachedTo) {
    if (host.connects !== "none") addDoor(host.id, id);
  }
  for (const rel of g.relations) {
    if (rel.connects === "door" || rel.connects === "open") addDoor(rel.from, rel.to);
  }
  // A room said to have no connection still gets a door when it would otherwise be cut off.
  const rooms = [...specs.keys()].map((id) => placed.get(id)!);
  for (const [id, host] of attachedTo) {
    if (host.connects !== "none") continue;
    if (!reachableKeys({ rooms, openings }).includes(keys.get(id)!)) addDoor(host.id, id);
  }

  return { plan: { rooms, openings }, unplaced: g.relations.filter((rel) => !honoured(rel, placed)) };
}

/** True when `to` touches the wall of `from` that the relation names (any wall if unknown). */
function honoured(rel: Relation, placed: Map<string, Room>): boolean {
  const from = placed.get(rel.from);
  const to = placed.get(rel.to);
  const seg = from && to && rel.from !== rel.to ? sharedWall(from, to) : null;
  if (!seg) return false;
  const wall = wallFor(rel.direction);
  return wall === null || seg.wall === wall;
}
