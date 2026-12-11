import "server-only";
import type { Admin } from "./admin.ts";
import { backendError } from "./houses.ts";
import { INVITE_COLUMNS, inviteState } from "./invites.ts";
import { hashToken, isToken } from "./secrets.ts";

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

/** What an invite token opens, read with the service-role client. */
export async function lookupInvite(admin: Admin, token: string): Promise<InviteLookup> {
  if (!isToken(token)) return { state: "missing" };
  const invite = await admin.from("invites").select(`${INVITE_COLUMNS}, house_id`)
    .eq("token_hash", hashToken(token)).maybeSingle();
  if (invite.error) throw backendError("find invite", invite.error);
  if (!invite.data) return { state: "missing" };
  const house = await admin.from("houses").select("title").eq("id", invite.data.house_id).maybeSingle();
  if (house.error) throw backendError("find house", house.error);
  if (!house.data) return { state: "missing" };
  const state = inviteState(invite.data);
  if (state === "revoked" || state === "expired") return { state, houseTitle: house.data.title };
  const members = await admin.from("members").select("id, display_name, created_at")
    .eq("house_id", invite.data.house_id).is("user_id", null).eq("role", "contributor")
    .order("created_at").order("id");
  if (members.error) throw backendError("list guests", members.error);
  return {
    state,
    inviteId: invite.data.id,
    houseId: invite.data.house_id,
    houseTitle: house.data.title,
    members: (members.data ?? []).map((m) => ({ id: m.id, displayName: m.display_name })),
  };
}
