import { test } from "node:test";
import assert from "node:assert/strict";
import type { DescribeRequest } from "./prompt.ts";
import { describeWith, errorCodeOf } from "./run.ts";

const good = {
  output: { message: { role: "assistant", content: [{ toolUse: { toolUseId: "t", name: "record_rooms", input: {
    language: "en", entranceRoomId: "r1",
    rooms: [
      { id: "r1", name: "hall", kind: "hall", size: "small", shape: "long" },
      { id: "r2", name: "kitchen", kind: "kitchen", size: "small", shape: "square" },
    ],
    relations: [{ from: "r1", to: "r2", direction: "left", connects: "door", evidence: "" }],
    unclear: [],
  } } }] } },
  stopReason: "tool_use",
};
const textOnly = { output: { message: { role: "assistant", content: [{ text: "Sure!" }] } }, stopReason: "end_turn" };

function named(name: string): Error {
  const e = new Error("x");
  e.name = name;
  return e;
}

test("errorCodeOf maps Bedrock quota errors to rate_limited, the rest to unavailable", () => {
  assert.equal(errorCodeOf(named("ThrottlingException")), "rate_limited");
  assert.equal(errorCodeOf(named("ServiceQuotaExceededException")), "rate_limited");
  assert.equal(errorCodeOf(named("AccessDeniedException")), "unavailable");
  assert.equal(errorCodeOf(named("TimeoutError")), "unavailable");
  assert.equal(errorCodeOf("boom"), "unavailable");
});

test("a good first answer is returned after one call", async () => {
  let calls = 0;
  const out = await describeWith(async () => (calls++, good), "hall, kitchen left", "en");
  assert.ok("graph" in out);
  assert.equal(calls, 1);
});

test("a bad first answer is retried once with the problem listed", async () => {
  const seen: DescribeRequest[] = [];
  const answers = [textOnly, good];
  const out = await describeWith(async (req) => (seen.push(req), answers.shift()), "hall", "en");
  assert.ok("graph" in out);
  assert.equal(seen.length, 2);
  assert.match(seen[1].messages[0].content[0].text, /did not call record_rooms/);
});

test("two bad answers give invalid", async () => {
  let calls = 0;
  const out = await describeWith(async () => (calls++, textOnly), "hall", "en");
  assert.deepEqual(out, { error: "invalid" });
  assert.equal(calls, 2);
});

test("no retry when too little time is left", async () => {
  let calls = 0;
  let clock = 0;
  const out = await describeWith(async () => { calls++; clock += 18_000; return textOnly; }, "hall", "en", undefined, 20_000, () => clock);
  assert.deepEqual(out, { error: "invalid" });
  assert.equal(calls, 1);
});

test("a throttled call gives rate_limited, a refused one unavailable", async () => {
  assert.deepEqual(await describeWith(async () => { throw named("ThrottlingException"); }, "hall", "en"), { error: "rate_limited" });
  assert.deepEqual(await describeWith(async () => { throw named("AccessDeniedException"); }, "hall", "en"), { error: "unavailable" });
});

test("the caller's abort reaches the model call", async () => {
  const controller = new AbortController();
  controller.abort();
  const out = await describeWith(async (_req, signal) => {
    signal.throwIfAborted();
    return good;
  }, "hall", "en", controller.signal);
  assert.deepEqual(out, { error: "unavailable" });
});
