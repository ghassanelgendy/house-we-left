import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_PHOTO_SIDE, fitWithin, qualitySteps } from "./downscale.ts";

test("fitWithin leaves small pictures alone", () => {
  assert.deepEqual(fitWithin(800, 600), { w: 800, h: 600 });
  assert.deepEqual(fitWithin(1600, 1600), { w: 1600, h: 1600 });
});

test("fitWithin brings the longest side down to the limit and keeps the shape", () => {
  assert.equal(MAX_PHOTO_SIDE, 1600);
  assert.deepEqual(fitWithin(4032, 3024), { w: 1600, h: 1200 });
  assert.deepEqual(fitWithin(3024, 4032), { w: 1200, h: 1600 });
  assert.deepEqual(fitWithin(1000, 500, 400), { w: 400, h: 200 });
});

test("fitWithin never rounds a side down to nothing, and refuses empty sizes", () => {
  assert.deepEqual(fitWithin(10000, 2, 1600), { w: 1600, h: 1 });
  assert.deepEqual(fitWithin(0, 100), { w: 0, h: 0 });
  assert.deepEqual(fitWithin(Number.NaN, 100), { w: 0, h: 0 });
});

test("qualitySteps starts at the asked quality and only goes down", () => {
  assert.deepEqual(qualitySteps(0.85), [0.85, 0.75, 0.65, 0.55, 0.45, 0.35]);
  assert.deepEqual(qualitySteps(0.6), [0.6, 0.55, 0.45, 0.35]);
  const steps = qualitySteps(0.9);
  for (let i = 1; i < steps.length; i++) assert.ok((steps[i] as number) < (steps[i - 1] as number));
});
