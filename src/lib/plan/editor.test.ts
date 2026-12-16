import { test } from "node:test";
import assert from "node:assert/strict";
import { sharedWall } from "../geometry/rect.ts";
import {
  MAX_HISTORY, canRedo, canUndo, createEditorReducer, editorReducer, initialEditorState,
} from "./editor.ts";
import type { EditorAction, EditorState } from "./editor.ts";
import { validatePlan } from "./graph.ts";
import { placeRooms } from "./place.ts";
import { MAX_ROOMS, ROOM_KINDS } from "./types.ts";
import type { Opening, Plan, Room, RoomGraph, Wall } from "./types.ts";

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function room(key: string, x: number, y: number, w = 4, h = 4): Room {
  return { key, name: key, kind: "other", x, y, w, h };
}

const ENTRANCE: Opening = { id: "entrance", type: "entrance", a: "a", b: null, wall: "s", offset: 0.5 };

function door(id: string, a: string, b: string, wall: Wall, offset = 0.5): Opening {
  return { id, type: "door", a, b, wall, offset };
}

/** a | b | c in a row, entrance under a, doors a-b and b-c. */
function row(): Plan {
  return {
    rooms: [room("a", 0, 0), room("b", 4, 0), room("c", 8, 0)],
    openings: [ENTRANCE, door("d1", "a", "b", "e"), door("d2", "b", "c", "e")],
  };
}

function start(plan: Plan = row()): EditorState {
  return initialEditorState(plan);
}

function run(state: EditorState, ...actions: EditorAction[]): EditorState {
  return actions.reduce((s, a) => editorReducer(s, a), state);
}

function assertValid(plan: Plan, note = ""): void {
  const checked = validatePlan(plan);
  assert.ok(checked.ok, `${note} ${checked.ok ? "" : checked.errors.join(" ")}`);
}

test("initial state has no selection and no history", () => {
  const s = start();
  assert.equal(s.selectedKey, null);
  assert.equal(canUndo(s), false);
  assert.equal(canRedo(s), false);
});

test("select changes only the selection and leaves history alone", () => {
  const s0 = run(start(), { type: "rename", key: "a", name: "Hall" });
  const s1 = run(s0, { type: "select", key: "b" });
  assert.equal(s1.selectedKey, "b");
  assert.equal(s1.plan, s0.plan);
  assert.equal(s1.past, s0.past);
  assert.equal(s1.future, s0.future);
  assert.equal(run(s1, { type: "select", key: "b" }), s1);
  assert.equal(run(s1, { type: "select", key: "nope" }).selectedKey, null);
  assert.equal(run(s1, { type: "select", key: null }).selectedKey, null);
});

test("move shifts a room and can be undone and redone", () => {
  const s0 = start();
  const s1 = run(s0, { type: "move", key: "c", dx: 0, dy: 2 });
  assert.deepEqual(s1.plan.rooms[2], room("c", 8, 2));
  assertValid(s1.plan);
  assert.equal(canUndo(s1), true);
  const s2 = run(s1, { type: "undo" });
  assert.deepEqual(s2.plan, s0.plan);
  assert.equal(canRedo(s2), true);
  assert.deepEqual(run(s2, { type: "redo" }).plan, s1.plan);
});

test("a move that would overlap returns the same state", () => {
  const s0 = start();
  assert.equal(run(s0, { type: "move", key: "c", dx: -3, dy: 0 }), s0);
  assert.equal(run(s0, { type: "move", key: "c", dx: 0, dy: 0 }), s0);
  assert.equal(run(s0, { type: "move", key: "nope", dx: 1, dy: 1 }), s0);
});

test("a move that pulls rooms apart drops their door", () => {
  const s = run(start(), { type: "move", key: "c", dx: 5, dy: 0 });
  assert.equal(s.plan.openings.some((o) => o.id === "d2"), false);
  assertValid(s.plan);
});

test("a door that fell off the shared stretch is put back on it", () => {
  const s = run(start(), { type: "move", key: "c", dx: 0, dy: 3 });
  const d2 = s.plan.openings.find((o) => o.id === "d2");
  assert.ok(d2);
  assertValid(s.plan);
});

test("resize grows and shrinks a wall; positive delta is outwards on every wall", () => {
  const s0 = start();
  const north = run(s0, { type: "resize", key: "a", wall: "n", delta: 2 });
  assert.deepEqual(north.plan.rooms[0], room("a", 0, -2, 4, 6));
  const west = run(s0, { type: "resize", key: "a", wall: "w", delta: -2 });
  assert.deepEqual(west.plan.rooms[0], room("a", 2, 0, 2, 4));
  assertValid(north.plan);
  assertValid(west.plan);
});

test("a resize that overlaps or makes the room too small returns the same state", () => {
  const s0 = start();
  assert.equal(run(s0, { type: "resize", key: "a", wall: "e", delta: 2 }), s0);
  assert.equal(run(s0, { type: "resize", key: "a", wall: "s", delta: -3 }), s0);
  assert.equal(run(s0, { type: "resize", key: "a", wall: "s", delta: 0 }), s0);
});

test("a move that would leave the entrance with no free wall is refused", () => {
  // The entrance room is 2 wide; a room slid under it would cover the whole south wall.
  const plan: Plan = {
    rooms: [room("a", 0, 0, 2, 2), room("b", 2, 2, 4, 4)],
    openings: [{ ...ENTRANCE }],
  };
  const s0 = start(plan);
  const s1 = run(s0, { type: "move", key: "b", dx: -3, dy: 0 });
  assert.equal(s1, s0);
});

test("add puts a 4 x 4 room on the selected room with a door, and selects it", () => {
  const s0 = run(start(), { type: "select", key: "c" });
  const s1 = editorReducer(s0, { type: "add", kind: "kitchen", name: "  Kitchen  " }, mulberry32(1));
  assert.equal(s1.plan.rooms.length, 4);
  const added = s1.plan.rooms[3];
  assert.match(added.key, /^kitchen-[a-z0-9]{4}$/);
  assert.equal(added.name, "Kitchen");
  assert.equal(added.w, 4);
  assert.equal(added.h, 4);
  assert.equal(s1.selectedKey, added.key);
  const c = s1.plan.rooms[2];
  assert.ok(sharedWall(c, added));
  assert.ok(s1.plan.openings.some((o) => o.type === "door" && o.a === "c" && o.b === added.key));
  assertValid(s1.plan);
  assert.deepEqual(run(s1, { type: "undo" }).plan, s0.plan);
});

test("add with nothing selected attaches to the entrance room and never covers the front door", () => {
  // Rooms on the other three sides leave only the south wall, where the entrance is.
  const plan: Plan = {
    rooms: [room("a", 0, 0), room("n", 0, -4), room("e", 4, 0), room("w", -4, 0)],
    openings: [{ ...ENTRANCE }],
  };
  const s = run(start(plan), { type: "add", kind: "bedroom", name: "" });
  assert.equal(s.plan.rooms.length, 5);
  const added = s.plan.rooms[4];
  assert.ok(sharedWall(s.plan.rooms[0], added));
  assert.ok(s.plan.openings.some((o) => o.type === "door" && o.a === "a" && o.b === added.key));
  assertValid(s.plan);
});

test("add to an empty plan makes the entrance room at the origin", () => {
  const s = run(start({ rooms: [], openings: [] }), { type: "add", kind: "hall", name: "Hall" });
  assert.equal(s.plan.rooms.length, 1);
  const [first] = s.plan.rooms;
  assert.deepEqual([first.x, first.y, first.w, first.h], [0, 0, 4, 4]);
  assert.deepEqual(s.plan.openings, [
    { id: "entrance", type: "entrance", a: first.key, b: null, wall: "s", offset: 0.5 },
  ]);
  assert.equal(s.selectedKey, first.key);
  assertValid(s.plan);
});

test("add is refused at the room limit", () => {
  let s = start();
  const reduce = createEditorReducer(mulberry32(7));
  while (s.plan.rooms.length < MAX_ROOMS) {
    const next = reduce(s, { type: "add", kind: "bedroom", name: "Room" });
    assert.notEqual(next, s);
    s = next;
  }
  assertValid(s.plan);
  assert.equal(new Set(s.plan.rooms.map((r) => r.key)).size, MAX_ROOMS);
  assert.equal(reduce(s, { type: "add", kind: "bedroom", name: "Room" }), s);
});

test("the same random source gives the same key", () => {
  const a = editorReducer(start(), { type: "add", kind: "garden", name: "" }, mulberry32(3));
  const b = createEditorReducer(mulberry32(3))(start(), { type: "add", kind: "garden", name: "" });
  assert.deepEqual(a.plan, b.plan);
});

test("remove drops the room, its openings and the selection", () => {
  const s0 = run(start(), { type: "select", key: "c" });
  const s1 = run(s0, { type: "remove", key: "c" });
  assert.deepEqual(s1.plan.rooms.map((r) => r.key), ["a", "b"]);
  assert.deepEqual(s1.plan.openings.map((o) => o.id), ["entrance", "d1"]);
  assert.equal(s1.selectedKey, null);
  assertValid(s1.plan);
  assert.deepEqual(run(s1, { type: "undo" }).plan, s0.plan);
});

test("remove is refused for the entrance room, for a room that holds the house together, and for unknown keys", () => {
  const s0 = start();
  assert.equal(run(s0, { type: "remove", key: "a" }), s0);
  assert.equal(run(s0, { type: "remove", key: "b" }), s0);
  assert.equal(run(s0, { type: "remove", key: "nope" }), s0);
});

test("a room that already stands alone can be removed", () => {
  const apart = run(start(), { type: "move", key: "c", dx: 6, dy: 0 });
  const s = run(apart, { type: "remove", key: "c" });
  assert.deepEqual(s.plan.rooms.map((r) => r.key), ["a", "b"]);
});

test("rename trims and caps at 60 characters; an empty name is allowed", () => {
  const s0 = start();
  const s1 = run(s0, { type: "rename", key: "b", name: `  ${"ك".repeat(70)}  ` });
  assert.equal(s1.plan.rooms[1].name, "ك".repeat(60));
  assert.equal(s1.plan.rooms[1].key, "b");
  const s2 = run(s1, { type: "rename", key: "b", name: "   " });
  assert.equal(s2.plan.rooms[1].name, "");
  assertValid(s2.plan);
  assert.equal(run(s2, { type: "rename", key: "b", name: "" }), s2);
  assert.equal(run(s2, { type: "rename", key: "nope", name: "x" }), s2);
  // An emoji is two code units: it is dropped whole, not cut in half.
  const s3 = run(s0, { type: "rename", key: "b", name: `${"x".repeat(59)}🏠` });
  assert.equal(s3.plan.rooms[1].name, "x".repeat(59));
});

test("setKind changes the kind and keeps the key", () => {
  const s0 = start();
  const s1 = run(s0, { type: "setKind", key: "b", kind: "kitchen" });
  assert.equal(s1.plan.rooms[1].kind, "kitchen");
  assert.equal(s1.plan.rooms[1].key, "b");
  assert.equal(run(s1, { type: "setKind", key: "b", kind: "kitchen" }), s1);
  assert.deepEqual(run(s1, { type: "undo" }).plan, s0.plan);
});

test("toggleDoor removes an existing door and adds one at the middle of the shared wall", () => {
  const s0 = start();
  const off = run(s0, { type: "toggleDoor", a: "b", b: "a" });
  assert.deepEqual(off.plan.openings.map((o) => o.id), ["entrance", "d2"]);
  assertValid(off.plan);

  // b now reaches from y=2 to y=6 beside a (y 0..4): the shared stretch is y 2..4.
  const shifted = run(off, { type: "move", key: "c", dx: 0, dy: 2 }, { type: "move", key: "b", dx: 0, dy: 2 });
  const on = run(shifted, { type: "toggleDoor", a: "a", b: "b" });
  const made = on.plan.openings.find((o) => o.type === "door" && o.a === "a" && o.b === "b");
  assert.ok(made);
  assert.equal(made.wall, "e");
  assert.equal(made.offset, 0.75);
  assert.equal(new Set(on.plan.openings.map((o) => o.id)).size, on.plan.openings.length);
  assertValid(on.plan);
});

test("toggleDoor is refused when the rooms share no wall", () => {
  const s0 = start();
  assert.equal(run(s0, { type: "toggleDoor", a: "a", b: "c" }), s0);
  assert.equal(run(s0, { type: "toggleDoor", a: "a", b: "a" }), s0);
  assert.equal(run(s0, { type: "toggleDoor", a: "a", b: "nope" }), s0);
});

test("a new change clears redo; undo and redo with nothing to do return the same state", () => {
  const s0 = start();
  assert.equal(run(s0, { type: "undo" }), s0);
  assert.equal(run(s0, { type: "redo" }), s0);
  const s1 = run(s0, { type: "setKind", key: "a", kind: "hall" }, { type: "undo" });
  assert.equal(canRedo(s1), true);
  const s2 = run(s1, { type: "rename", key: "a", name: "Hall" });
  assert.equal(canRedo(s2), false);
});

test("undo clears a selection whose room is gone", () => {
  const s0 = run(start(), { type: "add", kind: "bedroom", name: "New" });
  assert.notEqual(s0.selectedKey, null);
  assert.equal(run(s0, { type: "undo" }).selectedKey, null);
});

test("history is capped", () => {
  let s = start();
  for (let i = 0; i < MAX_HISTORY + 20; i++) {
    s = run(s, { type: "rename", key: "a", name: `n${i}` });
  }
  assert.equal(s.past.length, MAX_HISTORY);
  assert.equal(s.past.at(-1)?.rooms[0].name, `n${MAX_HISTORY + 18}`);
});

test("coalesced moves of one drag make a single history entry", () => {
  const s0 = start();
  const s1 = run(
    s0,
    { type: "move", key: "c", dx: 0, dy: 1 },
    { type: "move", key: "c", dx: 0, dy: 1, coalesce: true },
    { type: "move", key: "c", dx: 0, dy: 1, coalesce: true },
  );
  assert.equal(s1.plan.rooms[2].y, 3);
  assert.equal(s1.past.length, 1);
  assert.deepEqual(run(s1, { type: "undo" }).plan, s0.plan);
});

test("a drag made only of coalesced moves is still one entry, started by its first move", () => {
  const s0 = run(start(), { type: "rename", key: "a", name: "Hall" });
  const s1 = run(
    s0,
    { type: "move", key: "c", dx: 0, dy: 1, coalesce: true },
    { type: "move", key: "c", dx: 0, dy: 1, coalesce: true },
  );
  assert.equal(s1.past.length, 2);
  assert.deepEqual(run(s1, { type: "undo" }).plan, s0.plan);
});

test("coalescing stops at another room, a select, an undo or a plain move", () => {
  const drag = (key: string): EditorAction => ({ type: "move", key, dx: 0, dy: 1, coalesce: true });
  const base = run(start(), drag("c"), drag("c"));
  assert.equal(base.past.length, 1);
  // Another room: a new entry.
  assert.equal(run(base, { type: "move", key: "c", dx: 0, dy: -2, coalesce: true }, drag("b")).past.length, 2);
  // Pointer up then down again (select) starts a new drag of the same room.
  assert.equal(run(base, { type: "select", key: "c" }, drag("c")).past.length, 2);
  // A move without the flag starts a new entry.
  assert.equal(run(base, { type: "move", key: "c", dx: 0, dy: 1 }).past.length, 2);
  // After undo there is no drag to join.
  const undone = run(base, { type: "undo" }, drag("c"));
  assert.equal(undone.past.length, 1);
  assert.equal(undone.plan.rooms[2].y, 1);
  // A rename in between ends the drag as well.
  assert.equal(run(base, { type: "rename", key: "c", name: "x" }, drag("c")).past.length, 3);
});

test("a move and a resize of the same room coalesce; a refused step keeps the drag open", () => {
  const s0 = start();
  const s1 = run(
    s0,
    { type: "resize", key: "c", wall: "e", delta: 1 },
    { type: "resize", key: "c", wall: "w", delta: 5, coalesce: true },
    { type: "resize", key: "c", wall: "e", delta: 1, coalesce: true },
    { type: "move", key: "c", dx: 0, dy: 1, coalesce: true },
  );
  assert.equal(s1.past.length, 1);
  assert.deepEqual(s1.plan.rooms[2], room("c", 8, 1, 6, 4));
  assert.deepEqual(run(s1, { type: "undo" }).plan, s0.plan);
});

/* ---------- Randomised: every plan stays valid and every change can be undone ---------- */

function randomGraph(random: () => number): RoomGraph {
  const int = (n: number) => Math.floor(random() * n);
  const count = 1 + int(8);
  const graph: RoomGraph = { language: "en", entranceRoomId: "r1", rooms: [], relations: [], unclear: [] };
  for (let i = 0; i < count; i++) {
    graph.rooms.push({
      id: `r${i + 1}`, name: `Room ${i + 1}`, kind: ROOM_KINDS[int(ROOM_KINDS.length)],
      size: (["tiny", "small", "medium", "large"] as const)[int(4)],
      shape: (["square", "wide", "long", "narrow"] as const)[int(4)],
    });
    if (i > 0) {
      graph.relations.push({
        from: `r${1 + int(i)}`, to: `r${i + 1}`,
        direction: (["left", "right", "ahead", "behind", "unknown"] as const)[int(5)],
        connects: "door", evidence: "",
      });
    }
  }
  return graph;
}

function randomAction(state: EditorState, random: () => number): EditorAction {
  const int = (n: number) => Math.floor(random() * n);
  const keys = state.plan.rooms.map((r) => r.key);
  const key = () => (random() < 0.05 ? "missing" : keys[int(keys.length)]);
  const walls: Wall[] = ["n", "e", "s", "w"];
  switch (int(12)) {
    case 0: case 1: case 2:
      return { type: "move", key: key(), dx: int(9) - 4, dy: int(9) - 4, coalesce: random() < 0.3 };
    case 3: case 4:
      return { type: "resize", key: key(), wall: walls[int(4)], delta: int(7) - 3, coalesce: random() < 0.3 };
    case 5:
      return { type: "add", kind: ROOM_KINDS[int(ROOM_KINDS.length)], name: `New ${int(100)}` };
    case 6:
      return { type: "remove", key: key() };
    case 7:
      return { type: "rename", key: key(), name: `Name ${int(5)}` };
    case 8:
      return { type: "setKind", key: key(), kind: ROOM_KINDS[int(ROOM_KINDS.length)] };
    case 9:
      return { type: "toggleDoor", a: key(), b: key() };
    case 10:
      return random() < 0.5 ? { type: "undo" } : { type: "redo" };
    default:
      return { type: "select", key: random() < 0.2 ? null : key() };
  }
}

test("random action sequences keep the plan valid and undoable", () => {
  let changes = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const random = mulberry32(seed);
    const { plan } = placeRooms(randomGraph(random));
    assertValid(plan, `seed ${seed}, placer output:`);
    let state = initialEditorState(plan);
    for (let step = 0; step < 30; step++) {
      const action = randomAction(state, random);
      const before = structuredClone(state.plan);
      const next = editorReducer(state, action, random);
      const note = `seed ${seed}, step ${step}, ${JSON.stringify(action)}:`;
      // The reducer never changes the state it was given.
      assert.deepEqual(state.plan, before, note);
      assertValid(next.plan, note);
      assert.ok(next.past.length <= MAX_HISTORY, note);
      assert.ok(
        next.selectedKey === null || next.plan.rooms.some((r) => r.key === next.selectedKey), note,
      );
      if (next.plan !== state.plan && action.type !== "undo" && action.type !== "redo") {
        changes++;
        assert.equal(next.future.length, 0, note);
        const joined = next.past.length === state.past.length && state.past.length < MAX_HISTORY;
        const undone = editorReducer(next, { type: "undo" });
        if (joined) {
          // A coalesced step: undo goes back to where the whole drag began.
          assert.ok((action.type === "move" || action.type === "resize") && action.coalesce, note);
          assert.deepEqual(undone.plan, state.past.at(-1), note);
        } else {
          assert.deepEqual(undone.plan, before, note);
          assert.deepEqual(editorReducer(undone, { type: "redo" }).plan, next.plan, note);
        }
      } else if (action.type !== "undo" && action.type !== "redo" && action.type !== "select") {
        assert.equal(next, state, note);
      }
      state = next;
    }
  }
  // The sequences must really exercise the editor, not be refused all the time.
  assert.ok(changes > 2000, `only ${changes} changes`);
});

test("furniture survives room move, resize, rename, door toggle and addRoom, and can be moved/rotated/removed", () => {
  const s0 = run(
    start(),
    { type: "addFurniture", roomKey: "b", kind: "sofa" },
    { type: "addFurniture", roomKey: "c", kind: "bed" },
  );
  assert.equal(s0.plan.furniture?.length, 2);
  const sofa = s0.plan.furniture![0]!;
  // Survives rename, setKind, toggleDoor, move, resize, addRoom.
  const s1 = run(
    s0,
    { type: "rename", key: "b", name: "Salon" },
    { type: "setKind", key: "b", kind: "living" },
    { type: "toggleDoor", a: "a", b: "b" },
    { type: "toggleDoor", a: "a", b: "b" },
    { type: "move", key: "c", dx: 0, dy: 1 },
    { type: "resize", key: "c", wall: "e", delta: 1 },
    { type: "add", kind: "kitchen", name: "Kitchen" },
  );
  assert.equal(s1.plan.furniture?.length, 2);
  assertValid(s1.plan);

  // Move furniture clamps inside room and coalesces drags.
  const s2 = run(
    s1,
    { type: "moveFurniture", id: sofa.id, u: 0.99, v: 0.01, coalesce: true },
    { type: "moveFurniture", id: sofa.id, u: 0.25, v: 0.75, coalesce: true },
  );
  const moved = s2.plan.furniture?.find((f) => f.id === sofa.id);
  assert.deepEqual({ u: moved?.u, v: moved?.v }, { u: 0.25, v: 0.75 });
  assert.equal(s2.past.length, s1.past.length + 1);

  // Rotate and remove furniture.
  const s3 = run(s2, { type: "rotateFurniture", id: sofa.id });
  assert.equal(s3.plan.furniture?.find((f) => f.id === sofa.id)?.rot, 90);
  const s4 = run(s3, { type: "removeFurniture", id: sofa.id });
  assert.equal(s4.plan.furniture?.length, 1);
  assertValid(s4.plan);
});

test("duplicate copies a room as it is, with its furniture, at the place asked", () => {
  const plan: Plan = {
    rooms: [room("a", 0, 0), room("b", 4, 0, 3, 2)],
    openings: [ENTRANCE, door("d1", "a", "b", "e", 0.5)],
    furniture: [{ id: "f-1", roomKey: "b", kind: "bed", u: 0.3, v: 0.5, rot: 90 }],
  };
  const start = initialEditorState(plan);
  const next = editorReducer(start, { type: "duplicate", key: "b", x: 4, y: 2 }, mulberry32(1));
  assert.notEqual(next, start);
  assert.equal(next.plan.rooms.length, 3);
  const copy = next.plan.rooms.find((r) => r.key !== "a" && r.key !== "b")!;
  assert.deepEqual([copy.x, copy.y, copy.w, copy.h, copy.name, copy.kind], [4, 2, 3, 2, "b", "other"]);
  assert.equal(next.selectedKey, copy.key);
  const moved = next.plan.furniture!.filter((f) => f.roomKey === copy.key);
  assert.equal(moved.length, 1);
  assert.notEqual(moved[0]!.id, "f-1");
  assert.equal(moved[0]!.rot, 90);
  assert.ok(validatePlan(next.plan).ok);
  assert.equal(editorReducer(next, { type: "undo" }).plan, plan);
});

test("duplicate at a taken place changes nothing; without a place it finds free ground", () => {
  const plan: Plan = { rooms: [room("a", 0, 0), room("b", 4, 0)], openings: [ENTRANCE, door("d1", "a", "b", "e", 0.5)] };
  const start = initialEditorState(plan);
  assert.equal(editorReducer(start, { type: "duplicate", key: "b", x: 2, y: 0 }), start);
  const free = editorReducer(start, { type: "duplicate", key: "b" }, mulberry32(2));
  assert.equal(free.plan.rooms.length, 3);
  assert.ok(validatePlan(free.plan).ok);
});
