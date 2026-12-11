import { randomUUID } from "node:crypto";
import { adminBackend } from "@/lib/server/admin";
import { authorise } from "@/lib/server/authorise";
import { resolveCaller } from "@/lib/server/caller";
import { isBackendError, listHousesOf, loadHouse } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, readJson, unavailable } from "@/lib/server/http";
import { parseCreateHouse } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Most houses one account may own. */
const MAX_HOUSES_PER_USER = 50;

/** The signed-in user's houses, as HouseSummary[]. */
export async function GET(request: Request) {
  const admin = adminBackend();
  if (!admin) return unavailable();
  try {
    const caller = await resolveCaller(request, admin);
    const decision = authorise(caller, "house.list", { kind: "none" });
    if (!decision.ok || !caller.userId) return fail(decision.ok ? 401 : decision.status, decision.ok ? "Please sign in first." : decision.error);
    return json({ houses: await listHousesOf(admin, caller.userId) });
  } catch (e) {
    return backendFailed("list houses", isBackendError(e) ? e : null);
  }
}

/**
 * Creates a house with its owner member and first version. Client-made ids
 * are accepted, and each step inserts only what is missing, so moving a
 * local house can be retried and resumes where it stopped.
 */
export async function POST(request: Request) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const admin = adminBackend();
  if (!admin) return unavailable();
  const read = await readJson(request);
  if (!read.ok) return read.response;
  const parsed = parseCreateHouse(read.body);
  if (!parsed.ok) return fail(parsed.status, parsed.error);
  const body = parsed.value;

  try {
    const caller = await resolveCaller(request, admin);
    const decision = authorise(caller, "house.create", { kind: "none" });
    if (!decision.ok) return fail(decision.status, decision.error);
    const userId = caller.userId as string;

    const houseId = body.id ?? randomUUID();
    const existing = await admin.from("houses").select("id, owner_id").eq("id", houseId).maybeSingle();
    if (existing.error) return backendFailed("find house", existing.error);
    if (existing.data && existing.data.owner_id !== userId) {
      return fail(409, "A different house already uses this id.");
    }

    if (!existing.data) {
      const owned = await admin.from("houses").select("id", { count: "exact", head: true }).eq("owner_id", userId);
      if (owned.error) return backendFailed("count houses", owned.error);
      if ((owned.count ?? 0) >= MAX_HOUSES_PER_USER) {
        return fail(429, `One account can keep at most ${MAX_HOUSES_PER_USER} houses.`);
      }
      const inserted = await admin.from("houses").upsert(
        { id: houseId, owner_id: userId, title: body.title, locale: body.locale },
        { onConflict: "id", ignoreDuplicates: true },
      );
      if (inserted.error) return backendFailed("create house", inserted.error);
    }

    // The owner member: the one already there, or a new one.
    const members = await admin.from("members").select("id").eq("house_id", houseId).eq("user_id", userId);
    if (members.error) return backendFailed("find owner", members.error);
    let memberId = members.data?.[0]?.id;
    if (!memberId) {
      memberId = body.memberId ?? randomUUID();
      const added = await admin.from("members").insert({
        id: memberId, house_id: houseId, user_id: userId, display_name: body.ownerName, role: "owner",
      });
      if (added.error) return backendFailed("add owner", added.error);
    }

    const version = await admin.from("plan_versions").upsert(
      {
        id: body.versionId ?? randomUUID(), house_id: houseId, member_id: memberId,
        source: body.source, plan: JSON.parse(JSON.stringify(body.plan)),
      },
      { onConflict: "house_id,member_id", ignoreDuplicates: true },
    );
    if (version.error) return backendFailed("save first version", version.error);

    const house = await loadHouse(admin, houseId);
    if (!house) return unavailable();
    return json({ house, memberId }, existing.data ? 200 : 201);
  } catch (e) {
    return backendFailed("create house", isBackendError(e) ? e : null);
  }
}
