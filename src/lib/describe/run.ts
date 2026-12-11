/**
 * One description to one RoomGraph: ask, check, ask once more with the list
 * of problems if the first answer cannot be used, all inside one deadline.
 * The model call is injected, so this runs in tests with saved responses and
 * no network. src/lib/server/bedrock.ts passes the real Bedrock call.
 */
import type { Locale, RoomGraph } from "../plan/types.ts";
import { parseModelOutput } from "./parse.ts";
import { buildDescribeRequest } from "./prompt.ts";
import type { DescribeRequest } from "./prompt.ts";

/** Whole time for both tries. */
export const DESCRIBE_DEADLINE_MS = 20_000;
/** A second try is only started when at least this much time is left. */
const MIN_RETRY_MS = 4_000;

export type DescribeErrorCode = "unavailable" | "rate_limited" | "invalid";
export type DescribeResult = { graph: RoomGraph; notes: string[] } | { error: DescribeErrorCode };

/** Sends one Converse request and resolves with the raw response. */
export type Converse = (request: DescribeRequest, signal: AbortSignal) => Promise<unknown>;

const THROTTLED = new Set(["ThrottlingException", "ServiceQuotaExceededException", "TooManyRequestsException"]);

/**
 * The code for an error thrown by the model call, by its name only. Model
 * quota errors are "rate_limited"; everything else (access refused, model
 * not enabled, timeout, network) is "unavailable".
 */
export function errorCodeOf(error: unknown): DescribeErrorCode {
  const name = typeof error === "object" && error !== null && "name" in error ? String(error.name) : "";
  return THROTTLED.has(name) ? "rate_limited" : "unavailable";
}

export async function describeWith(
  converse: Converse,
  text: string,
  locale: Locale,
  signal?: AbortSignal,
  deadlineMs: number = DESCRIBE_DEADLINE_MS,
  now: () => number = Date.now,
): Promise<DescribeResult> {
  const started = now();
  const timeout = AbortSignal.timeout(deadlineMs);
  const both = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let problems: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0 && deadlineMs - (now() - started) < MIN_RETRY_MS) break;
    let raw: unknown;
    try {
      raw = await converse(buildDescribeRequest(text, locale, problems), both);
    } catch (e) {
      return { error: errorCodeOf(e) };
    }
    const parsed = parseModelOutput(raw);
    if ("graph" in parsed) return parsed;
    problems = [parsed.error.slice(0, 1000)];
  }
  return { error: "invalid" };
}
