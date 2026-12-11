import { MAGIC_BYTES } from "@/lib/media/mediaTypes";
import { guardHouse } from "@/lib/server/guard";
import { isBackendError, toPin, touchHouse } from "@/lib/server/houses";
import { backendFailed, checkOrigin, fail, json, logFailure, readForm, readJson } from "@/lib/server/http";
import {
  MAX_HOUSE_MEDIA_BYTES, MAX_MEDIA_BYTES, deleteMedia, newMediaKey, putMedia, releaseHouseMedia, reserveHouseMedia,
} from "@/lib/server/media";
import type { MediaStore } from "@/lib/server/media";
import { checkPinMedia, parsePin } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Room for the form's own fields around a file of the largest size. */
const MAX_FORM_BYTES = MAX_MEDIA_BYTES + 64 * 1024;

type Body = { pin: unknown; file: Blob | null };

async function readBody(request: Request): Promise<{ ok: true; body: Body } | { ok: false; response: Response }> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data")) {
    const read = await readJson(request);
    return read.ok ? { ok: true, body: { pin: read.body, file: null } } : read;
  }
  // Buffered with a running limit, then parsed: Content-Length is not trusted.
  const read = await readForm(request, MAX_FORM_BYTES, "The file is larger than 4 MB.");
  if (!read.ok) return read;
  const form = read.body;
  const rawPin = form.get("pin");
  const file = form.get("file");
  if (typeof rawPin !== "string") return { ok: false, response: fail(400, 'The upload needs a "pin" field.') };
  let pin: unknown;
  try {
    pin = JSON.parse(rawPin);
  } catch {
    return { ok: false, response: fail(400, 'The "pin" field is not valid JSON.') };
  }
  return { ok: true, body: { pin, file: file instanceof Blob ? file : null } };
}

/**
 * Adds a pin by the caller, with its photo or recording. A pin id made by the
 * client makes a retry safe: the same id answers with the pin already saved.
 */
export async function POST(request: Request, { params }: Context) {
  const refused = checkOrigin(request);
  if (refused) return refused;
  const { id } = await params;
  const read = await readBody(request);
  if (!read.ok) return read.response;
  const parsed = parsePin(read.body.pin);
  if (!parsed.ok) return fail(parsed.status, parsed.error);
  const pin = parsed.value;
  const file = read.body.file;
  const head = file ? new Uint8Array(await file.slice(0, MAGIC_BYTES).arrayBuffer()) : new Uint8Array(0);
  const media = checkPinMedia(pin, file ? { type: file.type, size: file.size, head } : null);
  if (!media.ok) return fail(media.status, media.error);

  try {
    const guard = await guardHouse(request, id, "pin.add", (house, memberId) => ({
      kind: "pin", house, authorId: pin.memberId ?? memberId ?? "",
    }));
    if (!guard.ok) return guard.response;
    const { admin, facts, memberId } = guard.value;

    if (pin.id) {
      const existing = await admin.from("pins").select("*").eq("id", pin.id).maybeSingle();
      if (existing.error) return backendFailed("find pin", existing.error);
      if (existing.data) {
        return existing.data.house_id === facts.id && existing.data.member_id === memberId
          ? json({ pin: toPin(existing.data) })
          : fail(409, "A different memory already uses this id.");
      }
    }

    let mediaKey: string | null = null;
    let mediaBytes: number | null = null;
    let mediaStore: MediaStore | null = null;
    if (file && media.value) {
      // Counted first, in one statement: two uploads at once cannot both pass the cap.
      if (!(await reserveHouseMedia(admin, facts.id, file.size))) {
        return fail(413, `This house has no room left for more photos and recordings (${MAX_HOUSE_MEDIA_BYTES / 1024 / 1024} MB).`);
      }
      mediaKey = newMediaKey(facts.id);
      mediaBytes = file.size;
      try {
        mediaStore = await putMedia(admin, facts.id, mediaKey, new Uint8Array(await file.arrayBuffer()), media.value);
      } catch (e) {
        // Nothing was kept (putMedia removes its own parts), so the bytes go back.
        await releaseHouseMedia(admin, facts.id, file.size);
        return backendFailed("store media", isBackendError(e) ? e : null);
      }
    }

    const row = {
      ...(pin.id ? { id: pin.id } : {}),
      ...(pin.createdAt ? { created_at: pin.createdAt } : {}),
      house_id: facts.id,
      member_id: memberId,
      room_key: pin.roomKey,
      u: pin.u,
      v: pin.v,
      kind: pin.kind,
      body: pin.text,
      media_key: mediaKey,
      media_type: media.value,
      media_bytes: mediaBytes,
      media_store: mediaStore,
      duration_sec: pin.durationSec,
      consent: pin.consent,
    };
    const inserted = await admin.from("pins").insert(row).select("*").single();
    if (inserted.error) {
      if (mediaKey && mediaStore && mediaBytes) {
        try {
          await deleteMedia(admin, [mediaKey], mediaStore);
          await releaseHouseMedia(admin, facts.id, mediaBytes);
        } catch (e) {
          // The file stays, unreachable, and keeps counting against the house's cap.
          logFailure("delete media after failed pin", e);
        }
      }
      return backendFailed("add pin", inserted.error);
    }
    await touchHouse(admin, facts.id);
    return json({ pin: toPin(inserted.data) }, 201);
  } catch (e) {
    return backendFailed("add pin", isBackendError(e) ? e : null);
  }
}
