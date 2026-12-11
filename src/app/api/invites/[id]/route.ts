import { adminBackend } from "@/lib/server/admin";
import { guardHouse } from "@/lib/server/guard";
import { isBackendError } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, unavailable } from "@/lib/server/http";
import { INVITE_COLUMNS, toInviteSummary } from "@/lib/server/invites";
import { uuidOf } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/**
 * Switches a link off. Relatives who joined through it can no longer open
 * the house; the link shows "this link was switched off". Owner only.
 */
export async function DELETE(request: Request, { params }: Context) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const inviteId = uuidOf((await params).id);
  if (!inviteId) return fail(404, "We could not find this link.");
  const admin = adminBackend();
  if (!admin) return unavailable();
  try {
    const found = await admin.from("invites").select("house_id, revoked_at").eq("id", inviteId).maybeSingle();
    if (found.error) return backendFailed("find invite", found.error);
    if (!found.data) return fail(404, "We could not find this link.");
    const guard = await guardHouse(request, found.data.house_id, "invite.revoke");
    if (!guard.ok) return guard.response;
    const updated = await admin.from("invites")
      .update({ revoked_at: found.data.revoked_at ?? new Date().toISOString() })
      .eq("id", inviteId)
      .select(INVITE_COLUMNS)
      .single();
    if (updated.error) return backendFailed("revoke invite", updated.error);
    return json({ invite: toInviteSummary(updated.data) });
  } catch (e) {
    return backendFailed("revoke invite", isBackendError(e) ? e : null);
  }
}
