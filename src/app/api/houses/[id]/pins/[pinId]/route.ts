import { authorise } from "@/lib/server/authorise";
import { guardHouse } from "@/lib/server/guard";
import { isBackendError, touchHouse } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json } from "@/lib/server/http";
import { deleteFilesOf, filesOf } from "@/lib/server/media";
import { uuidOf } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; pinId: string }> };

/**
 * Removes a pin and its file: the author's own, or any pin for the owner.
 * A member of the house asking for a pin that is not in it gets 404 (before
 * any 403); someone outside the house gets 401 or 403 as for the house.
 */
export async function DELETE(request: Request, { params }: Context) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const { id, pinId: rawPinId } = await params;
  const pinId = uuidOf(rawPinId);
  const houseId = uuidOf(id);
  if (!pinId || !houseId) return fail(404, "We could not find this memory.");
  try {
    const guard = await guardHouse(request, houseId, "house.read");
    if (!guard.ok) return guard.response;
    const { admin, caller, facts } = guard.value;
    const found = await admin.from("pins").select("id, member_id, media_key, media_store, media_bytes")
      .eq("id", pinId).eq("house_id", facts.id).maybeSingle();
    if (found.error) return backendFailed("find pin", found.error);
    if (!found.data) return fail(404, "We could not find this memory.");
    const decision = authorise(caller, "pin.delete", { kind: "pin", house: facts, authorId: found.data.member_id });
    if (!decision.ok) return fail(decision.status, decision.error, { code: decision.code });
    const removed = await admin.from("pins").delete().eq("id", pinId);
    if (removed.error) return backendFailed("delete pin", removed.error);
    // The pin is gone; a file that cannot be deleted now is logged and stays counted.
    await deleteFilesOf(admin, facts.id, filesOf([found.data]));
    await touchHouse(admin, facts.id);
    return json({ ok: true });
  } catch (e) {
    return backendFailed("delete pin", isBackendError(e) ? e : null);
  }
}
