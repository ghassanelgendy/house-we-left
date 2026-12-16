import { test } from "node:test";
import assert from "node:assert/strict";
import { clash, contains } from "../geometry/rect.ts";
import { snapMove } from "../geometry/snap.ts";
import { editorReducer, initialEditorState } from "./editor.ts";
import { validatePlan } from "./graph.ts";
import type { Plan, Room } from "./types.ts";

const room = (key: string, x: number, y: number, w: number, h: number): Room => ({ key, name: key, kind: "other", x, y, w, h });

const base: Plan = {
  rooms: [room("bed", 0, 0, 8, 6), room("hall", 8, 0, 4, 6)],
  openings: [{ id: "entrance", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.5 }],
};

test("a room inside a room is allowed; a room half in is not", () => {
  assert.ok(contains(base.rooms[0]!, room("w", 1, 1, 2, 2)));
  assert.equal(clash(base.rooms[0]!, room("w", 1, 1, 2, 2)), false);
  assert.equal(clash(base.rooms[0]!, room("w", 7, 1, 3, 2)), true);
  assert.equal(clash(base.rooms[0]!, base.rooms[0]!), true, "identical rooms are a clash");
  assert.ok(validatePlan({ ...base, rooms: [...base.rooms, room("wardrobe", 1, 1, 2, 2)] }).ok);
  assert.equal(validatePlan({ ...base, rooms: [...base.rooms, room("bad", 7, 1, 3, 2)] }).ok, false);
});

test("two rooms inside the same room may not overlap each other", () => {
  const rooms = [...base.rooms, room("a", 1, 1, 3, 3), room("b", 2, 2, 3, 3)];
  assert.equal(validatePlan({ ...base, rooms }).ok, false);
});

test("addInside puts a room inside the selected one and keeps the plan valid", () => {
  let s = initialEditorState(base);
  s = editorReducer(s, { type: "select", key: "bed" });
  const next = editorReducer(s, { type: "addInside", kind: "storage", name: "Wardrobe" }, () => 0.3);
  assert.notEqual(next, s);
  assert.equal(next.plan.rooms.length, 3);
  const added = next.plan.rooms[2]!;
  assert.ok(contains(base.rooms[0]!, added));
  assert.ok(validatePlan(next.plan).ok);
  // The next one lands beside it, not on it.
  const again = editorReducer({ ...next, selectedKey: "bed" }, { type: "addInside", kind: "storage", name: "Shelf" }, () => 0.6);
  assert.equal(again.plan.rooms.length, 4);
  assert.ok(validatePlan(again.plan).ok);
  // Nothing selected: refused, the state comes back as it was.
  const none = { ...s, selectedKey: null };
  assert.equal(editorReducer(none, { type: "addInside", kind: "storage", name: "x" }), none);
});

test("a small room can be dragged into a bigger one and around inside it", () => {
  const small = room("closet", 9, 1, 2, 2);
  const moved = snapMove(small, -6, 1, [...base.rooms, small]);
  assert.ok(moved, "moving into the bedroom is allowed");
  assert.ok(moved && contains(base.rooms[0]!, moved));
});
