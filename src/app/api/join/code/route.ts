import { adminBackend } from "@/lib/server/admin";
import { isBackendError } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, readJson, unavailable } from "@/lib/server/http";
import { CODES_SPENT, lookupInviteByCode, takeCodeTry } from "@/lib/server/join";
import { bumpUsage } from "@/lib/server/usage";
import { parsePartyCode } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CODE_LOOKUPS_PER_DAY = 50;

/** Looks up a live house invite by its 5-digit party code without exposing the invite token. */
export async function POST(request: Request) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const admin = adminBackend();
  if (!admin) return unavailable();
  const read = await readJson(request);
  if (!read.ok) return read.response;
  const parsed = parsePartyCode(read.body);
  if (!parsed.ok) return fail(parsed.status, parsed.error);

  try {
    if (!(await takeCodeTry(admin))) return fail(429, CODES_SPENT);
    // Slows one honest address down first; it can be forged, so the shared limit above is the real one.
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if ((await bumpUsage(admin, `code:${ip.slice(0, 64)}`, "code_lookup", CODE_LOOKUPS_PER_DAY)) === null) {
      return fail(429, CODES_SPENT);
    }
    const found = await lookupInviteByCode(admin, parsed.value);
    if (found.state === "missing") {
      return fail(404, "No live session matches that 5-digit code.", { state: "missing", code: "link_missing" });
    }
    if (found.state === "revoked" || found.state === "expired") {
      return json({ state: found.state, houseTitle: found.houseTitle });
    }
    return json({
      state: found.state,
      partyCode: parsed.value,
      houseTitle: found.houseTitle,
      members: found.members,
    });
  } catch (e) {
    return backendFailed("lookup party code", isBackendError(e) ? e : null);
  }
}
