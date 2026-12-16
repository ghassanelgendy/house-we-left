/**
 * The one authorisation rule book. Every route handler resolves the caller,
 * loads the facts about the house it acts on, and asks `authorise` before it
 * writes anything with the service-role client. Pure: no I/O, no clock unless
 * one is passed in.
 *
 * Rules (docs/designs/house-we-left.md, "One authorisation path"):
 * - only the owner changes the house, its invites and its members;
 * - a member writes only their own version and their own pins;
 * - the owner may delete any pin;
 * - a guest whose invite was revoked, has expired or is gone is refused.
 */
import type { ErrorCode } from "../errorCodes.ts";

/** Who is calling. Both parts may be set: a signed-in user who also holds a guest cookie. */
export interface Caller {
  /** The signed-in user's id, or null. */
  userId: string | null;
  /** A guest cookie whose secret matched a member of that house, or null. */
  guest: { houseId: string; memberId: string } | null;
  /**
   * True when the request carried this house's guest cookie for a member who
   * is no longer in the house (the owner removed them).
   */
  removedGuest?: boolean;
}

export interface InviteFacts {
  id: string;
  /** ISO time, or null when the link is live. */
  revokedAt: string | null;
  expiresAt: string;
}

export interface MemberFacts {
  id: string;
  role: "owner" | "contributor";
  userId: string | null;
  inviteId: string | null;
}

/** What the server knows about one house, loaded with the service-role client. */
export interface HouseFacts {
  id: string;
  ownerId: string;
  members: MemberFacts[];
  invites: InviteFacts[];
}

export type Action =
  | "house.create" | "house.list"
  | "house.read" | "house.rename" | "house.delete"
  | "invite.create" | "invite.list" | "invite.revoke"
  | "member.manage"
  | "version.save"
  | "pin.add" | "pin.delete"
  | "chat.read" | "chat.send"
  | "media.read";

export type Target =
  | { kind: "none" }
  | { kind: "house"; house: HouseFacts }
  /** `memberId`: whose version is written. */
  | { kind: "version"; house: HouseFacts; memberId: string }
  /** `authorId`: the member the pin is (or would be) by. */
  | { kind: "pin"; house: HouseFacts; authorId: string };

export type Decision =
  | { ok: true; member: MemberFacts | null }
  | { ok: false; status: 401 | 403; error: string; code: ErrorCode };

const SIGN_IN = "Please sign in first.";
const NOT_IN_HOUSE = "You are not part of this house.";
const OWNER_ONLY = "Only the person who made this house can do that.";
const LINK_OFF = "The invite link you joined with was switched off. Ask for a new link.";
const LINK_EXPIRED = "The invite link you joined with has expired. Ask for a new link.";
const REMOVED = "You are no longer part of this house.";

function refuse(status: 401 | 403, error: string, code: ErrorCode = status === 401 ? "signed_out" : "forbidden"): Decision {
  return { ok: false, status, error, code };
}

type Standing = { member: MemberFacts } | { refused: Decision };

/** The member the caller acts as in this house, or why they have none. */
function standing(caller: Caller, house: HouseFacts, now: Date): Standing {
  if (caller.userId) {
    const member = house.members.find((m) => m.userId === caller.userId);
    if (member) return { member };
  }
  if (caller.guest && caller.guest.houseId === house.id) {
    const member = house.members.find((m) => m.id === caller.guest?.memberId);
    // A guest is never the owner and always came through an invite.
    if (member && member.userId === null && member.role === "contributor") {
      const invite = house.invites.find((i) => i.id === member.inviteId);
      if (!invite || invite.revokedAt !== null) return { refused: refuse(403, LINK_OFF, "link_revoked") };
      if (Date.parse(invite.expiresAt) <= now.getTime()) return { refused: refuse(403, LINK_EXPIRED, "link_expired") };
      return { member };
    }
  }
  if (!caller.userId && !caller.guest && caller.removedGuest) return { refused: refuse(403, REMOVED, "removed") };
  if (!caller.userId && !caller.guest) return { refused: refuse(401, SIGN_IN) };
  return { refused: refuse(403, NOT_IN_HOUSE) };
}

/** The real owner: the owner member who is also the house's owner_id. */
function isOwner(caller: Caller, house: HouseFacts, member: MemberFacts): boolean {
  return member.role === "owner" && caller.userId !== null && member.userId === caller.userId
    && house.ownerId === caller.userId;
}

/** May `caller` do `action` on `target`? */
export function authorise(caller: Caller, action: Action, target: Target, now: Date = new Date()): Decision {
  if (action === "house.create" || action === "house.list") {
    return caller.userId ? { ok: true, member: null } : refuse(401, SIGN_IN);
  }
  if (target.kind === "none") return refuse(403, NOT_IN_HOUSE);

  const found = standing(caller, target.house, now);
  if ("refused" in found) return found.refused;
  const { member } = found;
  const owner = isOwner(caller, target.house, member);
  const allow: Decision = { ok: true, member };

  switch (action) {
    case "house.read":
    case "media.read":
    case "chat.read":
    case "chat.send":
      return allow;
    case "house.rename":
    case "house.delete":
    case "invite.create":
    case "invite.list":
    case "invite.revoke":
    case "member.manage":
      return owner ? allow : refuse(403, OWNER_ONLY);
    case "version.save":
      if (target.kind !== "version") return refuse(403, NOT_IN_HOUSE);
      return target.memberId === member.id ? allow : refuse(403, "You can only change your own version of the house.");
    case "pin.add":
      if (target.kind !== "pin") return refuse(403, NOT_IN_HOUSE);
      return target.authorId === member.id ? allow : refuse(403, "You can only add memories as yourself.");
    case "pin.delete":
      if (target.kind !== "pin") return refuse(403, NOT_IN_HOUSE);
      return target.authorId === member.id || owner
        ? allow
        : refuse(403, "You can only remove your own memories.");
  }
}
