/**
 * Pure retry wrapper for Bedrock Converse when forced `toolChoice` fails
 * with a ToolUse sequence error (e.g. Nova Lite emitting `<thinking>` before
 * `toolUse` on Arabic input). No server-only import, so it is tested on Node's
 * test runner.
 */
import type { DescribeRequest } from "../describe/prompt.ts";
import type { Converse } from "../describe/run.ts";

/** True when Bedrock rejected the forced-tool call for an invalid ToolUse sequence. */
export function isToolUseSequenceError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const name = "name" in error ? String(error.name) : "";
  if (name === "ModelErrorException") return true;
  const message = "message" in error ? String(error.message).toLowerCase() : "";
  return message.includes("invalid sequence") && message.includes("tooluse");
}

/**
 * Retries a Converse call once with `toolChoice: { auto: {} }` when forced
 * `toolChoice` throws a `ModelErrorException` / invalid ToolUse sequence error.
 */
export function withAutoToolFallback(converse: Converse): Converse {
  return async (request, signal) => {
    try {
      return await converse(request, signal);
    } catch (error) {
      if (signal.aborted || !("tool" in request.toolConfig.toolChoice) || !isToolUseSequenceError(error)) {
        throw error;
      }
      const fallbackRequest: DescribeRequest = {
        ...request,
        toolConfig: {
          ...request.toolConfig,
          toolChoice: { auto: {} },
        },
      };
      return await converse(fallbackRequest, signal);
    }
  };
}
