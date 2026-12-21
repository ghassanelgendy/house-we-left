import { guardHouse } from "@/lib/server/guard";
import { isBackendError } from "@/lib/server/houses";
import { backendFailed, checkOrigin, json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** When each member of the house last looked at the chat: `{ reads: [{ memberId, readAt }] }`. */
export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  try {
    const guard = await guardHouse(request, id, "chat.read");
    if (!guard.ok) return guard.response;
    const { admin, facts } = guard.value;
    const found = await admin.from("chat_reads").select("member_id, last_read_at").eq("house_id", facts.id);
    if (found.error) return backendFailed("read chat reads", found.error);
    return json({ reads: found.data.map((r) => ({ memberId: r.member_id, readAt: r.last_read_at })) });
  } catch (e) {
    return backendFailed("read chat reads", isBackendError(e) ? e : null);
  }
}

/** Says the caller has now seen the chat up to this moment. */
export async function POST(request: Request, { params }: Context) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const { id } = await params;
  try {
    const guard = await guardHouse(request, id, "chat.read");
    if (!guard.ok) return guard.response;
    const { admin, facts, memberId } = guard.value;
    // The caller says how far it has shown the chat. Never later than now, never earlier than what is stored.
    const now = Date.now();
    let readAt = new Date(now).toISOString();
    const read = await readJson(request);
    const upTo = read.ok && read.body && typeof read.body === "object" ? (read.body as { upTo?: unknown }).upTo : undefined;
    if (typeof upTo === "string" && upTo.length <= 40 && !Number.isNaN(Date.parse(upTo)) && Date.parse(upTo) <= now) readAt = upTo;
    const before = await admin
      .from("chat_reads")
      .select("last_read_at")
      .eq("house_id", facts.id)
      .eq("member_id", memberId)
      .maybeSingle();
    if (before.error) return backendFailed("read chat read", before.error);
    if (before.data && Date.parse(before.data.last_read_at) >= Date.parse(readAt)) return json({ readAt: before.data.last_read_at });
    const saved = await admin
      .from("chat_reads")
      .upsert({ house_id: facts.id, member_id: memberId, last_read_at: readAt }, { onConflict: "house_id,member_id" });
    if (saved.error) return backendFailed("save chat read", saved.error);
    return json({ readAt });
  } catch (e) {
    return backendFailed("save chat read", isBackendError(e) ? e : null);
  }
}
