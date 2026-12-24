import "server-only";
import type { Admin } from "./admin.ts";
import { backendError } from "./houses.ts";
import { INVITE_COLUMNS, inviteState } from "./invites.ts";
import type { InviteRow } from "./invites.ts";
import { hashToken, isToken } from "./secrets.ts";
import { bumpUsage } from "./usage.ts";

export type InviteLookup =
  | { state: "missing" }
  | { state: "revoked"; houseTitle: string }
  | { state: "expired"; houseTitle: string }
  | {
      state: "live" | "full";
      inviteId: string;
      houseId: string;
      houseTitle: string;
      /**
       * Relatives who already joined this house, through this link or any
       * other (live or switched off): "Are you one of these?".
       */
      members: { id: string; displayName: string }[];
    };

const PARTY_CODE = /^[0-9]{5}$/;

async function buildLookup(admin: Admin, row: InviteRow & { house_id: string }): Promise<InviteLookup> {
  const house = await admin.from("houses").select("title").eq("id", row.house_id).maybeSingle();
  if (house.error) throw backendError("find house", house.error);
  if (!house.data) return { state: "missing" };
  const state = inviteState(row);
  if (state === "revoked" || state === "expired") return { state, houseTitle: house.data.title };
  const members = await admin.from("members").select("id, display_name, created_at")
    .eq("house_id", row.house_id).is("user_id", null).eq("role", "contributor")
    .order("created_at").order("id");
  if (members.error) throw backendError("list guests", members.error);
  return {
    state,
    inviteId: row.id,
    houseId: row.house_id,
    houseTitle: house.data.title,
    members: (members.data ?? []).map((m) => ({ id: m.id, displayName: m.display_name })),
  };
}

/** What an invite token opens, read with the service-role client. */
export async function lookupInvite(admin: Admin, token: string): Promise<InviteLookup> {
  if (!isToken(token)) return { state: "missing" };
  const invite = await admin.from("invites").select(`${INVITE_COLUMNS}, house_id`)
    .eq("token_hash", hashToken(token)).maybeSingle();
  if (invite.error) throw backendError("find invite", invite.error);
  if (!invite.data) return { state: "missing" };
  return buildLookup(admin, invite.data);
}

/** Tries of 5-digit codes in a day, right or wrong: from everyone together, and from one address. */
const CODE_TRIES_PER_DAY = 300;
const CODE_TRIES_PER_ADDRESS = 50;
export const CODES_SPENT = "Too many code attempts today. Ask your relative for the link or QR code.";

/**
 * Counts one try of a 5-digit code; false when the day's tries are used up.
 * There are only 90,000 codes, so every route that takes one asks this first.
 * One address's own limit comes first, so an honest one that is over it takes
 * nothing from the others. An address can be forged in x-forwarded-for, so the
 * count for the whole app is the real limit. Links and QR codes need neither.
 */
export async function takeCodeTry(admin: Admin, request: Request): Promise<boolean> {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if ((await bumpUsage(admin, `code:${address.slice(0, 64)}`, "code_lookup", CODE_TRIES_PER_ADDRESS)) === null) return false;
  return (await bumpUsage(admin, "code:all", "code_try", CODE_TRIES_PER_DAY)) !== null;
}

/** What a 5-digit party code opens, read with the service-role client. */
export async function lookupInviteByCode(admin: Admin, code: string): Promise<InviteLookup> {
  const clean = code.trim();
  if (!PARTY_CODE.test(clean)) return { state: "missing" };
  const invite = await admin.from("invites").select(`${INVITE_COLUMNS}, house_id`)
    .eq("party_code", clean)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (invite.error) throw backendError("find invite by code", invite.error);
  if (!invite.data) return { state: "missing" };
  return buildLookup(admin, invite.data);
}
