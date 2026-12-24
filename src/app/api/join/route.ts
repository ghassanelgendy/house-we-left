import { randomUUID } from "node:crypto";
import { adminBackend } from "@/lib/server/admin";
import { isBackendError } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, readJson, secureCookies, unavailable } from "@/lib/server/http";
import { CODES_SPENT, lookupInvite, lookupInviteByCode, takeCodeTry } from "@/lib/server/join";
import { guestCookieName, guestCookieValue, hashToken, newToken } from "@/lib/server/secrets";
import { bumpUsage } from "@/lib/server/usage";
import { parseJoin } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Joins (new names and returning ones) one link accepts in a day. */
const JOINS_PER_LINK_PER_DAY = 60;
/** The guest cookie lasts about half a year. */
const GUEST_COOKIE_SECONDS = 180 * 24 * 60 * 60;

const SWITCHED_OFF = "This link was switched off. Ask the person who sent it for a new one.";
const EXPIRED = "This link has expired. Ask the person who sent it for a new one.";
const FULL = "This link has been used by as many people as it allows. Ask for a new link.";
const CODE_NEW_ONLY = "A 5-digit code is for joining the first time. To come back in, open an invite link of this house.";
const NAME_TAKEN = "Someone in this house already uses that name. If it is you, choose your name from the list.";

/** Same comparison as the database's lower(): case-insensitive, after trimming. */
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * A relative joins by invite link: with a new name, or by choosing a relative
 * of this house from the list (any link of the house). Choosing one moves
 * that member onto this link and replaces their secret, for a lost cookie,
 * another browser, or an old link that was switched off. A typed name that a
 * relative of the house already uses is refused with 409: only choosing from
 * the list may replace someone's secret, and only with a link, never with a
 * 5-digit code. Sets the per-house HttpOnly cookie.
 */
export async function POST(request: Request) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const admin = adminBackend();
  if (!admin) return unavailable();
  const read = await readJson(request);
  if (!read.ok) return read.response;
  const parsed = parseJoin(read.body);
  if (!parsed.ok) return fail(parsed.status, parsed.error);
  const body = parsed.value;

  try {
    if (!body.token && !(await takeCodeTry(admin, request))) return fail(429, CODES_SPENT);
    // A 5-digit code can be guessed: it lets someone new in, but never into a relative's place.
    if (!body.token && body.memberId) return fail(403, CODE_NEW_ONLY);
    const invite = body.token ? await lookupInvite(admin, body.token) : await lookupInviteByCode(admin, body.partyCode as string);
    if (invite.state === "missing") {
      return fail(404, body.token ? "This invite link is not right. Check that it was copied in full." : "No live session matches that 5-digit code.", { state: "missing", code: "link_missing" });
    }
    if (invite.state === "revoked") return fail(410, SWITCHED_OFF, { state: "revoked", code: "link_revoked" });
    if (invite.state === "expired") return fail(410, EXPIRED, { state: "expired", code: "link_expired" });

    if (body.name !== null && invite.members.some((m) => sameName(m.displayName, body.name as string))) {
      return fail(409, NAME_TAKEN, { code: "name_taken" });
    }

    if ((await bumpUsage(admin, `invite:${invite.inviteId}`, "join", JOINS_PER_LINK_PER_DAY)) === null) {
      return fail(429, "This link has been used a lot today. Please try again tomorrow.");
    }

    const secret = newToken();
    let memberId: string;
    if (body.memberId) {
      if (!invite.members.some((m) => m.id === body.memberId)) return fail(404, "That name is not in this house.");
      memberId = body.memberId;
      const { data, error } = await admin.from("members")
        .update({ guest_secret_hash: hashToken(secret), invite_id: invite.inviteId })
        .eq("id", memberId).eq("house_id", invite.houseId).is("user_id", null).eq("role", "contributor")
        .select("id");
      if (error) return backendFailed("replace guest secret", error);
      if (!data || data.length === 0) return fail(404, "That name is not in this house.");
    } else {
      if (invite.state === "full") return fail(410, FULL, { state: "full", code: "link_full" });
      // One statement: takes a place on the link and adds the person, or neither.
      memberId = randomUUID();
      const joined = await admin.rpc("join_new_member", {
        p_invite: invite.inviteId, p_member: memberId, p_name: body.name as string, p_secret_hash: hashToken(secret),
      });
      if (joined.error) return backendFailed("add guest", joined.error);
      if (joined.data === "name_taken") return fail(409, NAME_TAKEN, { code: "name_taken" });
      if (joined.data !== "joined") return fail(410, FULL, { state: "full", code: "link_full" });
    }

    const response = json({ houseId: invite.houseId, memberId });
    const cookie = [
      `${guestCookieName(invite.houseId)}=${guestCookieValue(memberId, secret)}`,
      "Path=/",
      `Max-Age=${GUEST_COOKIE_SECONDS}`,
      "HttpOnly",
      "SameSite=Lax",
      ...(secureCookies(request) ? ["Secure"] : []),
    ].join("; ");
    response.headers.append("set-cookie", cookie);
    return response;
  } catch (e) {
    return backendFailed("join", isBackendError(e) ? e : null);
  }
}
