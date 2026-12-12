import { randomInt } from "node:crypto";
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

function randomPartyCode(): string {
  return String(randomInt(10000, 100000));
}

/**
 * The owner makes a new invite link + 5-digit party code. The token is
 * returned once, here, and only its hash is stored.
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
    const tokenHash = hashToken(token);
    let row = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const partyCode = randomPartyCode();
      const made = await admin.rpc("create_invite_with_code", {
        p_house: facts.id,
        p_token_hash: tokenHash,
        p_party_code: partyCode,
        p_max_live: MAX_LIVE_INVITES,
      });
      if (made.error) {
        if (made.error.code === "23505" && attempt < 4) continue;
        return backendFailed("create invite", made.error);
      }
      row = Array.isArray(made.data) ? made.data[0] : undefined;
      break;
    }
    if (!row) {
      return fail(429, `A house can have at most ${MAX_LIVE_INVITES} working links. Switch one off first.`);
    }
    const path = `/join/${token}`;
    return json(
      {
        invite: toInviteSummary(row),
        token,
        partyCode: row.party_code ?? null,
        path,
        url: `${publicOrigin(request)}${path}`,
      },
      201,
    );
  } catch (e) {
    return backendFailed("create invite", isBackendError(e) ? e : null);
  }
}

/** The owner list of links for one house (`?house=<id>`), without tokens. */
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
