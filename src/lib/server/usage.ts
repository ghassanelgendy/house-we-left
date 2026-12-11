import "server-only";
import type { Admin } from "./admin.ts";
import { backendError } from "./houses.ts";

/**
 * Counters kept in Postgres, each changed by one atomic statement, so two
 * servers cannot both let the last one through.
 */

/**
 * Adds one to today's counter for (subject, kind) when it is below `limit`
 * ("insert, or add one if below the limit", public.bump_usage). Returns the
 * new count, or null when the limit was already reached.
 */
export async function bumpUsage(admin: Admin, subject: string, kind: string, limit: number): Promise<number | null> {
  const { data, error } = await admin.rpc("bump_usage", { p_subject: subject, p_kind: kind, p_limit: limit });
  if (error) throw backendError("bump usage", error);
  return typeof data === "number" ? data : null;
}

// A new person joining through an invite is counted by public.join_new_member
// (src/app/api/join/route.ts), together with adding them.
