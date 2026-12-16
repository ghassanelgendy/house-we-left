import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_DYNAMIC_SIDE, clampRoomRect, resizeRoom, resizeRoomRect } from "./resize.ts";
import type { Room } from "./types.ts";

const makeRoom = (key: string, x: number, y: number, w: number, h: number): Room => ({
  key,
  name: key,
  kind: "hall",
  x,
  y,
  w,
  h,
});

test("allows super thin and tall hallways (0.5 x 6) and wide narrow shapes (6 x 0.5) with no aspect lock", () => {
  const hall = makeRoom("hall", 0, 0, 2, 4);
  const thinTall = resizeRoomRect(hall, "se", -1.5, 2);
  assert.deepEqual(thinTall, { x: 0, y: 0, w: 0.5, h: 6 });

  const wideNarrow = resizeRoomRect(hall, "se", 4, -3.5);
  assert.deepEqual(wideNarrow, { x: 0, y: 0, w: 6, h: 0.5 });
});

test("clamps width and height independently at MIN_DYNAMIC_SIDE when pulled past opposite edge", () => {
  const origin = { x: 2, y: 3, w: 3, h: 4 };

  assert.deepEqual(resizeRoomRect(origin, "e", -10, 0), { x: 2, y: 3, w: MIN_DYNAMIC_SIDE, h: 4 });
  assert.deepEqual(resizeRoomRect(origin, "w", 10, 0), { x: 4.5, y: 3, w: MIN_DYNAMIC_SIDE, h: 4 });
  assert.deepEqual(resizeRoomRect(origin, "s", 0, -10), { x: 2, y: 3, w: 3, h: MIN_DYNAMIC_SIDE });
  assert.deepEqual(resizeRoomRect(origin, "n", 0, 10), { x: 2, y: 6.5, w: 3, h: MIN_DYNAMIC_SIDE });

  assert.deepEqual(resizeRoomRect(origin, "nw", 10, 10), {
    x: 4.5,
    y: 6.5,
    w: MIN_DYNAMIC_SIDE,
    h: MIN_DYNAMIC_SIDE,
  });
});

test("clampRoomRect enforces minimum side independently on each axis", () => {
  assert.deepEqual(clampRoomRect({ x: 1, y: 2, w: 0.1, h: 5 }), { x: 1, y: 2, w: 0.5, h: 5 });
  assert.deepEqual(clampRoomRect({ x: 1, y: 2, w: 7, h: -1 }), { x: 1, y: 2, w: 7, h: 0.5 });
});

test("snaps drag deltas to step and supports free-form step=0", () => {
  const origin = { x: 0, y: 0, w: 2, h: 2 };
  assert.deepEqual(resizeRoomRect(origin, "e", 0.74, 0), { x: 0, y: 0, w: 2.5, h: 2 });
  assert.deepEqual(resizeRoomRect(origin, "e", 0.76, 0), { x: 0, y: 0, w: 3, h: 2 });
  assert.deepEqual(resizeRoomRect(origin, "e", 0.3, 0, { step: 0 }), { x: 0, y: 0, w: 2.3, h: 2 });
});

test("resizeRoom refuses overlap with other rooms but allows flush adjacency", () => {
  const hall = makeRoom("hall", 0, 0, 2, 4);
  const kitchen = makeRoom("kitchen", 3, 0, 3, 4);

  const flush = resizeRoom(hall, "e", 1, 0, [hall, kitchen]);
  assert.ok(flush);
  assert.equal(flush.w, 3);

  const overlap = resizeRoom(hall, "e", 1.5, 0, [hall, kitchen]);
  assert.equal(overlap, null);
});
/* ---- resizeInPlan: what the free-shape screen saves ---- */
import { demoHouse } from "../../demo/house.ts";
import { validatePlan } from "./graph.ts";
import { resizeInPlan } from "./resize.ts";

test("a half-unit pull is rounded to a plan that saves, never to one the server would refuse", () => {
  const plan = demoHouse.versions[0]!.plan;
  let seed = 7;
  const next = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  let applied = 0;
  for (let i = 0; i < 400; i++) {
    const room = plan.rooms[Math.floor(next() * plan.rooms.length)]!;
    const pulled = resizeRoomRect(room, (["n", "s", "e", "w", "nw", "ne", "sw", "se"] as const)[Math.floor(next() * 8)]!, next() * 6 - 3, next() * 6 - 3);
    const out = resizeInPlan(plan, room.key, pulled);
    if (!out) continue;
    applied++;
    assert.equal(validatePlan(out).ok, true, `pull ${JSON.stringify(pulled)} on ${room.key}`);
  }
  assert.ok(applied > 20, `only ${applied} pulls were accepted`);
});

test("resizeInPlan refuses overlap and an unknown room, and a pull that rounds to no change is nothing", () => {
  const plan = demoHouse.versions[0]!.plan;
  const [a, b] = plan.rooms as [Room, Room];
  assert.equal(resizeInPlan(plan, "nope", { x: 0, y: 0, w: 4, h: 4 }), null);
  assert.equal(resizeInPlan(plan, a.key, { x: b.x, y: b.y, w: b.w, h: b.h }), null);
  assert.equal(resizeInPlan(plan, a.key, { x: a.x + 0.2, y: a.y - 0.2, w: a.w + 0.3, h: a.h }), null);
});
