import { allowedMediaType } from "@/lib/media/mediaTypes";
import { guardHouse } from "@/lib/server/guard";
import { isBackendError } from "@/lib/server/houses";
import { backendFailed, fail } from "@/lib/server/http";
import { getMedia } from "@/lib/server/media";
import { parseMediaKey } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ key: string[] }> };

/**
 * Headers on every media answer. The file is never a document of this site:
 * a sandboxing CSP with nothing allowed, no type sniffing, and private
 * caching that revalidates (so a deleted or revoked file is not shown from
 * cache).
 */
const COMMON: Record<string, string> = {
  "accept-ranges": "bytes",
  "cache-control": "private, no-cache",
  "content-security-policy": "default-src 'none'; sandbox",
  "x-content-type-options": "nosniff",
  "cross-origin-resource-policy": "same-origin",
  vary: "Cookie",
};

/**
 * Streams a photo or recording of one of the house's pins to a member of the
 * house, with Range support (iPhone audio needs it). No presigned URLs. Only
 * a type on the allow-list is shown inline; anything else is a download of
 * application/octet-stream.
 */
export async function GET(request: Request, context: Context) {
  const response = await serve(request, context);
  // Error answers too: nothing served from this path may run as a page.
  response.headers.set("content-security-policy", COMMON["content-security-policy"] as string);
  response.headers.set("x-content-type-options", "nosniff");
  return response;
}

async function serve(request: Request, { params }: Context): Promise<Response> {
  const parsed = parseMediaKey((await params).key.join("/"));
  if (!parsed) return fail(404, "We could not find this file.");
  try {
    const guard = await guardHouse(request, parsed.houseId, "media.read");
    if (!guard.ok) return guard.response;
    const { admin, facts } = guard.value;
    const pin = await admin.from("pins").select("media_type, media_store")
      .eq("house_id", facts.id).eq("media_key", parsed.key).maybeSingle();
    if (pin.error) return backendFailed("find media", pin.error);
    if (!pin.data) return fail(404, "We could not find this file.");
    const store = pin.data.media_store === "s3" ? "s3" : "table";
    const object = await getMedia(admin, parsed.key, store, request.headers.get("range"));
    if (object === null) return fail(404, "We could not find this file.");
    if ("unsatisfiable" in object) {
      return new Response(null, { status: 416, headers: { ...COMMON, "content-range": `bytes */${object.size}` } });
    }
    const type = allowedMediaType(pin.data.media_type ?? "");
    const { range, size } = object;
    const headers: Record<string, string> = {
      ...COMMON,
      "content-type": type ?? "application/octet-stream",
      "content-disposition": type ? "inline" : "attachment",
      "content-length": String(range ? range.end - range.start + 1 : size),
    };
    if (range) headers["content-range"] = `bytes ${range.start}-${range.end}/${size}`;
    const body: BodyInit = object.body instanceof Uint8Array ? new Blob([object.body as Uint8Array<ArrayBuffer>]) : object.body;
    return new Response(body, { status: range ? 206 : 200, headers });
  } catch (e) {
    return backendFailed("read media", isBackendError(e) ? e : null);
  }
}
