import { test } from "node:test";
import assert from "node:assert/strict";
import { ROOM_KINDS } from "./types.ts";
import { newRoomKey, seededRandom } from "./keys.ts";

test("a key is the kind, a dash and four characters", () => {
  for (const kind of ROOM_KINDS) {
    assert.match(newRoomKey(kind, []), new RegExp(`^${kind}-[a-z0-9]{4}$`));
  }
});

test("the injected random decides the characters", () => {
  assert.equal(newRoomKey("kitchen", [], () => 0), "kitchen-aaaa");
  assert.equal(newRoomKey("hall", [], () => 0.999999999), "hall-9999");
});

test("a taken key is never returned, even when random repeats", () => {
  assert.equal(newRoomKey("kitchen", ["kitchen-aaaa", "kitchen-aaab"], () => 0), "kitchen-aaac");
  assert.equal(newRoomKey("hall", new Set(["hall-9999"]), () => 0.999999999), "hall-aaaa");
  assert.equal(newRoomKey("hall", ["kitchen-aaaa"], () => 0), "hall-aaaa");
});

test("many keys from one generator are all different", () => {
  const random = seededRandom("many");
  const taken = new Set<string>();
  for (let i = 0; i < 2000; i++) taken.add(newRoomKey("bedroom", taken, random));
  assert.equal(taken.size, 2000);
});

test("seededRandom repeats for the same seed and stays in [0, 1)", () => {
  const a = seededRandom("house");
  const b = seededRandom("house");
  const c = seededRandom("other house");
  const fromA = Array.from({ length: 50 }, a);
  assert.deepEqual(fromA, Array.from({ length: 50 }, b));
  assert.notDeepEqual(fromA, Array.from({ length: 50 }, c));
  assert.ok(fromA.every((n) => n >= 0 && n < 1));
});

test("a random that is not a finite number counts as 0", () => {
  for (const broken of [NaN, Infinity, -Infinity]) {
    assert.equal(newRoomKey("kitchen", [], () => broken), "kitchen-aaaa");
    assert.equal(newRoomKey("kitchen", ["kitchen-aaaa"], () => broken), "kitchen-aaab");
  }
});
