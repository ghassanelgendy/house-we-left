import { randomUUID } from "node:crypto";
import { adminBackend } from "@/lib/server/admin";
import { isBackendError } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, isHttps, json, readJson, unavailable } from "@/lib/server/http";
import { lookupInvite } from "@/lib/server/join";
import { guestCookieName, guestCookieValue, hashToken, newToken } from "@/lib/server/secrets";
import { bumpUsage, takeInviteJoin } from "@/lib/server/usage";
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

/**
 * A relative joins by invite link: with a new name, or as someone who already
 * joined through this link (which replaces that person's secret, for a lost
 * cookie or another browser). Sets the per-house HttpOnly guest cookie.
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
    const invite = await lookupInvite(admin, body.token);
    if (invite.state === "missing") return fail(404, "This invite link is not right. Check that it was copied in full.", { state: "missing" });
    if (invite.state === "revoked") return fail(410, SWITCHED_OFF, { state: "revoked" });
    if (invite.state === "expired") return fail(410, EXPIRED, { state: "expired" });

    if ((await bumpUsage(admin, `invite:${invite.inviteId}`, "join", JOINS_PER_LINK_PER_DAY)) === null) {
      return fail(429, "This link has been used a lot today. Please try again tomorrow.");
    }

    const secret = newToken();
    let memberId: string;
    const chosen = body.memberId
      ? invite.members.find((m) => m.id === body.memberId)
      : invite.members.find((m) => m.displayName.toLocaleLowerCase() === body.name?.toLocaleLowerCase());
    if (body.memberId && !chosen) return fail(404, "That name is not in this house.");

    if (chosen) {
      memberId = chosen.id;
      const { error } = await admin.from("members").update({ guest_secret_hash: hashToken(secret) })
        .eq("id", memberId).eq("invite_id", invite.inviteId).is("user_id", null);
      if (error) return backendFailed("replace guest secret", error);
    } else {
      // A new person: counted against the link's cap in one atomic statement.
      if (invite.state === "full" || (await takeInviteJoin(admin, invite.inviteId)) === null) {
        return fail(410, FULL, { state: "full" });
      }
      memberId = randomUUID();
      const { error } = await admin.from("members").insert({
        id: memberId,
        house_id: invite.houseId,
        display_name: body.name as string,
        role: "contributor",
        invite_id: invite.inviteId,
        guest_secret_hash: hashToken(secret),
      });
      if (error) return backendFailed("add guest", error);
    }

    const response = json({ houseId: invite.houseId, memberId });
    const cookie = [
      `${guestCookieName(invite.houseId)}=${guestCookieValue(memberId, secret)}`,
      "Path=/",
      `Max-Age=${GUEST_COOKIE_SECONDS}`,
      "HttpOnly",
      "SameSite=Lax",
      ...(isHttps(request) ? ["Secure"] : []),
    ].join("; ");
    response.headers.append("set-cookie", cookie);
    return response;
  } catch (e) {
    return backendFailed("join", isBackendError(e) ? e : null);
  }
}
