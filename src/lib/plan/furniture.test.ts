import { test } from "node:test";
import assert from "node:assert/strict";
import { demoHouse } from "../../demo/house.ts";
import { editorReducer, initialEditorState } from "./editor.ts";
import { furniturePaths } from "./furnitureSvg.ts";
import { validatePlan } from "./graph.ts";
import { MAX_FURNITURE_LABEL } from "./types.ts";

const start = () => initialEditorState(demoHouse.versions[0]!.plan);
const room = () => demoHouse.versions[0]!.plan.rooms[0]!.key;

test("a custom item is added with the name the person typed, tidied", () => {
  const s = editorReducer(start(), { type: "addFurniture", roomKey: room(), kind: "custom", label: "  Grand   piano \n" });
  const item = s.plan.furniture!.at(-1)!;
  assert.equal(item.kind, "custom");
  assert.equal(item.label, "Grand piano");
  assert.equal(validatePlan(s.plan).ok, true);
});

test("a custom item with no name is refused, and a long name is cut to the limit", () => {
  const s0 = start();
  assert.equal(editorReducer(s0, { type: "addFurniture", roomKey: room(), kind: "custom", label: "   " }), s0);
  assert.equal(editorReducer(s0, { type: "addFurniture", roomKey: room(), kind: "custom" }), s0);
  const s = editorReducer(s0, { type: "addFurniture", roomKey: room(), kind: "custom", label: "ب".repeat(80) });
  assert.equal(s.plan.furniture!.at(-1)!.label!.length, MAX_FURNITURE_LABEL);
});

test("the name survives moving, turning and the validator; bad names are refused", () => {
  let s = editorReducer(start(), { type: "addFurniture", roomKey: room(), kind: "custom", label: "Fridge" });
  const id = s.plan.furniture!.at(-1)!.id;
  s = editorReducer(s, { type: "moveFurniture", id, u: 0.3, v: 0.3 });
  s = editorReducer(s, { type: "rotateFurniture", id });
  assert.equal(s.plan.furniture!.find((f) => f.id === id)!.label, "Fridge");
  const bad = structuredClone(s.plan);
  bad.furniture!.find((f) => f.id === id)!.label = "x".repeat(MAX_FURNITURE_LABEL + 1);
  assert.equal(validatePlan(bad).ok, false);
  bad.furniture!.find((f) => f.id === id)!.label = "a\u0000b";
  assert.equal(validatePlan(bad).ok, false);
});

test("a custom name is escaped where it is drawn, so a name can never add markup", () => {
  const svg = furniturePaths("custom", `<img src=x onerror="alert(1)">`, 90);
  assert.ok(!svg.includes("<img"));
  assert.ok(svg.includes("&lt;img"));
  assert.ok(svg.includes('rotate(-90)'));
});
