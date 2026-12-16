import { test } from "node:test";
import assert from "node:assert/strict";
import { demoHouse } from "../../demo/house.ts";
import { adoptRoom } from "./adopt.ts";
import { alignPlan, alignTransform, unalignRect } from "./align.ts";
import { validatePlan } from "./graph.ts";
import type { Plan } from "./types.ts";

const full = demoHouse.versions[0]!.plan;

/** A version that lacks one room (and what touched it), as a relative who never drew it would have. */
function without(plan: Plan, key: string): Plan {
  return {
    rooms: plan.rooms.filter((r) => r.key !== key),
    openings: plan.openings.filter((o) => o.a !== key && o.b !== key),
    ...(plan.furniture ? { furniture: plan.furniture.filter((f) => f.roomKey !== key) } : {}),
  };
}

test("unalignRect undoes alignPlan for every room of every version", () => {
  for (const v of demoHouse.versions) {
    const t = alignTransform(v.plan);
    const aligned = alignPlan(v.plan);
    for (const r of aligned.rooms) {
      const orig = v.plan.rooms.find((o) => o.key === r.key)!;
      assert.deepEqual(unalignRect(r, t), { x: orig.x, y: orig.y, w: orig.w, h: orig.h }, `${v.id} ${r.key}`);
    }
  }
});

test("a room I lack is added where the other person drew it, with its key, and the plan stays valid", () => {
  let tried = 0;
  for (const key of full.rooms.map((r) => r.key)) {
    const mine = without(full, key);
    if (validatePlan(mine).ok === false) continue;
    const got = adoptRoom(mine, full, key);
    if (!got.ok) continue;
    tried++;
    assert.equal(got.added, true);
    assert.equal(validatePlan(got.plan).ok, true, key);
    const back = got.plan.rooms.find((r) => r.key === key)!;
    const orig = full.rooms.find((r) => r.key === key)!;
    assert.deepEqual({ x: back.x, y: back.y, w: back.w, h: back.h }, { x: orig.x, y: orig.y, w: orig.w, h: orig.h }, key);
  }
  assert.ok(tried >= 3, `only ${tried} rooms were tried`);
});

test("it works from every other version of the demo house into every one", () => {
  let adopted = 0;
  for (const a of demoHouse.versions) {
    for (const b of demoHouse.versions) {
      if (a === b) continue;
      for (const room of b.plan.rooms) {
        const got = adoptRoom(a.plan, b.plan, room.key);
        if (!got.ok) continue;
        adopted++;
        assert.equal(validatePlan(got.plan).ok, true, `${b.id} to ${a.id}: ${room.key}`);
      }
    }
  }
  assert.ok(adopted > 3, `only ${adopted} rooms could be taken`);
});

test("a room already the same, or a room theirs does not have, is a plain no", () => {
  assert.deepEqual(adoptRoom(full, full, full.rooms[0]!.key), { ok: false, why: "same" });
  assert.deepEqual(adoptRoom(full, full, "nope"), { ok: false, why: "missing" });
});

import { flipPlan } from "./align.ts";

/** The demo plan with a few pieces of furniture in one room. */
function furnished(plan: Plan, key: string): Plan {
  return {
    ...plan,
    furniture: [
      { id: "f-a", roomKey: key, kind: "custom", u: 0.25, v: 0.3, rot: 90, label: "Piano" },
      { id: "f-b", roomKey: key, kind: "custom", u: 0.7, v: 0.6, rot: 0, label: "Rug" },
    ],
  };
}

test("furniture comes along with a new room, in the right place whichever way the plans are turned", () => {
  const key = full.rooms.find((r) => !r.key.startsWith("hall"))!.key;
  const theirs = furnished(full, key);
  const base = alignPlan(full);
  for (const [name, mine, other] of [
    ["same turn", without(base, key), alignPlan(theirs)],
    ["they are mirrored", without(base, key), flipPlan(alignPlan(theirs))],
  ] as const) {
    const got = adoptRoom(mine, other, key);
    assert.ok(got.ok, `${name}: ${got.ok ? "" : got.why}`);
    if (!got.ok) continue;
    const items = (got.plan.furniture ?? []).filter((f) => f.roomKey === key);
    const want = (alignPlan(theirs).furniture ?? []).map((f) => [f.label, f.u, f.v, f.rot]);
    assert.deepEqual(items.map((f) => [f.label, f.u, f.v, f.rot]).sort(), want.sort(), name);
  }
});

test("furniture alone replaces mine in that room, and needs theirs to have some", () => {
  const key = full.rooms[1]!.key;
  const theirs = furnished(full, key);
  const mine: Plan = { ...full, furniture: [{ id: "f-a", roomKey: key, kind: "bed", u: 0.5, v: 0.5, rot: 0 }] };
  const got = adoptRoom(mine, theirs, key, "furniture");
  assert.ok(got.ok);
  if (got.ok) {
    assert.deepEqual(got.plan.furniture?.map((f) => f.label).sort(), ["Piano", "Rug"]);
    assert.equal(new Set(got.plan.furniture?.map((f) => f.id)).size, 2);
  }
  assert.deepEqual(adoptRoom(full, full, key, "furniture"), { ok: false, why: "nofurniture" });
});

import { bestFlip } from "./align.ts";

test("an adopted room sits exactly where its outline is drawn in my own frame", () => {
  let checked = 0;
  for (const a of demoHouse.versions) {
    for (const b of demoHouse.versions) {
      if (a === b) continue;
      const mineAligned = alignPlan(a.plan);
      const back = alignTransform(a.plan);
      const theirs = bestFlip(alignPlan(b.plan), mineAligned);
      for (const room of theirs.rooms) {
        const got = adoptRoom(a.plan, b.plan, room.key);
        if (!got.ok) continue;
        const want = unalignRect(room, back);
        const placed = got.plan.rooms.find((r) => r.key === room.key)!;
        if (got.exact) {
          assert.deepEqual({ x: placed.x, y: placed.y, w: placed.w, h: placed.h }, want, `${b.id} to ${a.id}: ${room.key}`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked > 3, `only ${checked} rooms checked`);
});

test("a room that floats free of mine is still placed exactly, not pulled against a wall", () => {
  const mine: Plan = {
    rooms: [{ key: "hall", name: "Hall", kind: "hall", x: 0, y: 0, w: 4, h: 4 }],
    openings: [{ id: "entrance", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.5 }],
  };
  const theirs: Plan = {
    rooms: [...mine.rooms, { key: "shed", name: "Shed", kind: "garden", x: 20, y: -9, w: 3, h: 3 }],
    openings: mine.openings,
  };
  const got = adoptRoom(mine, theirs, "shed");
  assert.ok(got.ok && got.exact);
  if (got.ok) assert.deepEqual(got.plan.rooms.find((r) => r.key === "shed"), theirs.rooms[1]);
});

test("a room can be adopted into the inside of one of mine, but not on top of it", () => {
  const mine: Plan = {
    rooms: [{ key: "bed", name: "Bed", kind: "bedroom", x: 0, y: 0, w: 8, h: 6 }, { key: "hall", name: "Hall", kind: "hall", x: 8, y: 0, w: 4, h: 6 }],
    openings: [{ id: "entrance", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.5 }],
  };
  const inside = { ...mine, rooms: [...mine.rooms, { key: "robe", name: "Wardrobe", kind: "storage" as const, x: 1, y: 1, w: 2, h: 2 }] };
  const got = adoptRoom(mine, inside, "robe");
  assert.ok(got.ok && got.exact);
  const half = { ...mine, rooms: [...mine.rooms, { key: "bad", name: "Bad", kind: "storage" as const, x: 7, y: 1, w: 3, h: 2 }] };
  const moved = adoptRoom(mine, half, "bad");
  assert.ok(!moved.ok || !moved.exact, "half in two rooms cannot be exact");
});
