import { test } from "node:test";
import assert from "node:assert/strict";
import { wallPoint } from "../geometry/rect.ts";
import { alignPlan, bestFlip, entranceMidpoint, flipPlan, interpolate } from "./align.ts";
import { validatePlan } from "./graph.ts";
import type { Opening, Plan, Room, RoomKind, Wall } from "./types.ts";

function room(key: string, kind: RoomKind, x: number, y: number, w: number, h: number): Room {
  return { key, name: key, kind, x, y, w, h };
}

/*
 * Entrance on the north wall of the hall, so aligning needs a half turn.
 *
 *            entrance
 *   bed  |   hall   | kitchen
 *        |  living  |
 */
const house: Plan = {
  rooms: [
    room("hall", "hall", 10, 5, 3, 4),
    room("kitchen", "kitchen", 13, 5, 4, 3),
    room("bed", "bedroom", 6, 5, 4, 4),
    room("living", "living", 10, 9, 5, 4),
  ],
  openings: [
    { id: "front", type: "entrance", a: "hall", b: null, wall: "n", offset: 0.5 },
    { id: "d1", type: "door", a: "hall", b: "kitchen", wall: "e", offset: 0.25 },
    { id: "d2", type: "door", a: "hall", b: "bed", wall: "w", offset: 0.75 },
    { id: "d3", type: "door", a: "hall", b: "living", wall: "s", offset: 0.25 },
    { id: "w1", type: "window", a: "kitchen", b: null, wall: "n", offset: 0.125 },
  ],
};

/**
 * Test helper, written separately from the module: quarter turns
 * ANTI-clockwise on the page, (x, y) -> (y, -x).
 */
function rotate(p: Plan, quarterTurns: number): Plan {
  const wallAfter: Record<Wall, Wall> = { n: "w", w: "s", s: "e", e: "n" };
  let plan = p;
  for (let i = 0; i < quarterTurns; i++) {
    plan = {
      rooms: plan.rooms.map((r) => ({ ...r, x: r.y, y: 0 - (r.x + r.w), w: r.h, h: r.w })),
      openings: plan.openings.map((o): Opening => ({
        ...o,
        wall: wallAfter[o.wall],
        offset: o.wall === "n" || o.wall === "s" ? 1 - o.offset : o.offset,
      })),
    };
  }
  return plan;
}

function assertValid(p: Plan): void {
  const result = validatePlan(p);
  assert.deepEqual(result.ok ? [] : result.errors, []);
}

/** Absolute position of every opening, to check walls and offsets moved with the rooms. */
function openingPoints(p: Plan): Record<string, { x: number; y: number }> {
  const points: Record<string, { x: number; y: number }> = {};
  for (const o of p.openings) {
    const r = p.rooms.find((candidate) => candidate.key === o.a);
    if (r) points[o.id] = wallPoint(r, o.wall, o.offset);
  }
  return points;
}

test("alignPlan puts the entrance on the south wall at the origin", () => {
  const aligned = alignPlan(house);
  const entrance = aligned.openings.find((o) => o.type === "entrance");
  assert.equal(entrance?.wall, "s");
  // Hall is 3 wide, so its midpoint is at a half unit and lands on -0.5.
  assert.deepEqual(entranceMidpoint(aligned), { x: -0.5, y: 0 });
  assertValid(aligned);
});

test("alignPlan turns rooms, walls and offsets together", () => {
  const aligned = alignPlan(house);
  // A half turn about the origin, then the same shift for everything.
  const before = openingPoints(house);
  const after = openingPoints(aligned);
  const dx = after.front.x + before.front.x;
  const dy = after.front.y + before.front.y;
  for (const id of Object.keys(before)) {
    assert.deepEqual(after[id], { x: dx - before[id].x, y: dy - before[id].y }, id);
  }
  // The kitchen was to the right of the hall looking down the page; after the
  // half turn it is on the left, still sharing a wall with the hall.
  const hall = aligned.rooms.find((r) => r.key === "hall");
  const kitchen = aligned.rooms.find((r) => r.key === "kitchen");
  assert.ok(hall && kitchen);
  assert.equal(kitchen.x + kitchen.w, hall.x);
});

test("alignPlan is idempotent and does not change its input", () => {
  const copy = structuredClone(house);
  const once = alignPlan(house);
  assert.deepEqual(house, copy);
  assert.deepEqual(alignPlan(once), once);
});

test("a plan turned by 90, 180 or 270 degrees aligns to the same plan", () => {
  const expected = alignPlan(house);
  for (const turns of [1, 2, 3]) {
    const turned = rotate(house, turns);
    assertValid(turned);
    const aligned = alignPlan(turned);
    assert.deepEqual(aligned, expected, `${turns * 90} degrees`);
    assert.deepEqual(alignPlan(aligned), aligned);
    assertValid(aligned);
  }
});

test("alignPlan rounds a fractional entrance midpoint to the nearest whole shift", () => {
  const p: Plan = {
    rooms: [room("hall", "hall", 7, 3, 4, 2)],
    openings: [{ id: "front", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.3 }],
  };
  // Midpoint x = 7 + 1.2 = 8.2, so the plan moves 8 left and 5 up.
  const aligned = alignPlan(p);
  assert.deepEqual(aligned.rooms[0], room("hall", "hall", -1, -2, 4, 2));
  assert.deepEqual(alignPlan(aligned), aligned);
});

test("alignPlan moves a plan with no entrance to the origin", () => {
  const p: Plan = {
    rooms: [room("a", "other", 4, -3, 2, 2), room("b", "other", 2, -1, 2, 2)],
    openings: [{ id: "d", type: "door", a: "a", b: "b", wall: "s", offset: 0.25 }],
  };
  const aligned = alignPlan(p);
  assert.deepEqual(aligned.rooms.map((r) => [r.x, r.y]), [[2, 0], [0, 2]]);
  assert.deepEqual(aligned.openings, p.openings);
  assert.deepEqual(alignPlan(aligned), aligned);
});

test("flipPlan mirrors rooms and openings about the entrance", () => {
  const aligned = alignPlan(house);
  const flipped = flipPlan(aligned);
  assertValid(flipped);
  assert.deepEqual(entranceMidpoint(flipped), entranceMidpoint(aligned));
  const before = openingPoints(aligned);
  const after = openingPoints(flipped);
  for (const id of Object.keys(before)) {
    assert.deepEqual(after[id], { x: -1 - before[id].x, y: before[id].y }, id);
  }
  assert.equal(aligned.openings.find((o) => o.id === "d1")?.wall, "w");
  assert.equal(flipped.openings.find((o) => o.id === "d1")?.wall, "e");
});

test("flipPlan twice is the identity", () => {
  const aligned = alignPlan(house);
  const copy = structuredClone(aligned);
  assert.deepEqual(flipPlan(flipPlan(aligned)), aligned);
  assert.deepEqual(aligned, copy);
  // Entrance midpoints on a quarter unit, where the mirror line has to be snapped.
  for (const offset of [0.25, 0.75, 0.1, 0.9, 0.3]) {
    for (const w of [2, 3, 4, 5, 6]) {
      const p = alignPlan({
        rooms: [room("hall", "hall", 0, 0, w, 2), room("side", "other", w, 0, 3, 2)],
        openings: [
          { id: "front", type: "entrance", a: "hall", b: null, wall: "s", offset },
          { id: "d", type: "door", a: "hall", b: "side", wall: "e", offset: 0.5 },
        ],
      });
      const twice = flipPlan(flipPlan(p));
      assert.deepEqual(twice, p, `offset ${offset}, width ${w}`);
      assertValid(flipPlan(p));
    }
  }
});

test("bestFlip un-mirrors a mirrored copy and leaves a matching plan alone", () => {
  const reference = alignPlan(house);
  const mirrored = flipPlan(reference);
  assert.deepEqual(bestFlip(mirrored, reference), reference);
  assert.equal(bestFlip(reference, reference), reference);
});

test("bestFlip keeps the plan when flipping does not strictly help", () => {
  // Symmetric about the entrance: flipping changes nothing, so no flip.
  const p = alignPlan({
    rooms: [room("hall", "hall", 0, 0, 2, 2), room("left", "other", -2, 0, 2, 2)],
    openings: [{ id: "front", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.5 }],
  });
  const reference: Plan = { rooms: [p.rooms[0]], openings: p.openings };
  assert.equal(bestFlip(p, reference), p);
  // No shared rooms at all: distance is 0 both ways.
  assert.equal(bestFlip(p, { rooms: [], openings: [] }), p);
});

test("interpolate returns the end plans at t = 0 and t = 1", () => {
  const a = alignPlan(house);
  const b: Plan = {
    rooms: [
      { ...a.rooms[0] },
      { ...a.rooms[1], name: "Mama's kitchen", x: a.rooms[1].x + 6, w: 2, h: 5 },
      room("pantry", "storage", 20, 20, 1, 1),
    ],
    openings: [a.openings[0]],
  };
  const copies = [structuredClone(a), structuredClone(b)];
  assert.deepEqual(interpolate(a, b, 0), a);
  assert.deepEqual(interpolate(a, b, 1), b);
  assert.deepEqual(interpolate(a, b, -3), a);
  assert.deepEqual(interpolate(a, b, 7), b);
  assert.notEqual(interpolate(a, b, 0).rooms[0], a.rooms[0]);
  assert.deepEqual([a, b], copies);
});

test("interpolate moves shared rooms and swaps the rest at the halfway point", () => {
  const a: Plan = {
    rooms: [room("hall", "hall", 0, 0, 2, 2), room("old", "other", 2, 0, 2, 2)],
    openings: [{ id: "front", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.5 }],
  };
  const b: Plan = {
    rooms: [room("new", "other", -3, 0, 3, 2), room("hall", "hall", 4, 2, 3, 4)],
    openings: [{ id: "front", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.25 }],
  };
  const early = interpolate(a, b, 0.25);
  assert.deepEqual(early.rooms.map((r) => r.key), ["hall", "old"]);
  assert.deepEqual(early.rooms[0], room("hall", "hall", 1, 0.5, 2.25, 2.5));
  assert.deepEqual(early.openings, a.openings);
  const half = interpolate(a, b, 0.5);
  assert.deepEqual(half.rooms.map((r) => r.key), ["new", "hall"]);
  assert.deepEqual(half.rooms[1], room("hall", "hall", 2, 1, 2.5, 3));
  assert.deepEqual(half.openings, b.openings);
});

test("alignPlan, flipPlan and interpolate preserve and transform furniture", () => {
  const withFurn: Plan = {
    ...house,
    furniture: [{ id: "f1", roomKey: "hall", kind: "sofa", u: 0.25, v: 0.4, rot: 90 }],
  };
  const aligned = alignPlan(withFurn);
  assert.equal(aligned.furniture?.length, 1);
  assert.deepEqual(alignPlan(aligned), aligned);
  assertValid(aligned);

  const flippedTwice = flipPlan(flipPlan(aligned));
  assert.deepEqual(flippedTwice.furniture, aligned.furniture);

  const interp = interpolate(aligned, aligned, 0.5);
  assert.deepEqual(interp.furniture, aligned.furniture);
});
