import "server-only";

/** What the owner sees of an invite link. The token is never stored, so never listed. */
export interface InviteSummary {
  id: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  joinedCount: number;
  maxJoins: number;
  partyCode: string | null;
  state: "live" | "revoked" | "expired" | "full";
}

export type InviteRow = {
  id: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  joined_count: number;
  max_joins: number;
  party_code?: string | null;
};

export const INVITE_COLUMNS = "id, created_at, expires_at, revoked_at, joined_count, max_joins, party_code";

export function inviteState(row: InviteRow, now: Date = new Date()): InviteSummary["state"] {
  if (row.revoked_at) return "revoked";
  if (Date.parse(row.expires_at) <= now.getTime()) return "expired";
  return row.joined_count >= row.max_joins ? "full" : "live";
}

export function toInviteSummary(row: InviteRow, now: Date = new Date()): InviteSummary {
  const state = inviteState(row, now);
  return {
    id: row.id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    joinedCount: row.joined_count,
    maxJoins: row.max_joins,
    partyCode: state === "live" ? (row.party_code ?? null) : null,
    state,
  };
}
