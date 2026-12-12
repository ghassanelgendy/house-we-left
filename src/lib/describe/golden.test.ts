/**
 * Golden tests: saved responses in the exact Bedrock Converse output shape,
 * run through the real parser and placer.
 *
 * HONESTY NOTE: every file in ./golden was written by hand in the model's
 * output shape. No model call produced any of them (Bedrock Converse is not
 * yet allowed on the project's account). Each file says so in its
 * `_provenance` field. When Bedrock answers, replace them with real Nova Lite
 * responses for the same `_input` and update `_provenance`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoDescription, demoModelOutput } from "../../demo/description.ts";
import { rectsOverlap } from "../geometry/rect.ts";
import { validatePlan } from "../plan/graph.ts";
import { placeRooms } from "../plan/place.ts";
import { parseModelOutput } from "./parse.ts";
import { describeWith } from "./run.ts";

interface Golden {
  _provenance: string;
  _input: { locale: "en" | "ar"; text: string };
  output: { message: { content: { toolUse?: { input: unknown } }[] } };
}

function load(name: string): Golden {
  return JSON.parse(readFileSync(new URL(`./golden/${name}`, import.meta.url), "utf8")) as Golden;
}

const FILES = ["teta-aida-ar.json", "two-bedroom-en.json", "messy-en.json"];

for (const file of FILES) {
  test(`golden ${file}: parse, then place with no overlaps`, () => {
    const golden = load(file);
    assert.match(golden._provenance, /^(Hand-written .* No model call produced this file\.|Recorded from amazon\.nova-lite-v1:0)/);
    const parsed = parseModelOutput(golden);
    assert.ok("graph" in parsed, JSON.stringify(parsed));
    assert.deepEqual(parsed.notes, []);
    const { graph } = parsed;

    // The entrance room is listed first, so the placer puts it first too.
    assert.equal(graph.rooms[0].id, graph.entranceRoomId);

    const { plan, unplaced } = placeRooms(graph);
    plan.rooms.forEach((a, i) => {
      for (const b of plan.rooms.slice(i + 1)) assert.equal(rectsOverlap(a, b), false, `${a.key} overlaps ${b.key}`);
    });
    assert.deepEqual(validatePlan(plan), { ok: true, plan });

    // Every room is placed; every relation is honoured or listed as unplaced.
    assert.equal(plan.rooms.length, graph.rooms.length);
    assert.deepEqual(plan.rooms.map((r) => r.name), graph.rooms.map((r) => r.name));
    for (const rel of unplaced) assert.ok(graph.relations.includes(rel));

    const entrance = plan.openings.find((o) => o.type === "entrance");
    assert.equal(entrance?.a, plan.rooms[0].key);
    assert.equal(plan.rooms[0].name, graph.rooms[0].name);
  });
}

test("golden teta-aida-ar.json is the demo's room graph for the demo's words", () => {
  const golden = load("teta-aida-ar.json");
  assert.equal(golden._input.text, demoDescription.ar);
  assert.deepEqual(golden.output.message.content[0].toolUse?.input, demoModelOutput);
});

test("golden messy-en.json: the kitchen mentioned twice is one room, the unknown side stays unknown", () => {
  const parsed = parseModelOutput(load("messy-en.json"));
  assert.ok("graph" in parsed);
  assert.equal(parsed.graph.rooms.filter((r) => r.name === "kitchen").length, 1);
  assert.equal(parsed.graph.relations.some((r) => r.direction === "unknown"), true);
  assert.equal((load("messy-en.json")._input.text.match(/kitchen/g) ?? []).length >= 2, true);
});

test("describeWith returns the golden graph through a fake model call", async () => {
  const golden = load("two-bedroom-en.json");
  const out = await describeWith(async () => golden, golden._input.text, golden._input.locale);
  assert.ok("graph" in out);
  assert.equal(out.graph.rooms.length, 6);
});
