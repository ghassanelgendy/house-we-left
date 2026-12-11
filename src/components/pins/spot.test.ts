import { test } from "node:test";
import assert from "node:assert/strict";
import { pinSpot } from "./spot.ts";

test("pinSpot keeps pins inside the room and in its lower part, clear of the name", () => {
  for (let n = 0; n < 40; n++) {
    const { u, v } = pinSpot(n);
    assert.ok(u >= 0.05 && u <= 0.95, `u ${u}`);
    assert.ok(v >= 0.65 && v <= 0.95, `v ${v}`);
  }
});

test("pinSpot is deterministic and the first few pins do not share a spot", () => {
  assert.deepEqual(pinSpot(3), pinSpot(3));
  const seen = new Set<string>();
  for (let n = 0; n < 14; n++) {
    const { u, v } = pinSpot(n);
    const key = `${u.toFixed(3)},${v.toFixed(3)}`;
    assert.ok(!seen.has(key), `pin ${n} repeats ${key}`);
    seen.add(key);
  }
});
