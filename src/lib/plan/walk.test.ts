import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePlan } from "./graph.ts";
import type { Opening, Plan, Room } from "./types.ts";
import { reachableKeys, walkOrder, walkPath } from "./walk.ts";

function room(key: string, x: number, y: number, w: number, h: number): Room {
  return { key, name: key, kind: "other", x, y, w, h };
}

function door(a: string, b: string, wall: Opening["wall"], offset: number): Opening {
  return { id: `${a}-${b}`, type: "door", a, b, wall, offset };
}

/*
 *   bed  | hall | living | far
 *        |     bath      |
 * bath runs under both hall and living; shed is detached; far touches living but has only a window.
 */
const plan: Plan = {
  rooms: [
    room("shed", 20, 20, 2, 2),
    room("far", 8, 0, 2, 4),
    room("bed", -4, 0, 4, 4),
    room("hall", 0, 0, 4, 4),
    room("living", 4, 0, 4, 4),
    room("bath", 0, 4, 8, 2),
  ],
  openings: [
    { id: "entrance", type: "entrance", a: "hall", b: null, wall: "n", offset: 0.5 },
    door("hall", "living", "e", 0.5),
    door("bed", "hall", "e", 0.25),
    door("bath", "hall", "n", 0.25),
    door("bath", "living", "n", 0.75),
    { id: "w1", type: "window", a: "living", b: "far", wall: "e", offset: 0.5 },
  ],
};

test("the fixture is a valid plan: every door sits on a wall its rooms share", () => {
  assert.deepEqual(validatePlan(plan), { ok: true, plan });
});

test("walkOrder starts at the entrance room and goes breadth-first by door order", () => {
  assert.deepEqual(walkOrder(plan), ["hall", "living", "bed", "bath", "shed", "far"]);
});

test("rooms without a door path come last, in plan order", () => {
  assert.deepEqual(reachableKeys(plan), ["hall", "living", "bed", "bath"]);
  assert.deepEqual(walkOrder(plan).slice(4), ["shed", "far"]);
});

test("walkOrder copes with no entrance and with an empty plan", () => {
  assert.deepEqual(walkOrder({ rooms: [], openings: [] }), []);
  const noEntrance = { rooms: plan.rooms, openings: plan.openings.slice(1) };
  assert.deepEqual(walkOrder(noEntrance), ["shed", "far", "bed", "hall", "living", "bath"]);
});

test("walkPath goes centre, door, centre along the shortest door path", () => {
  assert.deepEqual(walkPath(plan, "bed", "living"), [
    { x: -2, y: 2 },
    { x: 0, y: 1 },
    { x: 2, y: 2 },
    { x: 4, y: 2 },
    { x: 6, y: 2 },
  ]);
});

test("walkPath works against the direction a door was recorded in", () => {
  assert.deepEqual(walkPath(plan, "hall", "bath"), [
    { x: 2, y: 2 },
    { x: 2, y: 4 },
    { x: 4, y: 5 },
  ]);
});

test("walkPath falls back to a straight line when no door path exists", () => {
  assert.deepEqual(walkPath(plan, "hall", "shed"), [{ x: 2, y: 2 }, { x: 21, y: 21 }]);
  assert.deepEqual(walkPath(plan, "living", "far"), [{ x: 6, y: 2 }, { x: 9, y: 2 }]);
});

test("walkPath to the same room is its centre; unknown rooms give no path", () => {
  assert.deepEqual(walkPath(plan, "hall", "hall"), [{ x: 2, y: 2 }]);
  assert.deepEqual(walkPath(plan, "hall", "nowhere"), []);
});
