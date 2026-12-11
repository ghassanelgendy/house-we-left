import { test } from "node:test";
import assert from "node:assert/strict";
import type { Room } from "../plan/types.ts";
import { snapMove, snapResize } from "./snap.ts";

function room(key: string, x: number, y: number, w: number, h: number): Room {
  return { key, name: key, kind: "other", x, y, w, h };
}

const hall = room("hall", 0, 0, 4, 4);

test("a move lands on whole units", () => {
  const moved = snapMove(room("a", 10, 10, 3, 3), 1.4, -0.6, [hall]);
  assert.deepEqual(moved, room("a", 11, 9, 3, 3));
});

test("a move one unit short of a neighbour wall snaps onto it", () => {
  const moved = snapMove(room("a", 8, 0, 3, 3), -3, 0, [hall]);
  assert.equal(moved?.x, 4);
  const below = snapMove(room("a", 0, 9, 3, 3), 0, -4, [hall]);
  assert.equal(below?.y, 4);
});

test("a move one unit into a neighbour backs out to its wall", () => {
  const moved = snapMove(room("a", 8, 0, 3, 3), -5, 0, [hall]);
  assert.equal(moved?.x, 4);
});

test("no snap to a room that is not alongside", () => {
  const moved = snapMove(room("a", 8, 10, 3, 3), -3, 0, [hall]);
  assert.equal(moved?.x, 5);
});

test("a move that would overlap is refused", () => {
  assert.equal(snapMove(room("a", 8, 0, 3, 3), -7, 0, [hall]), null);
});

test("a room is never blocked by itself", () => {
  const moved = snapMove(hall, 10, 0, [hall]);
  assert.equal(moved?.x, 10);
});

test("resize moves only the named wall", () => {
  assert.deepEqual(snapResize(hall, "e", 2, []), room("hall", 0, 0, 6, 4));
  assert.deepEqual(snapResize(hall, "w", 2, []), room("hall", -2, 0, 6, 4));
  assert.deepEqual(snapResize(hall, "n", 1, []), room("hall", 0, -1, 4, 5));
  assert.deepEqual(snapResize(hall, "s", -2, []), room("hall", 0, 0, 4, 2));
});

test("resize below 2 x 2 is refused", () => {
  assert.equal(snapResize(hall, "e", -3, []), null);
  assert.equal(snapResize(hall, "n", -4, []), null);
});

test("resize snaps the moved wall to a neighbour one unit away", () => {
  const other = room("b", 7, 1, 3, 3);
  assert.equal(snapResize(hall, "e", 2, [other])?.w, 7);
  assert.equal(snapResize(hall, "e", 4, [other])?.w, 7);
});

test("resize into a neighbour is refused", () => {
  const other = room("b", 7, 1, 3, 3);
  assert.equal(snapResize(hall, "e", 5, [other]), null);
});
