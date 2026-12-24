import { adminBackend } from "@/lib/server/admin";
import { isBackendError } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, readJson, unavailable } from "@/lib/server/http";
import { CODES_SPENT, lookupInviteByCode, takeCodeTry } from "@/lib/server/join";
import { parsePartyCode } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Looks up a live house invite by its 5-digit party code without exposing the
 * invite token. A code can be guessed, so the relatives' names stay out of it.
 */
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
    if (!(await takeCodeTry(admin, request))) return fail(429, CODES_SPENT);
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
    });
  } catch (e) {
    return backendFailed("lookup party code", isBackendError(e) ? e : null);
  }
}
