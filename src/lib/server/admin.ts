import "server-only";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { BackendClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import type { Database } from "../../db.types.ts";

/**
 * The service_role client: a SigV4-signed client that bypasses row level
 * security. Server code only. Every route checks the caller with authorise()
 * before it uses this. Returns null when the app was built without a backend.
 */
export type Admin = BackendClient<Database>;

let client: Admin | null = null;

export function adminBackend(): Admin | null {
  if (client) return client;
  const url = process.env.AMPLIFY_BACKEND_URL;
  if (!url) return null;
  client = createClient<Database>(url, { awsCredentialsProvider: fromNodeProviderChain() });
  return client;
}

/** The backend's URL and publishable key, when both are set. */
export function backendEnv(): { url: string; publishableKey: string } | null {
  const url = process.env.AMPLIFY_BACKEND_URL;
  const publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  return url && publishableKey ? { url, publishableKey } : null;
}
