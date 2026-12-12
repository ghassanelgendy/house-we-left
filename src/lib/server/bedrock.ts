import "server-only";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import type { ConverseCommandInput } from "@aws-sdk/client-bedrock-runtime";
import { describeWith } from "../describe/run.ts";
import type { Converse, DescribeResult } from "../describe/run.ts";
import type { Locale } from "../plan/types.ts";
import { withAutoToolFallback } from "./bedrockFallback.ts";
import { runtimeEnv } from "./env.ts";

/**
 * Amazon Bedrock for "Describe your house": Amazon Nova Lite, in-Region,
 * through the Converse API with one forced tool (src/lib/describe/prompt.ts).
 *
 * Region: BEDROCK_REGION, default eu-north-1. Model: BEDROCK_MODEL_ID (set by
 * `aws amplifygen3 integration connect bedrock --arn ...`), else
 * AI_MODEL_ID, default amazon.nova-lite-v1:0.
 */
export const DEFAULT_BEDROCK_REGION = "eu-north-1";
export const DEFAULT_MODEL_ID = "amazon.nova-lite-v1:0";

export function bedrockSettings(): { region: string; modelId: string } {
  return {
    region: runtimeEnv("BEDROCK_REGION") ?? DEFAULT_BEDROCK_REGION,
    modelId: runtimeEnv("BEDROCK_MODEL_ID") ?? runtimeEnv("AI_MODEL_ID") ?? DEFAULT_MODEL_ID,
  };
}

let client: BedrockRuntimeClient | undefined;

/**
 * The Converse call. Credentials come from the Amplify compute role that the
 * Bedrock integration grants (locally, the default AWS credential chain);
 * nothing is configured here. The route only reaches this when
 * DESCRIBE_ENABLED is "1".
 */
function bedrockConverse(): Converse {
  const { region, modelId } = bedrockSettings();
  client ??= new BedrockRuntimeClient({ region });
  const c = client;
  return withAutoToolFallback((request, signal) =>
    // The tool schema is plain JSON; the SDK types it as a DocumentType.
    c.send(new ConverseCommand({ modelId, ...request } as unknown as ConverseCommandInput), { abortSignal: signal }),
  );
}

/**
 * The description as a RoomGraph, checked by validateRoomGraph, or a coded
 * error: "unavailable" (no model, access refused, timeout), "rate_limited"
 * (Bedrock's own quota) or "invalid" (two answers that could not be used).
 * Only the typed text is sent. Errors are logged by code, never with the text.
 */
export async function describeToGraph(text: string, locale: Locale, signal?: AbortSignal): Promise<DescribeResult> {
  const converse = bedrockConverse();
  const result = await describeWith(converse, text, locale, signal);
  if ("error" in result) console.error(`[api] describe failed: ${result.error}`);
  return result;
}
