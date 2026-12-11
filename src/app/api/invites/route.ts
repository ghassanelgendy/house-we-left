import { guardHouse } from "@/lib/server/guard";
import { isBackendError } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, publicOrigin, readJson } from "@/lib/server/http";
import { INVITE_COLUMNS, toInviteSummary } from "@/lib/server/invites";
import { hashToken, newToken } from "@/lib/server/secrets";
import { parseInviteCreate } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Live links one house may have at once. */
const MAX_LIVE_INVITES = 10;

/**
 * The owner makes a new invite link. The token is returned once, here, and
 * only its hash is stored. The cap on live links and the insert are one
 * statement (public.create_invite), so links made at the same moment cannot
 * go past it.
 */
export async function POST(request: Request) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const read = await readJson(request);
  if (!read.ok) return read.response;
  const parsed = parseInviteCreate(read.body);
  if (!parsed.ok) return fail(parsed.status, parsed.error);
  try {
    const guard = await guardHouse(request, parsed.value.houseId, "invite.create");
    if (!guard.ok) return guard.response;
    const { admin, facts } = guard.value;

    const token = newToken();
    const made = await admin.rpc("create_invite", {
      p_house: facts.id, p_token_hash: hashToken(token), p_max_live: MAX_LIVE_INVITES,
    });
    if (made.error) return backendFailed("create invite", made.error);
    const row = Array.isArray(made.data) ? made.data[0] : undefined;
    if (!row) {
      return fail(429, `A house can have at most ${MAX_LIVE_INVITES} working links. Switch one off first.`);
    }
    const path = `/join/${token}`;
    return json(
      { invite: toInviteSummary(row), token, path, url: `${publicOrigin(request)}${path}` },
      201,
    );
  } catch (e) {
    return backendFailed("create invite", isBackendError(e) ? e : null);
  }
}

/** The owner's list of links for one house (`?house=<id>`), without tokens. */
export async function GET(request: Request) {
  const houseId = new URL(request.url).searchParams.get("house") ?? "";
  try {
    const guard = await guardHouse(request, houseId, "invite.list");
    if (!guard.ok) return guard.response;
    const { admin, facts } = guard.value;
    const rows = await admin.from("invites").select(INVITE_COLUMNS).eq("house_id", facts.id)
      .order("created_at", { ascending: false });
    if (rows.error) return backendFailed("list invites", rows.error);
    return json({ invites: (rows.data ?? []).map((row) => toInviteSummary(row)) });
  } catch (e) {
    return backendFailed("list invites", isBackendError(e) ? e : null);
  }
}
