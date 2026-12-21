import "server-only";
import { localeOf } from "../i18n/locales.ts";
import type { ChatMessage, House, HouseSummary, Member, Pin, Plan, PlanVersion } from "../plan/types.ts";
import type { Database } from "../../db.types.ts";
import type { Admin } from "./admin.ts";
import type { HouseFacts } from "./authorise.ts";
import { orderVersions } from "./versionOrder.ts";

type Row<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];

/** Thrown when the backend answered with an error; routes turn it into a 503. */
export type BackendError = { backend: true; where: string; code: string };

export function backendError(where: string, error: { code?: string } | null): BackendError {
  return { backend: true, where, code: error?.code ?? "unknown" };
}

export function isBackendError(e: unknown): e is BackendError {
  return typeof e === "object" && e !== null && "backend" in e;
}

/** What authorise() needs about a house, or null when there is no such house. */
export async function loadFacts(admin: Admin, houseId: string): Promise<HouseFacts | null> {
  const [house, members, invites] = await Promise.all([
    admin.from("houses").select("id, owner_id").eq("id", houseId).maybeSingle(),
    admin.from("members").select("id, role, user_id, invite_id").eq("house_id", houseId),
    admin.from("invites").select("id, revoked_at, expires_at").eq("house_id", houseId),
  ]);
  if (house.error) throw backendError("load house", house.error);
  if (members.error) throw backendError("load members", members.error);
  if (invites.error) throw backendError("load invites", invites.error);
  if (!house.data) return null;
  return {
    id: house.data.id,
    ownerId: house.data.owner_id,
    members: (members.data ?? []).map((m) => ({
      id: m.id,
      role: m.role === "owner" ? "owner" : "contributor",
      userId: m.user_id,
      inviteId: m.invite_id,
    })),
    invites: (invites.data ?? []).map((i) => ({ id: i.id, revokedAt: i.revoked_at, expiresAt: i.expires_at })),
  };
}

export function toChat(row: Row<"room_messages">): ChatMessage {
  return { id: row.id, roomKey: row.room_key, memberId: row.member_id, text: row.body, createdAt: row.created_at };
}

export function toPin(row: Row<"pins">): Pin {
  const pin: Pin = {
    id: row.id,
    roomKey: row.room_key,
    u: row.u,
    v: row.v,
    memberId: row.member_id,
    kind: row.kind as Pin["kind"],
    text: row.body,
    consent: row.consent,
    createdAt: row.created_at,
  };
  if (row.media_key) pin.mediaKey = row.media_key;
  if (row.media_type) pin.mediaType = row.media_type;
  if (row.duration_sec !== null) pin.durationSec = row.duration_sec;
  return pin;
}

export function toVersion(row: Pick<Row<"plan_versions">, "id" | "member_id" | "source" | "plan" | "updated_at">): PlanVersion {
  return {
    id: row.id,
    memberId: row.member_id,
    source: row.source as PlanVersion["source"],
    plan: row.plan as unknown as Plan,
    updatedAt: row.updated_at,
  };
}

/** The whole house as the app's House type, or null when there is none. */
export async function loadHouse(admin: Admin, houseId: string): Promise<House | null> {
  const [house, members, versions, pins] = await Promise.all([
    admin.from("houses").select("*").eq("id", houseId).maybeSingle(),
    admin.from("members").select("id, display_name, role, created_at").eq("house_id", houseId)
      .order("created_at").order("id"),
    admin.from("plan_versions").select("id, member_id, source, plan, updated_at").eq("house_id", houseId),
    admin.from("pins").select("*").eq("house_id", houseId).order("created_at").order("id"),
  ]);
  if (house.error) throw backendError("read house", house.error);
  if (members.error) throw backendError("read members", members.error);
  if (versions.error) throw backendError("read versions", versions.error);
  if (pins.error) throw backendError("read pins", pins.error);
  if (!house.data) return null;
  const memberList: Member[] = (members.data ?? []).map((m) => ({
    id: m.id,
    displayName: m.display_name,
    role: m.role === "owner" ? "owner" : "contributor",
  }));
  const versionList = orderVersions((versions.data ?? []).map(toVersion), memberList);
  return {
    id: house.data.id,
    title: house.data.title,
    locale: localeOf(house.data.locale),
    members: memberList,
    versions: versionList,
    pins: (pins.data ?? []).map(toPin),
    createdAt: house.data.created_at,
    updatedAt: house.data.updated_at,
  };
}

/** Summaries of the houses `userId` belongs to, newest first. */
export async function listHousesOf(admin: Admin, userId: string): Promise<HouseSummary[]> {
  const mine = await admin.from("members").select("house_id").eq("user_id", userId);
  if (mine.error) throw backendError("list memberships", mine.error);
  const ids = [...new Set((mine.data ?? []).map((m) => m.house_id))];
  if (ids.length === 0) return [];
  const [houses, members, versions] = await Promise.all([
    admin.from("houses").select("id, title, updated_at").in("id", ids),
    admin.from("members").select("house_id").in("house_id", ids),
    admin.from("plan_versions").select("house_id, plan").in("house_id", ids),
  ]);
  if (houses.error) throw backendError("list houses", houses.error);
  if (members.error) throw backendError("count members", members.error);
  if (versions.error) throw backendError("count rooms", versions.error);
  const memberCount = new Map<string, number>();
  for (const m of members.data ?? []) memberCount.set(m.house_id, (memberCount.get(m.house_id) ?? 0) + 1);
  const roomKeys = new Map<string, Set<string>>();
  for (const v of versions.data ?? []) {
    const keys = roomKeys.get(v.house_id) ?? new Set<string>();
    for (const room of (v.plan as unknown as Plan).rooms ?? []) keys.add(room.key);
    roomKeys.set(v.house_id, keys);
  }
  return (houses.data ?? [])
    .map((h) => ({
      id: h.id,
      title: h.title,
      roomCount: roomKeys.get(h.id)?.size ?? 0,
      memberCount: memberCount.get(h.id) ?? 0,
      updatedAt: h.updated_at,
    }))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
}

/** Marks the house as changed now. */
export async function touchHouse(admin: Admin, houseId: string): Promise<void> {
  const { error } = await admin.from("houses").update({ updated_at: new Date().toISOString() }).eq("id", houseId);
  if (error) throw backendError("touch house", error);
}
