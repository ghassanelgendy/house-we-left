import { guardHouse } from "@/lib/server/guard";
import { isBackendError, toChat } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, readJson } from "@/lib/server/http";
import { bumpUsage } from "@/lib/server/usage";
import { MAX_ROOM_KEY, parseChat } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Lines one person may send in a day, across all houses. */
const PER_MEMBER_PER_DAY = 1000;
/** Lines returned at once. */
const PAGE = 100;

/** A timestamp as the database wrote it, microseconds and all. */
const DB_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

/**
 * The `after` cursor. A cursor the database itself wrote is used as it is:
 * cutting it to milliseconds made the line it came from "newer" than itself,
 * so every poll returned it again (the chat's duplicate pop-ups).
 */
function cursorOf(raw: string | null): string | null {
  if (!raw || Number.isNaN(Date.parse(raw))) return null;
  return DB_TIME.test(raw) ? raw : new Date(raw).toISOString();
}

/**
 * The lines of one room's chat, oldest first. `after` (an ISO time) asks only
 * for newer lines, which is how a screen that is open keeps up.
 */
export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  const url = new URL(request.url);
  // Without a room: the lines of every room, which is how a screen hears of a message in a chat it has not opened.
  const room = url.searchParams.get("room");
  if (room !== null && (room.length < 1 || room.length > MAX_ROOM_KEY)) return fail(400, "Say which room.");
  const afterRaw = url.searchParams.get("after");
  const after = cursorOf(afterRaw);
  try {
    const guard = await guardHouse(request, id, "chat.read");
    if (!guard.ok) return guard.response;
    const { admin, facts } = guard.value;
    let query = admin.from("room_messages").select("*").eq("house_id", facts.id);
    if (room !== null) query = query.eq("room_key", room);
    query = after
      ? query.gt("created_at", after).order("created_at", { ascending: true }).limit(PAGE)
      : query.order("created_at", { ascending: false }).limit(PAGE);
    const found = await query;
    if (found.error) return backendFailed("read chat", found.error);
    const rows = after ? found.data : [...found.data].reverse();
    return json({ messages: rows.map(toChat) });
  } catch (e) {
    return backendFailed("read chat", isBackendError(e) ? e : null);
  }
}

/** Adds one line by the caller. A client-made id makes a retry safe. */
export async function POST(request: Request, { params }: Context) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const { id } = await params;
  const read = await readJson(request);
  if (!read.ok) return read.response;
  const parsed = parseChat(read.body);
  if (!parsed.ok) return fail(parsed.status, parsed.error);
  const line = parsed.value;
  try {
    const guard = await guardHouse(request, id, "chat.send");
    if (!guard.ok) return guard.response;
    const { admin, facts, memberId } = guard.value;

    if (line.id) {
      const existing = await admin.from("room_messages").select("*").eq("id", line.id).maybeSingle();
      if (existing.error) return backendFailed("find chat line", existing.error);
      if (existing.data) {
        return existing.data.house_id === facts.id && existing.data.member_id === memberId
          ? json({ message: toChat(existing.data) })
          : fail(409, "A different message already uses this id.");
      }
    }
    if ((await bumpUsage(admin, `member:${memberId}`, "chat", PER_MEMBER_PER_DAY)) === null) {
      return fail(429, "That is a lot of messages for one day. Try again tomorrow.");
    }
    const inserted = await admin
      .from("room_messages")
      .insert({ ...(line.id ? { id: line.id } : {}), house_id: facts.id, member_id: memberId, room_key: line.roomKey, body: line.text })
      .select("*")
      .single();
    if (inserted.error) return backendFailed("send chat line", inserted.error);
    return json({ message: toChat(inserted.data) }, 201);
  } catch (e) {
    return backendFailed("send chat line", isBackendError(e) ? e : null);
  }
}
