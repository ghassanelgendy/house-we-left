import { test } from "node:test";
import assert from "node:assert/strict";
import { rectsOverlap, sharedWall, wallPoint } from "../geometry/rect.ts";
import { validatePlan } from "./graph.ts";
import { placeRooms } from "./place.ts";
import { reachableKeys } from "./walk.ts";
import { ROOM_KINDS } from "./types.ts";
import type {
  Connection, Direction, GraphRoom, Placement, Relation, Room, RoomGraph, ShapeClass,
  SizeClass, Wall,
} from "./types.ts";

const SIZES: SizeClass[] = ["tiny", "small", "medium", "large", "unknown"];
const SHAPES: ShapeClass[] = ["square", "wide", "long", "narrow", "unknown"];
const DIRECTIONS: Direction[] = ["left", "right", "ahead", "behind", "unknown"];
const CONNECTIONS: Connection[] = ["door", "open", "window", "none", "unknown"];
const WALL_OF: Record<Direction, Wall | null> = {
  ahead: "n", right: "e", behind: "s", left: "w", unknown: null,
};

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomGraph(seed: number): RoomGraph {
  const random = mulberry32(seed);
  const int = (n: number) => Math.floor(random() * n);
  const pick = <T>(list: readonly T[]): T => list[int(list.length)];
  const count = 1 + int(20);
  const rooms: GraphRoom[] = [];
  const relations: Relation[] = [];
  const relate = (a: string, b: string) => {
    relations.push({ from: a, to: b, direction: pick(DIRECTIONS), connects: pick(CONNECTIONS), evidence: "" });
  };
  for (let i = 0; i < count; i++) {
    rooms.push({ id: `r${i + 1}`, name: `Room ${i + 1}`, kind: pick(ROOM_KINDS), size: pick(SIZES), shape: pick(SHAPES) });
    // Tie every room to an earlier one, in either direction, so the graph is connected.
    if (i > 0) {
      const earlier = rooms[int(i)].id;
      if (random() < 0.5) relate(earlier, rooms[i].id);
      else relate(rooms[i].id, earlier);
    }
  }
  for (let extra = int(count); extra > 0; extra--) {
    const a = pick(rooms).id;
    const b = pick(rooms).id;
    if (a !== b) relate(a, b);
  }
  return { language: "en", entranceRoomId: pick(rooms).id, rooms, relations, unclear: [] };
}

function single(id: string, name: string, kind: GraphRoom["kind"]): GraphRoom {
  return { id, name, kind, size: "medium", shape: "square" };
}

function rel(from: string, to: string, direction: Direction, connects: Connection = "door"): Relation {
  return { from, to, direction, connects, evidence: "" };
}

/** Graph rooms and plan rooms are in the same order. */
function roomOf(g: RoomGraph, placement: Placement, id: string): Room {
  return placement.plan.rooms[g.rooms.findIndex((r) => r.id === id)];
}

function isHonoured(g: RoomGraph, placement: Placement, r: Relation): boolean {
  const seg = sharedWall(roomOf(g, placement, r.from), roomOf(g, placement, r.to));
  const wall = WALL_OF[r.direction];
  return seg !== null && (wall === null || seg.wall === wall);
}

function checkInvariants(g: RoomGraph, label: string): Placement {
  const placement = placeRooms(g);
  const { plan, unplaced } = placement;
  const rooms = plan.rooms;

  const valid = validatePlan(plan);
  assert.ok(valid.ok, `${label}: ${valid.ok ? "" : valid.errors.join(" ")}`);
  assert.equal(rooms.length, g.rooms.length, `${label}: room count`);
  assert.equal(new Set(rooms.map((r) => r.key)).size, rooms.length, `${label}: unique keys`);

  for (const [i, a] of rooms.entries()) {
    assert.match(a.key, new RegExp(`^${g.rooms[i].kind}-[a-z0-9]{4}$`), `${label}: key format`);
    assert.ok(Number.isInteger(a.w) && Number.isInteger(a.h) && a.w >= 2 && a.h >= 2, `${label}: size of ${a.key}`);
    assert.ok(Number.isInteger(a.x) && Number.isInteger(a.y), `${label}: position of ${a.key}`);
    for (const b of rooms.slice(i + 1)) {
      assert.ok(!rectsOverlap(a, b), `${label}: ${a.key} overlaps ${b.key}`);
    }
    if (rooms.length > 1) {
      assert.ok(rooms.some((b) => b !== a && sharedWall(a, b) !== null), `${label}: ${a.key} touches no room`);
    }
  }

  assert.deepEqual(
    [...reachableKeys(plan)].sort(),
    rooms.map((r) => r.key).sort(),
    `${label}: every room reachable through doors`,
  );

  // Every door sits on the wall the two rooms really share, at its middle.
  const byKey = new Map(rooms.map((r) => [r.key, r]));
  for (const o of plan.openings) {
    if (o.type !== "door") continue;
    const a = byKey.get(o.a)!;
    const seg = sharedWall(a, byKey.get(o.b!)!);
    assert.ok(seg, `${label}: door ${o.id} joins rooms that do not touch`);
    assert.equal(o.wall, seg.wall, `${label}: door ${o.id} wall`);
    const p = wallPoint(a, o.wall, o.offset);
    const along = o.wall === "n" || o.wall === "s" ? p.x : p.y;
    assert.ok(Math.abs(along - (seg.from + seg.to) / 2) < 1e-9, `${label}: door ${o.id} offset`);
  }

  for (const r of g.relations) {
    assert.ok(isHonoured(g, placement, r) || unplaced.includes(r), `${label}: relation ${r.from}->${r.to} lost`);
  }
  for (const r of unplaced) {
    assert.ok(g.relations.includes(r) && !isHonoured(g, placement, r), `${label}: honoured relation in unplaced`);
  }

  assert.deepEqual(placeRooms(g), placement, `${label}: deterministic`);
  return placement;
}

test("300 random graphs keep every placer guarantee", () => {
  const counts = new Set<number>();
  for (let seed = 1; seed <= 300; seed++) {
    const g = randomGraph(seed);
    counts.add(g.rooms.length);
    checkInvariants(g, `seed ${seed}`);
  }
  assert.ok(counts.has(1) && counts.has(20), "the seeds cover 1 and 20 rooms");
});

test("a single room sits at the origin with the entrance in its south wall", () => {
  const g: RoomGraph = {
    language: "en", entranceRoomId: "r1", rooms: [single("r1", "Hall", "hall")], relations: [], unclear: [],
  };
  const { plan, unplaced } = checkInvariants(g, "single");
  assert.equal(plan.rooms.length, 1);
  assert.deepEqual({ ...plan.rooms[0], key: "" }, { key: "", name: "Hall", kind: "hall", x: 0, y: 0, w: 4, h: 4 });
  assert.deepEqual(plan.openings, [
    { id: "entrance", type: "entrance", a: plan.rooms[0].key, b: null, wall: "s", offset: 0.5 },
  ]);
  assert.deepEqual(unplaced, []);
});

test("hall with kitchen left and living right", () => {
  const g: RoomGraph = {
    language: "en",
    entranceRoomId: "hall",
    rooms: [
      single("hall", "Hall", "hall"),
      { id: "kitchen", name: "Kitchen", kind: "kitchen", size: "small", shape: "square" },
      { id: "living", name: "Living room", kind: "living", size: "large", shape: "wide" },
    ],
    // The second relation is written from the living room's side.
    relations: [rel("hall", "kitchen", "left"), rel("living", "hall", "left", "open")],
    unclear: [],
  };
  const placement = checkInvariants(g, "hall");
  const [hall, kitchen, living] = placement.plan.rooms;
  assert.deepEqual([hall.x, hall.y, hall.w, hall.h], [0, 0, 4, 4]);
  assert.deepEqual([kitchen.x, kitchen.y, kitchen.w, kitchen.h], [-3, 0, 3, 3]);
  assert.deepEqual([living.x, living.y, living.w, living.h], [4, -1, 8, 5]);
  assert.deepEqual(placement.unplaced, []);
  assert.deepEqual(placement.plan.openings, [
    { id: "entrance", type: "entrance", a: hall.key, b: null, wall: "s", offset: 0.5 },
    { id: "door-1", type: "door", a: hall.key, b: kitchen.key, wall: "w", offset: 0.375 },
    { id: "door-2", type: "door", a: hall.key, b: living.key, wall: "e", offset: 0.5 },
  ]);
});

test("six rooms all left of the hall do not overlap; the extras are reported", () => {
  const ids = ["a", "b", "c", "d", "e", "f"];
  const g: RoomGraph = {
    language: "en",
    entranceRoomId: "hall",
    rooms: [single("hall", "Hall", "hall"), ...ids.map((id) => single(id, id, "bedroom"))],
    relations: ids.map((id) => rel("hall", id, "left")),
    unclear: [],
  };
  const placement = checkInvariants(g, "six left");
  const hall = placement.plan.rooms[0];
  const onLeft = placement.plan.rooms.filter((r) => sharedWall(hall, r)?.wall === "w");
  assert.ok(onLeft.length >= 1);
  assert.equal(placement.unplaced.length, 6 - onLeft.length);
  assert.ok(placement.unplaced.length > 0);
  assert.deepEqual(placement.unplaced[0], g.relations[1]);
  assert.equal(placement.plan.openings.filter((o) => o.type === "door").length, 6);
});

test("small rooms share one wall by sliding along it", () => {
  const tiny = (id: string): GraphRoom => ({ id, name: id, kind: "storage", size: "tiny", shape: "square" });
  const g: RoomGraph = {
    language: "en",
    entranceRoomId: "hall",
    rooms: [{ ...single("hall", "Hall", "hall"), size: "large" }, tiny("a"), tiny("b"), tiny("c")],
    relations: ["a", "b", "c"].map((id) => rel("hall", id, "right")),
    unclear: [],
  };
  const placement = checkInvariants(g, "slide");
  assert.deepEqual(placement.unplaced, []);
  assert.deepEqual(placement.plan.rooms.slice(1).map((r) => [r.x, r.y]), [[6, 2], [6, 4], [6, 0]]);
});

test("an unknown direction still attaches the room, and counts as honoured when they touch", () => {
  const g: RoomGraph = {
    language: "en",
    entranceRoomId: "hall",
    rooms: [single("hall", "Hall", "hall"), single("x", "Somewhere", "other")],
    relations: [rel("hall", "x", "unknown")],
    unclear: [],
  };
  const placement = checkInvariants(g, "unknown");
  // Fallback order starts ahead of the reference room.
  assert.deepEqual([placement.plan.rooms[1].x, placement.plan.rooms[1].y], [0, -4]);
  assert.deepEqual(placement.unplaced, []);
});

test("connects none still gets a door when it is the room's only way in", () => {
  const g: RoomGraph = {
    language: "en",
    entranceRoomId: "hall",
    rooms: [single("hall", "Hall", "hall"), single("a", "A", "bedroom"), single("b", "B", "bedroom")],
    relations: [rel("hall", "a", "right", "none"), rel("hall", "b", "ahead", "none"), rel("b", "a", "right")],
    unclear: [],
  };
  const { plan } = checkInvariants(g, "none");
  const [hall, a, b] = plan.rooms;
  const doors = plan.openings.filter((o) => o.type === "door").map((o) => [o.a, o.b]);
  // b does not touch a (a is centred on the hall's right wall), so each needs its hall door.
  assert.deepEqual(doors, [[hall.key, a.key], [hall.key, b.key]]);
});

test("connects none is respected when another door already reaches the room", () => {
  const g: RoomGraph = {
    language: "en",
    entranceRoomId: "hall",
    rooms: [single("hall", "Hall", "hall"), single("a", "A", "bedroom"), single("b", "B", "bathroom")],
    relations: [rel("hall", "a", "right"), rel("hall", "b", "ahead", "none"), rel("a", "b", "ahead")],
    unclear: [],
  };
  const placement = checkInvariants(g, "none respected");
  const [hall, a, b] = placement.plan.rooms;
  const doors = placement.plan.openings.filter((o) => o.type === "door").map((o) => [o.a, o.b]);
  assert.deepEqual(doors, [[hall.key, a.key]].concat(sharedWall(a, b) ? [[a.key, b.key]] : [[hall.key, b.key]]));
});

test("rooms with no relation at all are still attached and reachable", () => {
  const g: RoomGraph = {
    language: "en",
    entranceRoomId: "hall",
    rooms: [single("hall", "Hall", "hall"), single("lost", "Lost", "other"), single("lost2", "Lost 2", "other")],
    relations: [rel("lost", "lost2", "ahead")],
    unclear: [],
  };
  const placement = checkInvariants(g, "orphans");
  assert.deepEqual(placement.unplaced, []);
});

test("a custom mintKey names the rooms", () => {
  const g = randomGraph(7);
  let n = 0;
  const { plan } = placeRooms(g, (kind) => `${kind}-${n++}`);
  assert.deepEqual(plan.rooms.map((r) => r.key), g.rooms.map((r, i) => `${r.kind}-${i}`));
  assert.ok(validatePlan(plan).ok);
});

test("an empty graph gives an empty plan", () => {
  const g: RoomGraph = { language: "en", entranceRoomId: "", rooms: [], relations: [], unclear: [] };
  assert.deepEqual(placeRooms(g), { plan: { rooms: [], openings: [] }, unplaced: [] });
});
