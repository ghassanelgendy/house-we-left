import { test } from "node:test";
import assert from "node:assert/strict";
import { agreement, alignedVersions, mostContested, questionsFromDiff } from "../lib/plan/diff.ts";
import { validatePlan } from "../lib/plan/graph.ts";
import type { Room, RoomKind } from "../lib/plan/types.ts";
import { demoArabicNames, demoHouse, demoMemberNamesAr, demoTitleAr } from "./house.ts";

const versions = alignedVersions(demoHouse);
const plans = versions.map((v) => v.plan);

/** The one demo room of a kind, found by kind so the test does not pin key strings. */
function onlyRoomOfKind(kind: RoomKind): Room {
  const byKey = new Map<string, Room>();
  for (const plan of plans) {
    for (const room of plan.rooms) if (room.kind === kind && !byKey.has(room.key)) byKey.set(room.key, room);
  }
  assert.equal(byKey.size, 1, `expected exactly one ${kind} room key in the demo house`);
  return [...byKey.values()][0];
}

test("demo: five aligned versions, each a valid plan", () => {
  assert.equal(versions.length, 5);
  for (const v of versions) {
    const result = validatePlan(v.plan);
    assert.deepEqual(result.ok ? [] : result.errors, [], v.memberId);
  }
});

test("demo: 3 of 5 remember the kitchen in the same place", () => {
  const { agree, total } = agreement(plans, onlyRoomOfKind("kitchen").key);
  assert.deepEqual({ agree, total }, { agree: 3, total: 5 });
});

test("demo: only one of 5 remembers the pantry", () => {
  const { agree, total } = agreement(plans, onlyRoomOfKind("storage").key);
  assert.deepEqual({ agree, total }, { agree: 1, total: 5 });
});

test("demo: the questions include one about the kitchen, in both languages", () => {
  const kitchen = onlyRoomOfKind("kitchen");
  const en = questionsFromDiff(demoHouse, "en");
  assert.ok(en.length >= 1 && en.length <= 3, `got ${en.length} questions`);
  const about = en.find((q) => q.roomKey === kitchen.key);
  assert.ok(about, `no kitchen question in: ${en.map((q) => q.text).join(" | ")}`);
  assert.match(about.text.toLowerCase(), /kitchen/);

  const ar = questionsFromDiff(demoHouse, "ar");
  assert.equal(ar.length, en.length);
  assert.deepEqual(ar.map((q) => q.roomKey), en.map((q) => q.roomKey));
  for (const q of ar) {
    assert.match(q.text, /[؀-ۿ]/);
    assert.doesNotMatch(q.text, /[{}]/);
  }
});

test("demo: the kitchen is the most contested room", () => {
  assert.equal(mostContested(plans), onlyRoomOfKind("kitchen").key);
});

test("demo: Arabic display names cover every member and reach the questions", () => {
  for (const member of demoHouse.members) {
    assert.match(demoMemberNamesAr[member.id] ?? "", /[\u0600-\u06ff]/, member.id);
  }
  assert.match(demoTitleAr, /[\u0600-\u06ff]/);
  const ar = questionsFromDiff(demoHouse, "ar", { room: demoArabicNames, member: demoMemberNamesAr });
  assert.ok(ar.length >= 1);
  for (const q of ar) assert.doesNotMatch(q.text, /[A-Za-z{}]/, q.text);
  const en = questionsFromDiff(demoHouse, "en");
  assert.ok(en.some((q) => q.text.includes("“Kitchen”")), en.map((q) => q.text).join(" | "));
});
