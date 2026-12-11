import { guardHouse } from "@/lib/server/guard";
import { isBackendError, loadHouse } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, readJson } from "@/lib/server/http";
import { deleteHouseMedia } from "@/lib/server/media";
import { parseRename } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** The whole house, for any member (guests included), with the member the caller acts as. */
export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  try {
    const guard = await guardHouse(request, id, "house.read");
    if (!guard.ok) return guard.response;
    const { admin, facts, memberId } = guard.value;
    const house = await loadHouse(admin, facts.id);
    if (!house) return fail(404, "We could not find this house.");
    const role = facts.members.find((m) => m.id === memberId)?.role ?? "contributor";
    return json({ house, memberId, role });
  } catch (e) {
    return backendFailed("read house", isBackendError(e) ? e : null);
  }
}

/** Renames the house. Owner only. */
export async function PATCH(request: Request, { params }: Context) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const { id } = await params;
  const read = await readJson(request);
  if (!read.ok) return read.response;
  const parsed = parseRename(read.body);
  if (!parsed.ok) return fail(parsed.status, parsed.error);
  try {
    const guard = await guardHouse(request, id, "house.rename");
    if (!guard.ok) return guard.response;
    const { admin, facts } = guard.value;
    const { error } = await admin.from("houses")
      .update({ title: parsed.value.title, updated_at: new Date().toISOString() })
      .eq("id", facts.id);
    if (error) return backendFailed("rename house", error);
    return json({ ok: true, title: parsed.value.title });
  } catch (e) {
    return backendFailed("rename house", isBackendError(e) ? e : null);
  }
}

/** Deletes the house, its rows and its stored files, at once and for good. Owner only. */
export async function DELETE(request: Request, { params }: Context) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const { id } = await params;
  try {
    const guard = await guardHouse(request, id, "house.delete");
    if (!guard.ok) return guard.response;
    const { admin, facts } = guard.value;
    await deleteHouseMedia(admin, facts.id);
    // Invites, members, versions, pins (and media rows) go with the house: on delete cascade.
    const { error } = await admin.from("houses").delete().eq("id", facts.id);
    if (error) return backendFailed("delete house", error);
    return json({ ok: true });
  } catch (e) {
    return backendFailed("delete house", isBackendError(e) ? e : null);
  }
}
