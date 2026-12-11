import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_ROOMS } from "./types.ts";
import type { Plan, RoomGraph } from "./types.ts";
import { validatePlan, validateRoomGraph } from "./graph.ts";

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

test("a graph needs between 1 and MAX_ROOMS rooms", () => {
  has(errorsOf(validateRoomGraph({ ...graph(), rooms: [], relations: [] })), /at least one room/);
  const g = graph();
  for (let i = 4; i <= MAX_ROOMS + 1; i++) {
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

test("a good plan passes and comes back unchanged", () => {
  assert.deepEqual(validatePlan(plan()), { ok: true, plan: plan() });
});

test("things that are not plans are refused", () => {
  for (const bad of [null, 3, "plan", [], {}]) assert.equal(validatePlan(bad).ok, false);
});

test("room sizes must be whole numbers of at least 1", () => {
  const p = plan();
  p.rooms[0].w = 0;
  p.rooms[1].h = 2.5;
  const errors = errorsOf(validatePlan(p));
  has(errors, /Room 1 needs a whole-number width and height/);
  has(errors, /Room 2 needs a whole-number width and height/);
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

test("a plan needs between 1 and MAX_ROOMS rooms", () => {
  has(errorsOf(validatePlan({ rooms: [], openings: [] })), /at least one room/);
  const p = plan();
  for (let i = 0; i < MAX_ROOMS - 1; i++) {
    p.rooms.push({ key: `other-${i}`, name: "", kind: "other", x: 10 + i * 2, y: 0, w: 2, h: 2 });
  }
  assert.deepEqual(errorsOf(validatePlan(p)), ["There are 21 rooms; the most allowed is 20."]);
});
