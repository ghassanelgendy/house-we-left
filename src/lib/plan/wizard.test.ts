import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePlan, validateRoomGraph } from "./graph.ts";
import { placeRooms } from "./place.ts";
import { MAX_QUICK_ROOMS, ROOM_KINDS } from "./types.ts";
import type { Direction, RoomKind, SizeClass } from "./types.ts";
import { answerId, graphFromAnswers, guessKind } from "./wizard.ts";
import type { WizardAnswer } from "./wizard.ts";

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function answer(name: string, nextTo: string | null, direction: Direction = "left"): WizardAnswer {
  return { name, kind: guessKind(name), size: "medium", nextTo, direction };
}

test("one answer makes a one-room graph with that room as the entrance", () => {
  const g = graphFromAnswers([answer("Hall", null)]);
  assert.deepEqual(g, {
    language: "en",
    entranceRoomId: "r1",
    rooms: [{ id: "r1", name: "Hall", kind: "hall", size: "medium", shape: "unknown" }],
    relations: [],
    unclear: [],
  });
  assert.ok(validateRoomGraph(g).ok);
});

test("later answers become door relations from the room they are next to", () => {
  const g = graphFromAnswers([
    answer("Hall", null),
    answer("Kitchen", "r1", "left"),
    answer("Bedroom", "r1", "ahead"),
    answer("Balcony", "r3", "right"),
  ]);
  assert.deepEqual(g.rooms.map((r) => r.id), ["r1", "r2", "r3", "r4"]);
  assert.deepEqual(g.relations, [
    { from: "r1", to: "r2", direction: "left", connects: "door", evidence: "" },
    { from: "r1", to: "r3", direction: "ahead", connects: "door", evidence: "" },
    { from: "r3", to: "r4", direction: "right", connects: "door", evidence: "" },
  ]);
  assert.ok(validateRoomGraph(g).ok);
});

test("a missing, later, own or unknown nextTo falls back to the room before", () => {
  const g = graphFromAnswers([
    answer("Hall", "r5"),
    answer("Kitchen", null),
    answer("Bedroom", "r3"),
    answer("Bath", "r9"),
    answer("Store", "kitchen"),
    answer("Garden", "r0"),
  ]);
  assert.deepEqual(g.relations.map((r) => [r.from, r.to]), [
    ["r1", "r2"], ["r2", "r3"], ["r3", "r4"], ["r4", "r5"], ["r5", "r6"],
  ]);
  assert.ok(validateRoomGraph(g).ok);
});

test("names are trimmed and cut to 60 characters", () => {
  const g = graphFromAnswers([answer(`  ${"م".repeat(80)} `, null), answer("   ", "r1")]);
  assert.equal(g.rooms[0].name, "م".repeat(60));
  assert.equal(g.rooms[1].name, "");
  assert.ok(validateRoomGraph(g).ok);
});

test("answers past the room limit are left out", () => {
  const answers = Array.from({ length: MAX_QUICK_ROOMS + 5 }, (_, i) => answer(`Room ${i}`, i ? "r1" : null));
  const g = graphFromAnswers(answers);
  assert.equal(g.rooms.length, MAX_QUICK_ROOMS);
  assert.ok(validateRoomGraph(g).ok);
});

test("answerId matches the ids in the graph", () => {
  assert.equal(answerId(0), "r1");
  assert.equal(graphFromAnswers([answer("a", null), answer("b", null)]).rooms[1].id, answerId(1));
});

test("random answers always give a valid graph that the placer turns into a valid plan", () => {
  const sizes: SizeClass[] = ["tiny", "small", "medium", "large", "unknown"];
  const directions: Direction[] = ["left", "right", "ahead", "behind", "unknown"];
  for (let seed = 1; seed <= 200; seed++) {
    const random = mulberry32(seed);
    const int = (n: number) => Math.floor(random() * n);
    const count = 1 + int(MAX_QUICK_ROOMS);
    const answers: WizardAnswer[] = [];
    for (let i = 0; i < count; i++) {
      answers.push({
        name: random() < 0.1 ? "" : `Room ${i + 1}`,
        kind: ROOM_KINDS[int(ROOM_KINDS.length)],
        size: sizes[int(sizes.length)],
        // Mostly an earlier room; sometimes nothing or nonsense.
        nextTo: i === 0 ? null : random() < 0.85 ? `r${1 + int(i)}` : random() < 0.5 ? null : `r${i + 1 + int(5)}`,
        direction: directions[int(directions.length)],
      });
    }
    const g = graphFromAnswers(answers);
    const checked = validateRoomGraph(g);
    assert.ok(checked.ok, `seed ${seed}: ${checked.ok ? "" : checked.errors.join(" ")}`);
    assert.equal(g.rooms.length, count);
    assert.equal(g.relations.length, count - 1);
    const { plan } = placeRooms(g);
    assert.equal(plan.rooms.length, count);
    assert.ok(validatePlan(plan).ok, `seed ${seed}: plan`);
  }
});

test("guessKind reads English room words", () => {
  const cases: [string, RoomKind][] = [
    ["Kitchen", "kitchen"], ["the old KITCHEN", "kitchen"],
    ["Bathroom", "bathroom"], ["toilet", "bathroom"], ["WC", "bathroom"],
    ["Bedroom", "bedroom"], ["Teta's room", "bedroom"], ["guest room", "bedroom"],
    ["Living room", "living"], ["salon", "living"], ["dining room", "living"],
    ["Hall", "hall"], ["hallway", "hall"], ["corridor", "hall"], ["Entrance", "hall"],
    ["Balcony", "balcony"], ["Garden", "garden"], ["back yard", "garden"],
    ["Stairs", "stairs"], ["staircase", "stairs"],
    ["Storage", "storage"], ["pantry", "storage"], ["store room", "storage"],
    ["Roof", "other"], ["", "other"], ["???", "other"],
  ];
  for (const [name, kind] of cases) assert.equal(guessKind(name), kind, name);
});

test("guessKind reads Arabic room words, with or without hamza and vowel marks", () => {
  const cases: [string, RoomKind][] = [
    ["مطبخ", "kitchen"], ["المطبخ القديم", "kitchen"], ["مَطْبَخ", "kitchen"],
    ["حمام", "bathroom"], ["الحمّام", "bathroom"], ["دورة مياه", "bathroom"],
    ["أوضة", "bedroom"], ["اوضة تيتا", "bedroom"], ["غرفة نوم", "bedroom"], ["أوضة النوم", "bedroom"],
    ["صالون", "living"], ["الصالة", "living"], ["غرفة المعيشة", "living"], ["أوضة السفرة", "living"],
    ["طرقة", "hall"], ["المدخل", "hall"],
    ["بلكونة", "balcony"], ["شرفة", "balcony"],
    ["جنينة", "garden"], ["الحديقة", "garden"],
    ["سلم", "stairs"], ["السلّم", "stairs"],
    ["مخزن", "storage"], ["الكرار", "storage"],
    ["السطح", "other"],
  ];
  for (const [name, kind] of cases) assert.equal(guessKind(name), kind, name);
});
