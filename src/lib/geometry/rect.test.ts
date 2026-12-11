import { test } from "node:test";
import assert from "node:assert/strict";
import { bounds, centre, rectsOverlap, segmentOffset, sharedWall, wallPoint } from "./rect.ts";

const a = { x: 0, y: 0, w: 4, h: 4 };

test("overlap needs shared interior, not just a shared edge", () => {
  assert.equal(rectsOverlap(a, { x: 3, y: 3, w: 4, h: 4 }), true);
  assert.equal(rectsOverlap(a, { x: 4, y: 0, w: 4, h: 4 }), false);
  assert.equal(rectsOverlap(a, { x: 0, y: 4, w: 4, h: 4 }), false);
  assert.equal(rectsOverlap(a, { x: 1, y: 1, w: 1, h: 1 }), true);
  assert.equal(rectsOverlap(a, a), true);
});

test("sharedWall names the wall of the first room and the shared stretch", () => {
  assert.deepEqual(sharedWall(a, { x: 4, y: 2, w: 3, h: 6 }), { wall: "e", from: 2, to: 4 });
  assert.deepEqual(sharedWall(a, { x: -3, y: -1, w: 3, h: 3 }), { wall: "w", from: 0, to: 2 });
  assert.deepEqual(sharedWall(a, { x: 1, y: -2, w: 2, h: 2 }), { wall: "n", from: 1, to: 3 });
  assert.deepEqual(sharedWall(a, { x: -2, y: 4, w: 3, h: 2 }), { wall: "s", from: 0, to: 1 });
});

test("sharedWall is null for corners, gaps and overlaps", () => {
  assert.equal(sharedWall(a, { x: 4, y: 4, w: 2, h: 2 }), null);
  assert.equal(sharedWall(a, { x: 5, y: 0, w: 2, h: 2 }), null);
  assert.equal(sharedWall(a, { x: 2, y: 2, w: 4, h: 4 }), null);
});

test("bounds covers every rectangle", () => {
  assert.deepEqual(bounds([a, { x: -2, y: 3, w: 3, h: 5 }]), { x: -2, y: 0, w: 6, h: 8 });
  assert.deepEqual(bounds([]), { x: 0, y: 0, w: 0, h: 0 });
});

test("centre is the middle of the rectangle", () => {
  assert.deepEqual(centre({ x: 2, y: 0, w: 3, h: 4 }), { x: 3.5, y: 2 });
});

test("wallPoint and segmentOffset agree with each other", () => {
  const b = { x: 4, y: 2, w: 3, h: 6 };
  const seg = sharedWall(a, b);
  assert.ok(seg);
  const offset = segmentOffset(a, seg);
  assert.equal(offset, 0.75);
  assert.deepEqual(wallPoint(a, seg.wall, offset), { x: 4, y: 3 });
  assert.deepEqual(wallPoint(a, "n", 0.5), { x: 2, y: 0 });
  assert.deepEqual(wallPoint(a, "s", 0.25), { x: 1, y: 4 });
  assert.deepEqual(wallPoint(a, "w", 1), { x: 0, y: 4 });
});
