import { guardHouse } from "@/lib/server/guard";
import { isBackendError, touchHouse } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json } from "@/lib/server/http";
import { deleteFilesOf, filesOf } from "@/lib/server/media";
import { uuidOf } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; memberId: string }> };

/**
 * The owner removes a relative from the house, with their version, their
 * memories and their files. Owner only, and never the owner themselves. The
 * relative's cookie then gets 403 ("no longer part of this house").
 */
export async function DELETE(request: Request, { params }: Context) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const { id, memberId: rawMemberId } = await params;
  const memberId = uuidOf(rawMemberId);
  if (!memberId) return fail(404, "We could not find this person in the house.");
  try {
    const guard = await guardHouse(request, id, "member.manage");
    if (!guard.ok) return guard.response;
    const { admin, facts, memberId: ownMemberId } = guard.value;
    const target = facts.members.find((m) => m.id === memberId);
    if (!target) return fail(404, "We could not find this person in the house.");
    if (target.id === ownMemberId || target.role === "owner") {
      return fail(400, "The person who made the house cannot be removed from it.");
    }
    const pins = await admin.from("pins").select("media_key, media_store, media_bytes")
      .eq("house_id", facts.id).eq("member_id", memberId).not("media_key", "is", null);
    if (pins.error) return backendFailed("find member's files", pins.error);
    // Their pins and version go with them (on delete cascade).
    const removed = await admin.from("members").delete().eq("id", memberId).eq("house_id", facts.id);
    if (removed.error) return backendFailed("remove member", removed.error);
    await deleteFilesOf(admin, facts.id, filesOf(pins.data ?? []));
    await touchHouse(admin, facts.id);
    return json({ ok: true });
  } catch (e) {
    return backendFailed("remove member", isBackendError(e) ? e : null);
  }
}
