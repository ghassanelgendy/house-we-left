import { test } from "node:test";
import assert from "node:assert/strict";
import { adoptChoices } from "./adopt.ts";
import { matchRooms, renameRooms } from "./match.ts";
import type { Plan, Room } from "./types.ts";

const room = (key: string, kind: Room["kind"], x: number, y: number, w: number, h: number, name = key): Room =>
  ({ key, name, kind, x, y, w, h });

/** A hall, a kitchen to its left and a bedroom above, entrance on the hall's south wall. */
function house(hallW: number, hallKey: string): Plan {
  return {
    rooms: [
      room(hallKey, "hall", 0, 0, hallW, 6, "Hall"),
      room("kitchen-1", "kitchen", -5, 0, 5, 4),
      room("bed-1", "bedroom", 0, -5, 6, 5),
    ],
    openings: [{ id: "o1", type: "entrance", a: hallKey, b: null, wall: "s", offset: 0.5 }],
  };
}

test("a hall 2 wide and a hall 3 wide in the same place are one room", () => {
  const m = matchRooms(house(3, "hall-b"), house(2, "hall-a").rooms);
  assert.equal(m.get("hall-b"), "hall-a");
  assert.equal(m.size, 1);
});

test("rooms of different kinds, or far apart, are not the same room", () => {
  const far: Room[] = [room("hall-z", "hall", 30, 30, 2, 6)];
  assert.equal(matchRooms(house(2, "hall-b"), far).size, 0);
  const wrong: Room[] = [room("bath-1", "bathroom", 0, 0, 2, 6)];
  assert.equal(matchRooms(house(2, "hall-b"), wrong).size, 0);
});

test("each room is used once, the better fit first", () => {
  const pool: Room[] = [room("bed-a", "bedroom", 0, 0, 4, 4)];
  const plan: Plan = {
    rooms: [room("bed-x", "bedroom", 1, 1, 2, 2), room("bed-y", "bedroom", 0, 0, 4, 4)],
    openings: [],
  };
  assert.deepEqual([...matchRooms(plan, pool)], [["bed-y", "bed-a"]]);
});

test("renaming moves doors and furniture along", () => {
  const p = house(2, "hall-b");
  const r = renameRooms({ ...p, furniture: [{ id: "f", roomKey: "hall-b", kind: "bed", u: 0.5, v: 0.5, rot: 0 }] }, new Map([["hall-b", "hall-a"]]));
  assert.equal(r.openings[0]!.a, "hall-a");
  assert.equal(r.furniture![0]!.roomKey, "hall-a");
});

test("adopting a hall that is mine under another key moves mine and adds no twin", () => {
  const mine = house(2, "hall-a");
  const theirs = house(3, "hall-b");
  const hall = adoptChoices(mine, theirs).filter((c) => c.roomKey === "hall-b");
  assert.equal(hall.length, 1);
  assert.equal(hall[0]!.into, "hall-a");
  assert.equal(hall[0]!.add, false);
  const r = hall[0]!.result;
  assert.ok(r.ok || r.why === "overlap", "moves my hall, or says it would overlap");
});
