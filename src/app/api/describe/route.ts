import { parseDescribeBody } from "@/lib/describe/prompt";
import { placeRooms } from "@/lib/plan/place";
import { adminBackend } from "@/lib/server/admin";
import { describeToGraph } from "@/lib/server/bedrock";
import { resolveCaller } from "@/lib/server/caller";
import { runtimeEnv } from "@/lib/server/env";
import { backendFailed, checkOrigin, fail, json, readJson, unavailable } from "@/lib/server/http";
import { bumpUsage } from "@/lib/server/usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** The model gets 20 s for both tries; the rest is for the checks around it. */
export const maxDuration = 30;

/** Descriptions one account may send in a day (each may take up to 4 model calls). */
const PER_USER_PER_DAY = 10;
/** Descriptions the whole app may send in a day (design doc: "150 a day"). */
const ALL_PER_DAY = 150;

/**
 * "Describe your house": the typed description to a RoomGraph. Off unless
 * DESCRIBE_ENABLED is "1" (it then answers 404, as if it did not exist).
 * Signed-in people only. Answers { graph, unplacedHint? }; the browser runs
 * the placer itself, and `unplacedHint` counts the relations the placer
 * could not honour, so the screen can say so.
 */
export async function POST(request: Request) {
  if (runtimeEnv("DESCRIBE_ENABLED") !== "1") return fail(404, "Not found.", { code: "not_found" });
  const refused = checkOrigin(request);
  if (refused) return refused;
  const admin = adminBackend();
  if (!admin) return unavailable();
  const read = await readJson(request);
  if (!read.ok) return read.response;
  const parsed = parseDescribeBody(read.body);
  if (!parsed.ok) return fail(400, parsed.error);
  const { text, locale } = parsed.value;

  try {
    const caller = await resolveCaller(request, admin);
    if (!caller.userId) return fail(401, "Please sign in first.");
    // The person's own cap first, so one person cannot use up everyone's.
    if ((await bumpUsage(admin, `user:${caller.userId}`, "describe", PER_USER_PER_DAY)) === null) {
      return fail(429, `You can describe a house ${PER_USER_PER_DAY} times a day. Please try again tomorrow, or draw it room by room.`);
    }
    if ((await bumpUsage(admin, "all", "describe", ALL_PER_DAY)) === null) {
      return fail(429, "Describing houses is busy today. Please try again tomorrow, or draw it room by room.");
    }
  } catch (e) {
    return backendFailed("describe usage", e);
  }

  const result = await describeToGraph(text, locale, request.signal);
  if ("error" in result) {
    if (result.error === "rate_limited") return fail(429, "The model is busy. Please try again in a minute.");
    if (result.error === "invalid") {
      return fail(422, "We could not read rooms from this description. Try naming each room and its side.", { code: "invalid" });
    }
    return fail(503, "Describing is not available right now. Please draw it room by room.", { code: "unavailable" });
  }
  const unplaced = placeRooms(result.graph).unplaced.length;
  return json(unplaced > 0 ? { graph: result.graph, unplacedHint: unplaced } : { graph: result.graph });
}
