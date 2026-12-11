import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validatePlan, validateRoomGraph } from "./graph.ts";
import { planFromGraph, takenKeys, unplacedHints } from "./fromGraph.ts";
import { placeRooms } from "./place.ts";
import type { House, RoomGraph } from "./types.ts";

/** The hand-written two-bedroom answer (see src/lib/describe/golden.test.ts), as the describe route hands it on. */
function goldenGraph(): RoomGraph {
  const golden = JSON.parse(
    readFileSync(new URL("../describe/golden/two-bedroom-en.json", import.meta.url), "utf8"),
  ) as { output: { message: { content: { toolUse?: { input: unknown } }[] } } };
  const input = golden.output.message.content.find((c) => c.toolUse)?.toolUse?.input;
  const checked = validateRoomGraph(input);
  assert.ok(checked.ok);
  return checked.graph;
}

test("planFromGraph without taken keys is the placer's own plan", () => {
  const graph = goldenGraph();
  const { plan, hints } = planFromGraph(graph);
  assert.deepEqual(plan, placeRooms(graph).plan);
  assert.ok(validatePlan(plan).ok);
  assert.equal(plan.rooms.length, graph.rooms.length);
  assert.deepEqual(hints, unplacedHints(graph, placeRooms(graph).unplaced));
});

test("planFromGraph never reuses a key another version of the house has", () => {
  const graph = goldenGraph();
  const first = planFromGraph(graph).plan;
  const house = {
    versions: [{ id: "v1", memberId: "m1", source: "manual", plan: first, updatedAt: "2026-01-01T00:00:00.000Z" }],
  } as unknown as House;
  const taken = takenKeys(house);
  assert.equal(taken.size, first.rooms.length);
  const { plan } = planFromGraph(graph, taken);
  assert.ok(validatePlan(plan).ok);
  assert.equal(plan.rooms.length, graph.rooms.length);
  for (const room of plan.rooms) assert.ok(!taken.has(room.key), `${room.key} was already taken`);
  assert.equal(new Set(plan.rooms.map((r) => r.key)).size, plan.rooms.length);
  // The caller's set is left as it was.
  assert.equal(taken.size, first.rooms.length);
});

test("unplacedHints names the rooms of each relation left out", () => {
  const graph: RoomGraph = {
    language: "en",
    unclear: [],
    entranceRoomId: "a",
    rooms: [
      { id: "a", name: "Hall", kind: "hall", size: "medium", shape: "square" },
      { id: "b", name: "Kitchen", kind: "kitchen", size: "small", shape: "square" },
    ],
    relations: [{ from: "a", to: "b", direction: "left", connects: "door", evidence: "" }],
  };
  assert.deepEqual(unplacedHints(graph, graph.relations), [{ room: "Kitchen", from: "Hall", direction: "left" }]);
  assert.deepEqual(unplacedHints(graph, [{ from: "x", to: "b", direction: "ahead", connects: "door", evidence: "" }]), [
    { room: "Kitchen", from: "", direction: "ahead" },
  ]);
});
