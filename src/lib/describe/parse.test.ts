import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_QUICK_ROOMS } from "../plan/types.ts";
import { parseModelOutput } from "./parse.ts";

function respond(input: unknown, extra: Record<string, unknown> = {}): unknown {
  return {
    output: { message: { role: "assistant", content: [{ toolUse: { toolUseId: "t1", name: "record_rooms", input } }] } },
    stopReason: "tool_use",
    ...extra,
  };
}

function graph(): Record<string, unknown> {
  return {
    language: "en",
    entranceRoomId: "r1",
    rooms: [
      { id: "r1", name: "hall", kind: "hall", size: "small", shape: "long" },
      { id: "r2", name: "kitchen", kind: "kitchen", size: "medium", shape: "square" },
    ],
    relations: [{ from: "r1", to: "r2", direction: "left", connects: "door", evidence: "kitchen on the left" }],
    unclear: [],
  };
}

function errorOf(raw: unknown): string {
  const out = parseModelOutput(raw);
  assert.ok("error" in out, `expected an error, got ${JSON.stringify(out)}`);
  return out.error;
}

test("a clean tool call parses with no notes", () => {
  const out = parseModelOutput(respond(graph()));
  assert.ok("graph" in out);
  assert.deepEqual(out.graph, graph());
  assert.deepEqual(out.notes, []);
});

test("no tool block is an error", () => {
  assert.match(errorOf({ output: { message: { role: "assistant", content: [] } } }), /did not call record_rooms/);
});

test("text only is an error", () => {
  assert.match(
    errorOf({ output: { message: { role: "assistant", content: [{ text: "The hall is first." }] } }, stopReason: "end_turn" }),
    /did not call/,
  );
});

test("a call to another tool is ignored", () => {
  const raw = { output: { message: { content: [{ toolUse: { name: "something_else", input: graph() } }] } } };
  assert.match(errorOf(raw), /did not call/);
});

test("a cut-off answer is an error", () => {
  assert.match(errorOf(respond(graph(), { stopReason: "max_tokens" })), /cut off/);
});

test("non-objects and odd shapes never throw", () => {
  for (const raw of [null, undefined, 3, "text", [], { output: null }, { output: { message: { content: "x" } } }]) {
    assert.ok("error" in parseModelOutput(raw));
  }
  const hostile = { get output(): never { throw new Error("boom"); } };
  assert.ok("error" in parseModelOutput(hostile));
});

test("wrong types are refused, not coerced", () => {
  const g = graph();
  (g.rooms as Record<string, unknown>[])[1].id = 2;
  assert.match(errorOf(respond(g)), /Room 2 needs an id/);
  const h = graph();
  h.rooms = "hall, kitchen";
  assert.match(errorOf(respond(h)), /rooms must be a list/);
  const k = graph();
  (k.rooms as Record<string, unknown>[])[0].size = 3;
  assert.match(errorOf(respond(k)), /unknown size/);
  assert.match(errorOf(respond("not an object")), /not an object/);
});

test("duplicate names are allowed (two bedrooms)", () => {
  const g = graph();
  (g.rooms as unknown[]).push({ id: "r3", name: "kitchen", kind: "kitchen", size: "small", shape: "square" });
  (g.relations as unknown[]).push({ from: "r1", to: "r3", direction: "right", connects: "door", evidence: "" });
  const out = parseModelOutput(respond(g));
  assert.ok("graph" in out);
  assert.equal(out.graph.rooms.length, 3);
});

test("a repeated id with different fields is refused", () => {
  const g = graph();
  (g.rooms as unknown[]).push({ id: "r2", name: "pantry", kind: "storage", size: "tiny", shape: "square" });
  assert.match(errorOf(respond(g)), /repeats the id "r2"/);
});

test("an exact repeat of a room is kept once, with a note", () => {
  const g = graph();
  (g.rooms as unknown[]).push({ ...(g.rooms as object[])[1] });
  const out = parseModelOutput(respond(g));
  assert.ok("graph" in out);
  assert.equal(out.graph.rooms.length, 2);
  assert.match(out.notes.join(" "), /kept once/);
});

test("a relation to a missing room is refused", () => {
  const g = graph();
  (g.relations as unknown[]).push({ from: "r2", to: "r9", direction: "left", connects: "door", evidence: "" });
  assert.match(errorOf(respond(g)), /"r9" that does not exist/);
});

test("a missing entrance room is refused", () => {
  const g = graph();
  g.entranceRoomId = "r7";
  assert.match(errorOf(respond(g)), /entrance room "r7" does not exist/);
});

test("unknown enum values fall back only where the schema allows, with notes", () => {
  const g = graph();
  const rooms = g.rooms as Record<string, unknown>[];
  rooms[0].kind = "corridor";
  rooms[1].size = "huge";
  rooms[1].shape = "L-shaped";
  const rel = (g.relations as Record<string, unknown>[])[0];
  rel.direction = "north";
  rel.connects = "arch";
  g.language = "arz";
  const out = parseModelOutput(respond(g));
  assert.ok("graph" in out);
  assert.equal(out.graph.rooms[0].kind, "other");
  assert.equal(out.graph.rooms[1].size, "unknown");
  assert.equal(out.graph.rooms[1].shape, "unknown");
  assert.equal(out.graph.relations[0].direction, "unknown");
  assert.equal(out.graph.relations[0].connects, "unknown");
  assert.equal(out.graph.language, "mixed");
  assert.equal(out.notes.length, 6);
});

test("extra fields are dropped, with notes", () => {
  const g = graph();
  g.x = 1;
  (g.rooms as Record<string, unknown>[])[0].width = 4;
  (g.relations as Record<string, unknown>[])[0].distance = "2m";
  const out = parseModelOutput(respond(g));
  assert.ok("graph" in out);
  assert.equal("x" in out.graph, false);
  assert.equal("width" in out.graph.rooms[0], false);
  assert.equal("distance" in out.graph.relations[0], false);
  assert.equal(out.notes.length, 3);
});

test("rooms past MAX_QUICK_ROOMS are dropped with their relations, with a note", () => {
  const rooms = Array.from({ length: MAX_QUICK_ROOMS + 3 }, (_, i) => ({
    id: `r${i + 1}`, name: `room ${i + 1}`, kind: "other", size: "small", shape: "square",
  }));
  const relations = rooms.slice(1).map((r, i) => ({
    from: rooms[i].id, to: r.id, direction: "ahead", connects: "door", evidence: "",
  }));
  const out = parseModelOutput(respond({ ...graph(), rooms, relations }));
  assert.ok("graph" in out, JSON.stringify(out));
  assert.equal(out.graph.rooms.length, MAX_QUICK_ROOMS);
  assert.equal(out.graph.relations.length, MAX_QUICK_ROOMS - 1);
  assert.match(out.notes.join(" "), /Dropped 3 room\(s\) past the limit/);
});

test("long evidence is shortened and junk unclear items dropped, with notes", () => {
  const g = graph();
  (g.relations as Record<string, unknown>[])[0].evidence = "x".repeat(500);
  g.unclear = ["which side?", 4, "", ...Array.from({ length: 12 }, (_, i) => `q${i}`)];
  const out = parseModelOutput(respond(g));
  assert.ok("graph" in out);
  assert.equal(out.graph.relations[0].evidence.length, 200);
  assert.equal(out.graph.unclear.length, 10);
  assert.equal(out.notes.length, 3);
});

test("a missing unclear list becomes empty, with a note", () => {
  const g = graph();
  delete g.unclear;
  const out = parseModelOutput(respond(g));
  assert.ok("graph" in out);
  assert.deepEqual(out.graph.unclear, []);
  assert.equal(out.notes.length, 1);
});

test("a room cut off from the rest is refused", () => {
  const g = graph();
  (g.rooms as unknown[]).push({ id: "r3", name: "attic", kind: "other", size: "small", shape: "square" });
  assert.match(errorOf(respond(g)), /"r3" is not connected/);
});
