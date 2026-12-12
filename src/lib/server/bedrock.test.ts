import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDescribeRequest } from "../describe/prompt.ts";
import type { DescribeRequest } from "../describe/prompt.ts";
import { describeWith } from "../describe/run.ts";
import { isToolUseSequenceError, withAutoToolFallback } from "./bedrockFallback.ts";

const arResponseWithThinking = {
  output: {
    message: {
      role: "assistant",
      content: [
        { text: "<thinking>Arabic description</thinking>\n" },
        {
          toolUse: {
            toolUseId: "t1",
            name: "record_rooms",
            input: {
              language: "ar",
              entranceRoomId: "r1",
              rooms: [
                { id: "r1", name: "صالة", kind: "hall", size: "unknown", shape: "long" },
                { id: "r2", name: "مطبخ", kind: "kitchen", size: "unknown", shape: "square" },
              ],
              relations: [{ from: "r1", to: "r2", direction: "left", connects: "door", evidence: "على شمالك المطبخ" }],
              unclear: [],
            },
          },
        },
      ],
    },
  },
  stopReason: "tool_use",
};

function makeError(name: string, message: string): Error {
  const err = new Error(message);
  err.name = name;
  return err;
}

test("isToolUseSequenceError detects ModelErrorException and invalid ToolUse sequence messages", () => {
  assert.equal(isToolUseSequenceError(makeError("ModelErrorException", "Model produced invalid sequence as part of ToolUse")), true);
  assert.equal(isToolUseSequenceError(makeError("ValidationException", "Model produced invalid sequence as part of ToolUse")), true);
  assert.equal(isToolUseSequenceError(makeError("ThrottlingException", "Rate exceeded")), false);
  assert.equal(isToolUseSequenceError(makeError("AccessDeniedException", "Not authorized")), false);
  assert.equal(isToolUseSequenceError(null), false);
});

test("withAutoToolFallback returns immediately when forced toolChoice succeeds", async () => {
  const seen: DescribeRequest[] = [];
  const wrapped = withAutoToolFallback(async (req) => {
    seen.push(req);
    return arResponseWithThinking;
  });

  const out = await describeWith(wrapped, "hall, kitchen left", "en");
  assert.ok("graph" in out);
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].toolConfig.toolChoice, { tool: { name: "record_rooms" } });
});

test("withAutoToolFallback retries with auto toolChoice on ModelErrorException and parses thinking + toolUse", async () => {
  const seen: DescribeRequest[] = [];
  const wrapped = withAutoToolFallback(async (req) => {
    seen.push(req);
    if (seen.length === 1) {
      throw makeError("ModelErrorException", "Model produced invalid sequence as part of ToolUse");
    }
    return arResponseWithThinking;
  });

  const out = await describeWith(wrapped, "أول ما تدخل الصالة وعلى شمالك المطبخ", "ar");
  assert.ok("graph" in out);
  assert.equal(out.graph.language, "ar");
  assert.equal(out.graph.rooms.length, 2);
  assert.equal(seen.length, 2);
  assert.deepEqual(seen[0].toolConfig.toolChoice, { tool: { name: "record_rooms" } });
  assert.deepEqual(seen[1].toolConfig.toolChoice, { auto: {} });
});

test("withAutoToolFallback does not retry non-ToolUse errors", async () => {
  let calls = 0;
  const wrapped = withAutoToolFallback(async () => {
    calls += 1;
    throw makeError("ThrottlingException", "Too many requests");
  });

  const out = await describeWith(wrapped, "صالة", "ar");
  assert.deepEqual(out, { error: "rate_limited" });
  assert.equal(calls, 1);
});

test("withAutoToolFallback does not retry when aborted or already using auto toolChoice", async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  const wrapped = withAutoToolFallback(async () => {
    calls += 1;
    throw makeError("ModelErrorException", "Model produced invalid sequence as part of ToolUse");
  });

  const req = buildDescribeRequest("صالة", "ar");
  await assert.rejects(() => wrapped(req, controller.signal), { name: "ModelErrorException" });
  assert.equal(calls, 1);

  const freshController = new AbortController();
  const autoReq: DescribeRequest = {
    ...req,
    toolConfig: { ...req.toolConfig, toolChoice: { auto: {} } },
  };
  await assert.rejects(() => wrapped(autoReq, freshController.signal), { name: "ModelErrorException" });
  assert.equal(calls, 2);
});
