import { adminBackend } from "@/lib/server/admin";
import { guardHouse } from "@/lib/server/guard";
import { isBackendError, touchHouse } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, unavailable } from "@/lib/server/http";
import { deleteMedia } from "@/lib/server/media";
import { uuidOf } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; pinId: string }> };

/** Removes a pin and its file: the author's own, or any pin for the owner. */
export async function DELETE(request: Request, { params }: Context) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const { id, pinId: rawPinId } = await params;
  const pinId = uuidOf(rawPinId);
  const houseId = uuidOf(id);
  if (!pinId || !houseId) return fail(404, "We could not find this memory.");
  const admin = adminBackend();
  if (!admin) return unavailable();
  try {
    const found = await admin.from("pins").select("id, member_id, media_key").eq("id", pinId)
      .eq("house_id", houseId).maybeSingle();
    if (found.error) return backendFailed("find pin", found.error);
    const authorId = found.data?.member_id ?? "";
    const guard = await guardHouse(request, houseId, "pin.delete", (house) => ({ kind: "pin", house, authorId }));
    if (!guard.ok) return guard.response;
    if (!found.data) return fail(404, "We could not find this memory.");
    const removed = await admin.from("pins").delete().eq("id", pinId);
    if (removed.error) return backendFailed("delete pin", removed.error);
    if (found.data.media_key) {
      await deleteMedia(admin, [found.data.media_key]).catch((e: unknown) => {
        // The pin is gone; a leftover file is unreachable, so log and go on.
        console.error(`[api] delete media failed: ${isBackendError(e) ? e.code : "unknown"}`);
      });
    }
    await touchHouse(admin, houseId);
    return json({ ok: true });
  } catch (e) {
    return backendFailed("delete pin", isBackendError(e) ? e : null);
  }
}
