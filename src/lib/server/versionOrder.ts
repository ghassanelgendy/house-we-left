import type { Member, PlanVersion } from "../plan/types.ts";

/**
 * Versions in a fixed order, the same on every read: the owner's first (so
 * screens that take versions[0] show the owner's plan), then by when their
 * member joined (`members` is already in that order), then by id.
 */
export function orderVersions(versions: PlanVersion[], members: Member[]): PlanVersion[] {
  const rank = new Map<string, number>();
  members.forEach((m, i) => rank.set(m.id, (m.role === "owner" ? 0 : 1) * members.length + i));
  const at = (v: PlanVersion) => rank.get(v.memberId) ?? Number.MAX_SAFE_INTEGER;
  return [...versions].sort((a, b) => at(a) - at(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
