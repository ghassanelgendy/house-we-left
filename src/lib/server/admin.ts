import "server-only";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { BackendClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import type { Database } from "../../db.types.ts";
import { BACKEND_TIMEOUT_MS, runtimeEnv, timedFetch } from "./env.ts";

/**
 * The service_role client: a SigV4-signed client that bypasses row level
 * security. Server code only. Every route checks the caller with authorise()
 * before it uses this. Returns null when the server runs without a backend.
 * Every call gives up after BACKEND_TIMEOUT_MS, so a route answers 503 instead
 * of hanging until the platform's own limit.
 */
export type Admin = BackendClient<Database>;

let client: Admin | null = null;
let clientUrl: string | undefined;

export function adminBackend(): Admin | null {
  const url = runtimeEnv("AMPLIFY_BACKEND_URL");
  if (!url) return null;
  if (client && clientUrl === url) return client;
  client = createClient<Database>(url, {
    awsCredentialsProvider: fromNodeProviderChain(),
    global: { fetch: timedFetch(BACKEND_TIMEOUT_MS) },
  });
  clientUrl = url;
  return client;
}

/** The backend's URL and publishable key, when both are set. */
export function backendEnv(): { url: string; publishableKey: string } | null {
  const url = runtimeEnv("AMPLIFY_BACKEND_URL");
  const publishableKey = runtimeEnv("AMPLIFY_BACKEND_PUBLISHABLE_KEY");
  return url && publishableKey ? { url, publishableKey } : null;
}
