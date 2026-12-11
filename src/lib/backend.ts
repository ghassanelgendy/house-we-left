import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { BackendClient } from "@aws-amplifygen3/backend-client-js";
import type { Database } from "../db.types.ts";

/**
 * The browser's backend client, for sign-in (and reads that row level
 * security filters). The session is kept in a cookie on the app's own host
 * (`sessionStore: 'cookie'`), so the app's route handlers see who is signed
 * in. Returns null when the app was built without a backend (no
 * AMPLIFY_BACKEND_* variables) or on the server; it never throws.
 */
export type Backend = BackendClient<Database>;

let client: Backend | null = null;

export function backendConfigured(): boolean {
  return Boolean(process.env.AMPLIFY_BACKEND_URL && process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY);
}

export function backend(): Backend | null {
  if (client) return client;
  if (typeof window === "undefined") return null;
  const url = process.env.AMPLIFY_BACKEND_URL;
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    client = createClient<Database>(url, key, { auth: { sessionStore: "cookie" } });
  } catch {
    return null;
  }
  return client;
}
