import { randomUUID } from "node:crypto";
import { guardHouse } from "@/lib/server/guard";
import { isBackendError, toVersion, touchHouse } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, readJson } from "@/lib/server/http";
import { parseVersion } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Saves the caller's own version of the plan (one per member), validated in full. */
export async function PUT(request: Request, { params }: Context) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const { id } = await params;
  const read = await readJson(request);
  if (!read.ok) return read.response;
  const parsed = parseVersion(read.body);
  if (!parsed.ok) return fail(parsed.status, parsed.error);
  try {
    // The version written is always the caller's own.
    const guard = await guardHouse(request, id, "version.save", (house, memberId) => ({
      kind: "version", house, memberId: memberId ?? "",
    }));
    if (!guard.ok) return guard.response;
    const { admin, facts, memberId } = guard.value;
    const fields = {
      source: parsed.value.source,
      plan: JSON.parse(JSON.stringify(parsed.value.plan)),
      updated_at: new Date().toISOString(),
    };
    const columns = "id, member_id, source, plan, updated_at";
    const old = await admin.from("plan_versions").select("id")
      .eq("house_id", facts.id).eq("member_id", memberId).maybeSingle();
    if (old.error) return backendFailed("find version", old.error);
    // An existing version keeps its id; a member's first save makes one.
    let saved = old.data
      ? await admin.from("plan_versions").update(fields).eq("id", old.data.id).select(columns).single()
      : await admin.from("plan_versions")
        .insert({ ...fields, id: randomUUID(), house_id: facts.id, member_id: memberId })
        .select(columns).single();
    if (saved.error && !old.data) {
      // Two first saves at once: the other one won, so update it.
      saved = await admin.from("plan_versions").update(fields)
        .eq("house_id", facts.id).eq("member_id", memberId).select(columns).single();
    }
    if (saved.error) return backendFailed("save version", saved.error);
    await touchHouse(admin, facts.id);
    return json({ version: toVersion(saved.data) });
  } catch (e) {
    return backendFailed("save version", isBackendError(e) ? e : null);
  }
}
