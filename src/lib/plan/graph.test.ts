import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_QUICK_ROOMS, MAX_ROOMS } from "./types.ts";
import type { Plan, RoomGraph } from "./types.ts";
import { placeRooms } from "./place.ts";
import { MIN_ROOM_SIDE, repairOpenings, validatePlan, validateRoomGraph } from "./graph.ts";

function graph(): RoomGraph {
  return {
    language: "en",
    entranceRoomId: "r1",
    rooms: [
      { id: "r1", name: "Hall", kind: "hall", size: "medium", shape: "square" },
      { id: "r2", name: "المطبخ", kind: "kitchen", size: "small", shape: "unknown" },
      { id: "r3", name: "Bedroom", kind: "bedroom", size: "unknown", shape: "long" },
    ],
    relations: [
      { from: "r1", to: "r2", direction: "left", connects: "door", evidence: "" },
      { from: "r3", to: "r2", direction: "unknown", connects: "none", evidence: "next to it" },
    ],
    unclear: [],
  };
}

function plan(): Plan {
  return {
    rooms: [
      { key: "hall-aaaa", name: "Hall", kind: "hall", x: 0, y: 0, w: 4, h: 4 },
      { key: "kitchen-aaaa", name: "Kitchen", kind: "kitchen", x: -3, y: 0, w: 3, h: 3 },
    ],
    openings: [
      { id: "entrance", type: "entrance", a: "hall-aaaa", b: null, wall: "s", offset: 0.5 },
      { id: "door-1", type: "door", a: "hall-aaaa", b: "kitchen-aaaa", wall: "w", offset: 0.375 },
    ],
  };
}

function errorsOf(result: { ok: true } | { ok: false; errors: string[] }): string[] {
  assert.equal(result.ok, false);
  return result.ok ? [] : result.errors;
}

function has(errors: string[], pattern: RegExp): void {
  assert.ok(errors.some((e) => pattern.test(e)), `no error matching ${pattern} in ${JSON.stringify(errors)}`);
}

test("a good graph passes and comes back unchanged", () => {
  const result = validateRoomGraph(graph());
  assert.deepEqual(result, { ok: true, graph: graph() });
});

test("fields the contract does not know are dropped from a graph", () => {
  const g = { ...graph(), extra: 1, rooms: graph().rooms.map((r) => ({ ...r, x: 5 })) };
  assert.deepEqual(validateRoomGraph(g), { ok: true, graph: graph() });
});

test("things that are not graphs are refused", () => {
  for (const bad of [null, undefined, 3, "graph", [], {}]) {
    assert.equal(validateRoomGraph(bad).ok, false);
  }
});

test("graph shape and enum problems are all reported together", () => {
  const g = graph() as unknown as Record<string, unknown>;
  g.language = "fr";
  g.rooms = [
    { id: "r1", name: "Hall", kind: "attic", size: "huge", shape: "round" },
    { id: "r1", name: "x".repeat(61), kind: "hall", size: "small", shape: "wide" },
    "room",
  ];
  g.relations = [{ from: "r1", to: "r9", direction: "up", connects: "tunnel" }, 7];
  g.unclear = [1];
  const errors = errorsOf(validateRoomGraph(g));
  has(errors, /language/);
  has(errors, /Room 1 has an unknown kind/);
  has(errors, /Room 1 has an unknown size/);
  has(errors, /Room 1 has an unknown shape/);
  has(errors, /Room 2 repeats the id "r1"/);
  has(errors, /Room 2 has a name longer than 60/);
  has(errors, /Room 3 must be an object/);
  has(errors, /Relation 1 points to a room "r9" that does not exist/);
  has(errors, /Relation 1 has an unknown direction/);
  has(errors, /Relation 1 has an unknown "connects"/);
  has(errors, /Relation 1 needs evidence/);
  has(errors, /Relation 2 must be an object/);
  has(errors, /unclear/);
  assert.ok(errors.every((e) => typeof e === "string" && e.length > 0));
});

test("a relation from a room to itself is refused", () => {
  const g = graph();
  g.relations.push({ from: "r2", to: "r2", direction: "left", connects: "door", evidence: "" });
  has(errorsOf(validateRoomGraph(g)), /Relation 3 relates room "r2" to itself/);
});

test("the entrance room must exist", () => {
  has(errorsOf(validateRoomGraph({ ...graph(), entranceRoomId: "r9" })), /entrance room "r9" does not exist/);
  has(errorsOf(validateRoomGraph({ ...graph(), entranceRoomId: undefined })), /entrance room id is missing/);
});

test("every room must be connected, in either direction of a relation", () => {
  const g = graph();
  g.rooms.push({ id: "r4", name: "Shed", kind: "storage", size: "tiny", shape: "square" });
  const errors = errorsOf(validateRoomGraph(g));
  assert.deepEqual(errors, ['Room "r4" is not connected to the rest of the house.']);
});

test("a graph needs between 1 and MAX_QUICK_ROOMS rooms", () => {
  has(errorsOf(validateRoomGraph({ ...graph(), rooms: [], relations: [] })), /at least one room/);
  const g = graph();
  for (let i = 4; i <= MAX_QUICK_ROOMS + 1; i++) {
    g.rooms.push({ id: `r${i}`, name: "Room", kind: "other", size: "small", shape: "square" });
    g.relations.push({ from: "r1", to: `r${i}`, direction: "unknown", connects: "door", evidence: "" });
  }
  assert.deepEqual(errorsOf(validateRoomGraph(g)), ["There are 21 rooms; the most allowed is 20."]);
  g.rooms.pop();
  g.relations.pop();
  assert.equal(validateRoomGraph(g).ok, true);
});

test("a single room is a valid graph", () => {
  const g = { ...graph(), rooms: [graph().rooms[0]], relations: [] };
  assert.equal(validateRoomGraph(g).ok, true);
});

// Deliberate: only ids must be unique; a house can have two rooms both called "bedroom".
test("two rooms may share a name", () => {
  const g = graph();
  g.rooms[1].name = g.rooms[2].name;
  assert.equal(validateRoomGraph(g).ok, true);
});

test("a good plan passes and comes back unchanged", () => {
  assert.deepEqual(validatePlan(plan()), { ok: true, plan: plan() });
});

test("things that are not plans are refused", () => {
  for (const bad of [null, 3, "plan", [], {}]) assert.equal(validatePlan(bad).ok, false);
});

test("room sizes must be whole numbers of at least 2", () => {
  assert.equal(MIN_ROOM_SIDE, 2);
  const p = plan();
  p.rooms[0].w = 1;
  p.rooms[1].h = 2.5;
  const errors = errorsOf(validatePlan(p));
  has(errors, /Room 1 needs a whole-number width and height of at least 2/);
  has(errors, /Room 2 needs a whole-number width and height of at least 2/);
  const smallest = plan();
  smallest.rooms[1] = { ...smallest.rooms[1], x: -2, w: 2, h: 2 };
  smallest.openings[1].offset = 0.25;
  assert.equal(validatePlan(smallest).ok, true);
  const q = plan() as unknown as { rooms: Record<string, unknown>[] };
  q.rooms[0].x = "0";
  has(errorsOf(validatePlan(q)), /Room 1 needs whole-number x and y/);
});

test("plan rooms need unique keys, short names and known kinds", () => {
  const p = plan() as unknown as { rooms: Record<string, unknown>[] };
  p.rooms[1].key = "hall-aaaa";
  p.rooms[1].name = "x".repeat(61);
  p.rooms[1].kind = "attic";
  const errors = errorsOf(validatePlan(p));
  has(errors, /Room 2 repeats the key "hall-aaaa"/);
  has(errors, /Room 2 has a name longer than 60/);
  has(errors, /Room 2 has an unknown kind/);
});

test("overlapping rooms are reported by key", () => {
  const p = plan();
  p.rooms[1].x = -2;
  has(errorsOf(validatePlan(p)), /Rooms "hall-aaaa" and "kitchen-aaaa" overlap/);
});

test("a plan needs exactly one entrance", () => {
  const none = plan();
  none.openings.shift();
  has(errorsOf(validatePlan(none)), /exactly one entrance; this one has 0/);
  const two = plan();
  two.openings.push({ ...two.openings[0], id: "entrance-2" });
  has(errorsOf(validatePlan(two)), /exactly one entrance; this one has 2/);
});

test("openings are checked for ids, rooms, wall and offset", () => {
  const p = plan() as unknown as { openings: Record<string, unknown>[] };
  p.openings.push(
    { id: "door-1", type: "hatch", a: "nowhere", b: "nobody", wall: "x", offset: 1.5 },
    { id: "door-3", type: "door", a: "hall-aaaa", b: "hall-aaaa", wall: "n", offset: -0.1 },
  );
  const errors = errorsOf(validatePlan(p));
  has(errors, /Opening 3 repeats the id "door-1"/);
  has(errors, /Opening 3 must be a door, a window or the entrance/);
  has(errors, /Opening 3 is on a room "nowhere" that does not exist/);
  has(errors, /Opening 3 leads to a room "nobody" that does not exist/);
  has(errors, /Opening 3 must be on wall n, e, s or w/);
  has(errors, /Opening 3 needs an offset between 0 and 1/);
  has(errors, /Opening 4 leads from room "hall-aaaa" to itself/);
  has(errors, /Opening 4 needs an offset between 0 and 1/);
});

test("a plan needs between 1 and MAX_ROOMS rooms, and a drawn house may be far bigger than a quick start", () => {
  assert.ok(MAX_ROOMS >= 100 && MAX_ROOMS > MAX_QUICK_ROOMS);
  has(errorsOf(validatePlan({ rooms: [], openings: [] })), /at least one room/);
  const p = plan();
  for (let i = 0; i < MAX_ROOMS - 1; i++) {
    p.rooms.push({ key: `other-${i}`, name: "", kind: "other", x: 10 + i * 2, y: 0, w: 2, h: 2 });
  }
  assert.deepEqual(errorsOf(validatePlan(p)), [`There are ${MAX_ROOMS + 1} rooms; the most allowed is ${MAX_ROOMS}.`]);
});

/*
 *            | bed  |
 *   kitchen  | hall | living
 * Hall 4x4 at the origin, entrance in its south wall.
 */
function house(): Plan {
  return {
    rooms: [
      { key: "hall", name: "Hall", kind: "hall", x: 0, y: 0, w: 4, h: 4 },
      { key: "kitchen", name: "Kitchen", kind: "kitchen", x: -3, y: 0, w: 3, h: 3 },
      { key: "living", name: "Living", kind: "living", x: 4, y: 0, w: 4, h: 4 },
      { key: "bed", name: "Bedroom", kind: "bedroom", x: 0, y: -4, w: 4, h: 4 },
    ],
    openings: [
      { id: "entrance", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.5 },
      { id: "d1", type: "door", a: "hall", b: "kitchen", wall: "w", offset: 0.375 },
      { id: "d2", type: "door", a: "living", b: "hall", wall: "w", offset: 0.5 },
      { id: "w1", type: "window", a: "hall", b: "bed", wall: "n", offset: 0.5 },
      { id: "w2", type: "window", a: "living", b: null, wall: "e", offset: 0.9 },
      { id: "back", type: "door", a: "bed", b: null, wall: "n", offset: 0 },
    ],
  };
}

test("a plan with doors, windows and outside openings in the right places passes", () => {
  assert.deepEqual(validatePlan(house()), { ok: true, plan: house() });
});

test("an opening between two rooms must be on a wall they share", () => {
  const apart = house();
  apart.rooms[1].x = -10;
  assert.deepEqual(errorsOf(validatePlan(apart)), [
    'Opening 2 joins rooms "hall" and "kitchen", but they do not share a wall.',
  ]);

  // Touching only at a corner is not a shared wall.
  const corner = house();
  corner.rooms[1].y = 4;
  has(errorsOf(validatePlan(corner)), /Opening 2 joins rooms "hall" and "kitchen", but they do not share a wall/);

  const wrongWall = house();
  wrongWall.openings[1].wall = "n";
  assert.deepEqual(errorsOf(validatePlan(wrongWall)), [
    'Opening 2 is on the north wall of room "hall", but room "kitchen" is on its west wall.',
  ]);

  const window = house();
  window.openings[3].wall = "e";
  has(errorsOf(validatePlan(window)), /Opening 4 is on the east wall of room "hall", but room "bed" is on its north wall/);
});

test("an opening between two rooms must sit on the part of the wall they share", () => {
  const p = house();
  // The kitchen touches the hall's west wall from y 0 to 3; 0.9 is at y 3.6.
  p.openings[1].offset = 0.9;
  assert.deepEqual(errorsOf(validatePlan(p)), [
    'Opening 2 is on the west wall of room "hall", but not on the part of it that room "kitchen" touches.',
  ]);
  // Both ends of the shared stretch are allowed.
  for (const offset of [0, 0.75]) {
    const q = house();
    q.openings[1].offset = offset;
    assert.equal(validatePlan(q).ok, true, `offset ${offset}`);
  }
});

test("the entrance must lead outside and must not be covered by another room", () => {
  const inside = house();
  inside.openings[0] = { ...inside.openings[0], b: "living", wall: "e" };
  assert.deepEqual(errorsOf(validatePlan(inside)), [
    'Opening 1 is the entrance of room "hall", so it must lead outside, not to room "living".',
  ]);

  const blocked = house();
  blocked.rooms.push({ key: "yard", name: "Yard", kind: "garden", x: 0, y: 4, w: 4, h: 3 });
  assert.deepEqual(errorsOf(validatePlan(blocked)), [
    'Opening 1, the entrance on the south wall of room "hall", is blocked by room "yard".',
  ]);

  // A room whose edge or corner reaches the entrance point covers it too.
  const edge = house();
  edge.rooms.push({ key: "yard", name: "Yard", kind: "garden", x: 2, y: 4, w: 4, h: 3 });
  has(errorsOf(validatePlan(edge)), /entrance on the south wall of room "hall", is blocked by room "yard"/);

  const beside = house();
  beside.rooms.push({ key: "yard", name: "Yard", kind: "garden", x: 3, y: 4, w: 4, h: 3 });
  assert.equal(validatePlan(beside).ok, true);
});

test("openings to outside need only a wall and an offset", () => {
  const p = house();
  // A window in a wall that another room covers is still accepted.
  p.openings[4] = { ...p.openings[4], a: "hall", wall: "e", offset: 0.5 };
  assert.equal(validatePlan(p).ok, true);
});

test("repairOpenings leaves a sound plan as it is and does not change its input", () => {
  const p = house();
  const repaired = repairOpenings(p);
  assert.deepEqual(repaired, house());
  assert.deepEqual(p, house());
  assert.notEqual(repaired.rooms[0], p.rooms[0]);
  assert.notEqual(repaired.openings[0], p.openings[0]);
});

test("repairOpenings drops doors and windows between rooms that no longer touch", () => {
  const p = house();
  p.rooms[1].x = -10;
  p.rooms[3].y = -9;
  const repaired = repairOpenings(p);
  assert.deepEqual(repaired.openings.map((o) => o.id), ["entrance", "d2", "w2", "back"]);
  assert.deepEqual(repaired.rooms, p.rooms);
  assert.equal(validatePlan(repaired).ok, true);

  // A door to a room that is gone is dropped as well.
  const gone = house();
  gone.rooms.splice(1, 1);
  assert.deepEqual(repairOpenings(gone).openings.map((o) => o.id), ["entrance", "d2", "w1", "w2", "back"]);
});

test("repairOpenings re-seats an opening that fell off the shared wall", () => {
  const slid = house();
  // The kitchen slides down: it now touches the hall from y 2 to 4, and the door at y 1.5 is off it.
  slid.rooms[1].y = 2;
  const repaired = repairOpenings(slid);
  assert.deepEqual(repaired.openings[1], { id: "d1", type: "door", a: "hall", b: "kitchen", wall: "w", offset: 0.75 });
  assert.equal(validatePlan(repaired).ok, true);

  // A door still on the shared stretch keeps its place, even when it is not in the middle.
  const still = house();
  still.rooms[1].y = 1;
  assert.deepEqual(repairOpenings(still).openings[1], house().openings[1]);
});

test("repairOpenings corrects the wall when a room moved to another side", () => {
  const p = house();
  // The living room moves from the hall's east side to the bedroom's west side.
  p.rooms[2] = { ...p.rooms[2], x: -4, y: -4 };
  const repaired = repairOpenings(p);
  // It meets the hall only at a corner now, so its door to the hall is dropped.
  assert.deepEqual(repaired.openings.map((o) => o.id), ["entrance", "d1", "w1", "w2", "back"]);

  const q = house();
  // The bedroom moves from above the hall to its south wall, clear of the entrance.
  q.rooms[3] = { ...q.rooms[3], x: 3, y: 4 };
  const fixed = repairOpenings(q);
  assert.deepEqual(fixed.openings[3], { id: "w1", type: "window", a: "hall", b: "bed", wall: "s", offset: 0.875 });
  assert.equal(validatePlan(fixed).ok, true);
});

test("repairOpenings moves a covered entrance to the nearest free point of its wall", () => {
  const p = house();
  // Covers the south wall from x 0 to 3; the entrance at x 2 is under it.
  p.rooms.push({ key: "yard", name: "Yard", kind: "garden", x: -1, y: 4, w: 4, h: 3 });
  const repaired = repairOpenings(p);
  assert.deepEqual(repaired.openings[0], { id: "entrance", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.875 });
  assert.equal(validatePlan(repaired).ok, true);

  // Free space on both sides at the same distance: the lower offset wins.
  const wide: Plan = {
    rooms: [
      { key: "hall", name: "Hall", kind: "hall", x: 0, y: 0, w: 6, h: 4 },
      { key: "yard", name: "Yard", kind: "garden", x: 2, y: 4, w: 2, h: 2 },
    ],
    openings: [{ id: "entrance", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.5 }],
  };
  assert.equal(repairOpenings(wide).openings[0].offset, 1.5 / 6);
  assert.equal(validatePlan(repairOpenings(wide)).ok, true);
});

test("repairOpenings leaves the entrance alone when its whole wall is covered", () => {
  const p = house();
  p.rooms.push({ key: "yard", name: "Yard", kind: "garden", x: 0, y: 4, w: 4, h: 3 });
  const repaired = repairOpenings(p);
  assert.deepEqual(repaired.openings[0], house().openings[0]);
  has(errorsOf(validatePlan(repaired)), /entrance on the south wall of room "hall", is blocked by room "yard"/);
});

test("repairOpenings makes any plan with sound rooms valid again", () => {
  let moved = 0;
  for (let seed = 1; seed <= 60; seed++) {
    let state = seed;
    const int = (n: number) => {
      state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
      return state % n;
    };
    const rooms = Array.from({ length: 2 + int(8) }, (_, i) => ({
      id: `r${i}`, name: `Room ${i}`, kind: "other" as const,
      size: (["tiny", "small", "medium", "large"] as const)[int(4)],
      shape: (["square", "wide", "long", "narrow"] as const)[int(4)],
    }));
    const relations = rooms.slice(1).map((r, i) => ({
      from: rooms[int(i + 1)].id, to: r.id,
      direction: (["left", "right", "ahead", "behind", "unknown"] as const)[int(5)],
      connects: "door" as const, evidence: "",
    }));
    const { plan: placed } = placeRooms({ language: "en", entranceRoomId: "r0", rooms, relations, unclear: [] });
    assert.equal(validatePlan(placed).ok, true, `seed ${seed}: placed`);

    // Push some rooms about on the grid, keeping only moves that do not overlap.
    const p = structuredClone(placed);
    for (let step = 0; step < 12; step++) {
      const room = p.rooms[int(p.rooms.length)];
      const next = { ...room, x: room.x + int(7) - 3, y: room.y + int(7) - 3 };
      const free = p.rooms.every((o) => o === room
        || next.x >= o.x + o.w || o.x >= next.x + next.w || next.y >= o.y + o.h || o.y >= next.y + next.h);
      if (!free) continue;
      room.x = next.x;
      room.y = next.y;
      moved++;
    }
    const before = structuredClone(p);
    const repaired = repairOpenings(p);
    assert.deepEqual(p, before, `seed ${seed}: input changed`);
    assert.deepEqual(repaired.rooms, p.rooms, `seed ${seed}: rooms changed`);

    const hall = p.rooms[0];
    const south = hall.y + hall.h;
    // The entrance wall has a free point when some half-unit point of it is uncovered.
    const hasFreePoint = Array.from({ length: hall.w * 2 - 1 }, (_, i) => hall.x + (i + 1) / 2).some((x) =>
      p.rooms.every((o) => o === hall || x < o.x || x > o.x + o.w || south < o.y || south > o.y + o.h));
    const result = validatePlan(repaired);
    if (hasFreePoint) {
      assert.ok(result.ok, `seed ${seed}: ${result.ok ? "" : result.errors.join(" ")}`);
    } else {
      assert.ok(!result.ok && result.errors.every((e) => /entrance/.test(e)), `seed ${seed}: only the entrance may fail`);
    }
    assert.deepEqual(repairOpenings(repaired), repaired, `seed ${seed}: repairing twice`);
  }
  assert.ok(moved > 100, "the rooms really moved");
});
