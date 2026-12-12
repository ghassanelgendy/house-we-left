import { test } from "node:test";
import assert from "node:assert/strict";
import { alignPlan, flipPlan } from "./align.ts";
import {
  agreement, alignedVersions, diffPlans, mostContested, questionsFromDiff, roomSpatialSummary, stances,
} from "./diff.ts";
import { validatePlan } from "./graph.ts";
import type { House, Member, Plan, PlanVersion, Room, RoomKind } from "./types.ts";

function room(key: string, kind: RoomKind, x: number, y: number, w: number, h: number): Room {
  return { key, name: key, kind, x, y, w, h };
}

/*
 * Already aligned: entrance in the middle of the hall's south wall, at (0, 0).
 *
 *            | living |
 *   bed      |  hall  | kitchen
 *              entrance
 */
const base: Plan = {
  rooms: [
    room("hall", "hall", -2, -4, 4, 4),
    room("kitchen", "kitchen", 2, -4, 4, 4),
    room("bed", "bedroom", -6, -4, 4, 4),
    room("living", "living", -2, -8, 4, 4),
  ],
  openings: [{ id: "front", type: "entrance", a: "hall", b: null, wall: "s", offset: 0.5 }],
};

/** A copy of the base plan with some rooms replaced, removed (null) or added. */
function variant(changes: Record<string, Room | null>): Plan {
  const rooms = base.rooms
    .map((r) => (r.key in changes ? changes[r.key] : r))
    .filter((r) => r !== null);
  const added = Object.values(changes).filter(
    (r) => r !== null && !base.rooms.some((b) => b.key === r.key),
  ) as Room[];
  return { rooms: [...rooms, ...added], openings: base.openings };
}

const kitchenAhead = room("kitchen", "kitchen", 2, -8, 4, 4);

function houseOf(plans: Plan[], names: string[], ownerIndex = 0): House {
  const members: Member[] = names.map((displayName, i) => ({
    id: `m${i}`, displayName, role: i === ownerIndex ? "owner" : "contributor",
  }));
  const versions: PlanVersion[] = plans.map((plan, i) => ({
    id: `v${i}`, memberId: `m${i}`, source: "manual", plan, updatedAt: "2026-12-11T00:00:00Z",
  }));
  return {
    id: "h", title: "Test house", locale: "en", members, versions, pins: [],
    createdAt: "2026-12-11T00:00:00Z", updatedAt: "2026-12-11T00:00:00Z",
  };
}

test("agreement: five copies with the kitchen moved in two gives 3 of 5", () => {
  const moved = variant({ kitchen: kitchenAhead });
  const result = agreement([base, moved, base, moved, base], "kitchen");
  assert.deepEqual(result, { agree: 3, total: 5, reference: { x: 2, y: -4, w: 4, h: 4 } });
  assert.deepEqual(agreement([base, moved, base, moved, base], "hall").agree, 5);
});

test("agreement: the reference is the per-coordinate lower median", () => {
  const plans = [
    variant({ kitchen: room("kitchen", "kitchen", 2, -4, 4, 4) }),
    variant({ kitchen: room("kitchen", "kitchen", 3, -6, 6, 2) }),
    variant({ kitchen: room("kitchen", "kitchen", 4, -5, 2, 6) }),
    variant({ kitchen: room("kitchen", "kitchen", 9, -9, 5, 5) }),
  ];
  // Sorted x 2,3,4,9; y -9,-6,-5,-4; w 2,4,5,6; h 2,4,5,6: lower median of each.
  assert.deepEqual(agreement(plans, "kitchen").reference, { x: 3, y: -6, w: 4, h: 4 });
});

test("agreement: half of the reference's area is enough, less is not", () => {
  const at = (x: number): Plan => variant({ kitchen: room("kitchen", "kitchen", x, -4, 4, 4) });
  // Reference x = 2 (median of 2, 2, x). Shifted by 2 overlaps exactly half.
  assert.equal(agreement([base, base, at(4)], "kitchen").agree, 3);
  assert.equal(agreement([base, base, at(5)], "kitchen").agree, 2);
});

test("agreement: plans without the room count in the total only", () => {
  const without = variant({ kitchen: null });
  const pantry = variant({ pantry: room("pantry", "storage", 6, -4, 2, 2) });
  assert.deepEqual(agreement([base, without, without], "kitchen"), {
    agree: 1, total: 3, reference: { x: 2, y: -4, w: 4, h: 4 },
  });
  assert.deepEqual(agreement([base, pantry, base, base, base], "pantry"), {
    agree: 1, total: 5, reference: { x: 6, y: -4, w: 2, h: 2 },
  });
  assert.deepEqual(agreement([base, without], "nowhere"), { agree: 0, total: 2, reference: null });
  assert.deepEqual(agreement([], "kitchen"), { agree: 0, total: 0, reference: null });
});

test("diffPlans of a plan with itself is empty", () => {
  assert.deepEqual(diffPlans(base, base), []);
  assert.deepEqual(diffPlans(base, structuredClone(base)), []);
});

test("diffPlans reports missing, moved and re-sided rooms only", () => {
  const other = variant({
    kitchen: kitchenAhead,                              // right -> ahead-right diagonal
    bed: room("bed", "bedroom", -6, -6, 4, 4),          // same side, moved 2
    living: room("living", "living", -2, -9, 4, 5),     // same side, moved 0.5
    pantry: room("pantry", "storage", 6, -4, 2, 2),
  });
  const diffs = diffPlans(base, other);
  assert.deepEqual(diffs, [
    { roomKey: "kitchen", inA: true, inB: true, sideA: "right", sideB: "ahead", centreOffset: 4 },
    { roomKey: "bed", inA: true, inB: true, sideA: "left", sideB: "left", centreOffset: 2 },
    { roomKey: "pantry", inA: false, inB: true, sideA: null, sideB: "right", centreOffset: null },
  ]);
  const back = diffPlans(other, base);
  assert.deepEqual(back.find((d) => d.roomKey === "pantry"), {
    roomKey: "pantry", inA: true, inB: false, sideA: "right", sideB: null, centreOffset: null,
  });
});

test("diffPlans sides: ahead is up the page, the entrance room is 'same'", () => {
  const other = variant({
    hall: room("hall", "hall", -2, -4, 4, 4),
    living: room("living", "living", -2, 0, 4, 4),
  });
  const living = diffPlans(base, other).find((d) => d.roomKey === "living");
  assert.equal(living?.sideA, "ahead");
  assert.equal(living?.sideB, "behind");
  const moved = variant({ hall: null });
  const hall = diffPlans(base, moved).find((d) => d.roomKey === "hall");
  assert.equal(hall?.sideA, "same");
});

test("alignedVersions aligns each plan and un-mirrors against the owner's", () => {
  const shifted: Plan = {
    rooms: base.rooms.map((r) => ({ ...r, x: r.x + 30, y: r.y + 12 })),
    openings: base.openings,
  };
  const mirrored = flipPlan(base);
  const house = houseOf([shifted, base, mirrored], ["Mona", "Karim", "Laila"], 1);
  const input = structuredClone(house);
  const versions = alignedVersions(house);
  assert.deepEqual(versions.map((v) => v.memberId), ["m0", "m1", "m2"]);
  for (const v of versions) {
    assert.deepEqual(v.plan, base);
    assert.equal(validatePlan(v.plan).ok, true);
  }
  assert.deepEqual(house, input);
});

test("alignedVersions uses the first version when nobody is the owner", () => {
  const mirrored = flipPlan(base);
  const house = houseOf([mirrored, base], ["Mona", "Karim"], -1);
  const versions = alignedVersions(house);
  assert.deepEqual(versions[0].plan, alignPlan(mirrored));
  assert.deepEqual(versions[1].plan, alignPlan(mirrored));
  assert.deepEqual(alignedVersions(houseOf([], [])), []);
});

test("questionsFromDiff asks about sides, lone rooms and sizes, in that order", () => {
  const named: Plan = {
    rooms: base.rooms.map((r) => ({ ...r, name: `the ${r.key}` })),
    openings: base.openings,
  };
  const karim = variant({
    kitchen: kitchenAhead,
    pantry: { ...room("pantry", "storage", 6, -4, 2, 2), name: "the pantry" },
  });
  const laila = variant({ bed: room("bed", "bedroom", -10, -6, 8, 6) });
  const house = houseOf([named, karim, laila], ["Mona", "Karim", "Laila"]);
  const questions = questionsFromDiff(house, "en");
  assert.deepEqual(questions, [
    {
      roomKey: "kitchen",
      text: "Mona and Karim remember “the kitchen” on different sides of “the hall”. Where was it for you?",
    },
    { roomKey: "pantry", text: "Only Karim remembers “the pantry”. Do you remember it?" },
    {
      roomKey: "bed",
      text: "Laila remembers “the bed” much bigger than Mona does. How big was it for you?",
    },
  ]);
  assert.deepEqual(questionsFromDiff(house, "en"), questions);

  const arabic = questionsFromDiff(house, "ar");
  assert.deepEqual(arabic.map((q) => q.roomKey), ["kitchen", "pantry", "bed"]);
  for (const q of arabic) {
    assert.match(q.text, /[؀-ۿ]/);
    assert.doesNotMatch(q.text, /[{}]/);
  }
  assert.ok(arabic[0].text.includes("Mona") && arabic[0].text.includes("«the hall»"));
  assert.ok(arabic[0].text.includes("«the kitchen»"));

  // Display names replace the stored ones, for rooms and for members.
  const renamed = questionsFromDiff(house, "ar", {
    room: { kitchen: "المطبخ", hall: "الصالة" },
    member: { [house.members[0].id]: "منى" },
  });
  assert.deepEqual(renamed.map((q) => q.roomKey), ["kitchen", "pantry", "bed"]);
  assert.ok(renamed[0].text.includes("«المطبخ»") && renamed[0].text.includes("«الصالة»"));
  assert.ok(renamed[0].text.includes("منى") && !renamed[0].text.includes("Mona"));
  assert.ok(renamed[0].text.includes("Karim"));
  assert.ok(renamed[1].text.includes("«the pantry»"));
  assert.deepEqual(questionsFromDiff(house, "en", {}), questions);
});

test("stances and mostContested follow the agreement rule", () => {
  const moved = variant({ kitchen: kitchenAhead });
  const without = variant({ kitchen: null });
  const plans = [base, moved, base, without];
  assert.deepEqual(stances(plans, "kitchen"), ["agrees", "differs", "agrees", "absent"]);
  assert.deepEqual(stances(plans, "nowhere"), ["absent", "absent", "absent", "absent"]);
  const { agree } = agreement(plans, "kitchen");
  assert.equal(stances(plans, "kitchen").filter((s) => s === "agrees").length, agree);
  assert.equal(mostContested(plans), "kitchen");
  // Nothing contested: the first room.
  assert.equal(mostContested([base, base]), "hall");
  assert.equal(mostContested([]), null);
});

test("questionsFromDiff returns at most three, the most contested of each kind first", () => {
  const two = variant({ kitchen: kitchenAhead, bed: room("bed", "bedroom", -6, -8, 4, 4) });
  const one = variant({ bed: room("bed", "bedroom", -6, -8, 4, 4) });
  const extra = variant({
    a: room("a", "other", 10, 0, 1, 1), b: room("b", "other", 12, 0, 1, 1),
  });
  // bed: 2 of 4 away from the agreed place... kitchen: 1 of 4.
  const house = houseOf([base, two, one, extra], ["Mona", "Karim", "Laila", "Omar"]);
  const questions = questionsFromDiff(house, "en");
  // Top of each kind first (sides: bed, lone rooms: a), then the runner-up.
  assert.deepEqual(questions.map((q) => q.roomKey), ["bed", "a", "kitchen"]);
});

test("questionsFromDiff has nothing to ask when versions match or stand alone", () => {
  assert.deepEqual(questionsFromDiff(houseOf([base, base], ["Mona", "Karim"]), "en"), []);
  assert.deepEqual(questionsFromDiff(houseOf([base], ["Mona"]), "en"), []);
  assert.deepEqual(questionsFromDiff(houseOf([], []), "ar"), []);
});

test("roomSpatialSummary computes grounded disagreement and centre spread across visible plans", () => {
  const moved = variant({ kitchen: kitchenAhead });
  const without = variant({ kitchen: null });

  assert.deepEqual(roomSpatialSummary([base, base], "kitchen"), {
    visibleCount: 2,
    drawnCount: 2,
    agreeCount: 2,
    differCount: 0,
    missingCount: 0,
    centreSpread: 0,
  });

  // kitchenAhead is shifted by -4 on y, so centreSpread is 4 units.
  assert.deepEqual(roomSpatialSummary([base, moved, base, without], "kitchen"), {
    visibleCount: 4,
    drawnCount: 3,
    agreeCount: 2,
    differCount: 1,
    missingCount: 1,
    centreSpread: 4,
  });

  // Only one plan draws the room.
  assert.deepEqual(roomSpatialSummary([base, without], "kitchen"), {
    visibleCount: 2,
    drawnCount: 1,
    agreeCount: 1,
    differCount: 0,
    missingCount: 1,
    centreSpread: 0,
  });

  // Empty plans list.
  assert.deepEqual(roomSpatialSummary([], "kitchen"), {
    visibleCount: 0,
    drawnCount: 0,
    agreeCount: 0,
    differCount: 0,
    missingCount: 0,
    centreSpread: 0,
  });
});
