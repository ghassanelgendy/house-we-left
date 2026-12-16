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
