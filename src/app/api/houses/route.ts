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
 * local house can be retried and resumes where it stopped. An id another
 * account already holds answers 409; the move then retries with a new id.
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
    // One statement: the per-account cap and "insert if absent" together, answering with the real owner.
    const made = await admin.rpc("create_house", {
      p_id: houseId,
      p_owner: userId,
      p_title: body.title,
      p_locale: body.locale,
      p_created_at: body.createdAt ?? new Date().toISOString(),
      p_max_houses: MAX_HOUSES_PER_USER,
    });
    if (made.error) return backendFailed("create house", made.error);
    const house = Array.isArray(made.data) ? made.data[0] : undefined;
    if (!house) return fail(429, `One account can keep at most ${MAX_HOUSES_PER_USER} houses.`);
    // Never add an owner member to a house someone else owns (an id that was taken in between).
    if (house.house_owner !== userId) return fail(409, "A different house already uses this id.");
    const existed = !house.created;

    // The owner member: the one already there, or a new one.
    const members = await admin.from("members").select("id").eq("house_id", houseId).eq("user_id", userId);
    if (members.error) return backendFailed("find owner", members.error);
    let memberId = members.data?.[0]?.id;
    if (!memberId) {
      const addOwner = (id: string) => admin.from("members").insert({
        id, house_id: houseId, user_id: userId, display_name: body.ownerName, role: "owner",
      });
      memberId = body.memberId ?? randomUUID();
      let added = await addOwner(memberId);
      // A client-made id already used elsewhere: the server makes one instead.
      if (added.error?.code === "23505" && body.memberId) {
        memberId = randomUUID();
        added = await addOwner(memberId);
      }
      if (added.error) return backendFailed("add owner", added.error);
    }

    const firstVersion = (id: string) => admin.from("plan_versions").upsert(
      {
        id, house_id: houseId, member_id: memberId,
        source: body.source, plan: JSON.parse(JSON.stringify(body.plan)),
      },
      { onConflict: "house_id,member_id", ignoreDuplicates: true },
    );
    let version = await firstVersion(body.versionId ?? randomUUID());
    if (version.error?.code === "23505" && body.versionId) version = await firstVersion(randomUUID());
    if (version.error) return backendFailed("save first version", version.error);

    const loaded = await loadHouse(admin, houseId);
    if (!loaded) return unavailable();
    return json({ house: loaded, memberId }, existed ? 200 : 201);
  } catch (e) {
    return backendFailed("create house", isBackendError(e) ? e : null);
  }
}
