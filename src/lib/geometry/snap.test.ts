import { test } from "node:test";
import assert from "node:assert/strict";
import type { Room } from "../plan/types.ts";
import { MIN_ROOM_SIDE } from "../plan/graph.ts";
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
  assert.equal(snapMove(room("a", 8, 0, 3, 3), -6, 0, [hall]), null);
});

test("a small room may move into a bigger one, but a room never swallows another", () => {
  assert.equal(snapMove(room("a", 8, 0, 3, 3), -7, 0, [hall])?.x, 1);
  assert.equal(snapMove(hall, 0, 0, [hall, room("a", 1, 1, 2, 2)])?.x, 0, "keeps what it already holds");
  assert.equal(snapMove(room("big", 6, 0, 6, 6), -6, 0, [hall, room("big", 6, 0, 6, 6)]), null);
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

test("a move snaps onto neighbours on the north and west sides too", () => {
  // One unit short of the hall's north wall, then one unit into it.
  assert.equal(snapMove(room("a", 0, -10, 3, 3), 0, 6, [hall])?.y, -3);
  assert.equal(snapMove(room("a", 0, -10, 3, 3), 0, 8, [hall])?.y, -3);
  // The same from the west.
  assert.equal(snapMove(room("a", -10, 0, 3, 3), 6, 0, [hall])?.x, -3);
  assert.equal(snapMove(room("a", -10, 0, 3, 3), 8, 0, [hall])?.x, -3);
});

test("a move that lands flush on one neighbour is not pulled into it by another", () => {
  const c = room("c", 3, 0, 2, 2);
  const b = room("b", 4, 2, 2, 2);
  // At (0,0) the east wall is flush on c and 1 unit short of b.
  assert.deepEqual(snapMove(room("a", 0, 10, 3, 4), 0, -10, [c, b]), room("a", 0, 0, 3, 4));
  assert.deepEqual(snapMove(room("a", 0, 10, 3, 4), 0, -10, [b, c]), room("a", 0, 0, 3, 4));
  // The same along the other axis.
  const d = room("d", 0, 4, 2, 2);
  const e = room("e", 2, 5, 2, 2);
  assert.deepEqual(snapMove(room("a", 10, 0, 4, 4), -10, 0, [d, e]), room("a", 0, 0, 4, 4));
});

test("a room flush on one side is not pulled off it by a neighbour on the other side", () => {
  const left = room("l", -3, 0, 3, 3);
  const right = room("r", 4, 0, 3, 3);
  // A 3-wide room between them: flush on the left, 1 unit short on the right.
  assert.equal(snapMove(room("a", 0, 10, 3, 3), 0, -10, [left, right])?.x, 0);
  // Flush on the right, 1 unit short on the left.
  assert.equal(snapMove(room("a", 1, 10, 3, 3), 0, -10, [left, right])?.x, 1);
});

test("resize stops flush on one neighbour when another is one unit further", () => {
  const c = room("c", 5, 0, 2, 2);
  const b = room("b", 6, 2, 2, 2);
  assert.deepEqual(snapResize(hall, "e", 1, [c, b]), room("hall", 0, 0, 5, 4));
  assert.deepEqual(snapResize(hall, "e", 1, [b, c]), room("hall", 0, 0, 5, 4));
  // Going on into c is still refused.
  assert.equal(snapResize(hall, "e", 2, [c, b]), null);
});

test("resize snaps on the north and west sides too", () => {
  const above = room("n", 0, -6, 3, 3);
  const beside = room("w", -6, 0, 3, 3);
  assert.deepEqual(snapResize(hall, "n", 2, [above]), room("hall", 0, -3, 4, 7));
  assert.deepEqual(snapResize(hall, "n", 4, [above]), room("hall", 0, -3, 4, 7));
  assert.deepEqual(snapResize(hall, "w", 2, [beside]), room("hall", -3, 0, 7, 4));
  assert.deepEqual(snapResize(hall, "w", 4, [beside]), room("hall", -3, 0, 7, 4));
});

test("the smallest room the editor allows is the smallest a plan allows", () => {
  const smallest = snapResize(hall, "e", MIN_ROOM_SIDE - hall.w, []);
  assert.equal(smallest?.w, MIN_ROOM_SIDE);
  assert.equal(snapResize(hall, "e", MIN_ROOM_SIDE - hall.w - 1, []), null);
});
