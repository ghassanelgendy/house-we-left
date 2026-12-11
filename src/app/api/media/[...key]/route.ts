import { guardHouse } from "@/lib/server/guard";
import { isBackendError } from "@/lib/server/houses";
import { backendFailed, fail } from "@/lib/server/http";
import { getMedia } from "@/lib/server/media";
import { parseMediaKey } from "@/lib/server/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ key: string[] }> };

/**
 * Streams a photo or recording to a member of its house, with Range support
 * (iPhone audio needs it) and private cache headers. No presigned URLs.
 */
export async function GET(request: Request, { params }: Context) {
  const parsed = parseMediaKey((await params).key.join("/"));
  if (!parsed) return fail(404, "We could not find this file.");
  try {
    const guard = await guardHouse(request, parsed.houseId, "media.read");
    if (!guard.ok) return guard.response;
    const object = await getMedia(guard.value.admin, parsed.key, request.headers.get("range"));
    if (object === null) return fail(404, "We could not find this file.");
    const common: Record<string, string> = {
      "accept-ranges": "bytes",
      "cache-control": "private, max-age=3600",
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
      vary: "Cookie",
    };
    if (object === "unsatisfiable") {
      return new Response(null, { status: 416, headers: { ...common, "content-range": "bytes */*" } });
    }
    const { range, size } = object;
    const headers: Record<string, string> = {
      ...common,
      "content-type": object.type,
      "content-length": String(range ? range.end - range.start + 1 : size),
    };
    if (range) headers["content-range"] = `bytes ${range.start}-${range.end}/${size}`;
    const body: BodyInit = object.body instanceof Uint8Array ? new Blob([object.body as Uint8Array<ArrayBuffer>]) : object.body;
    return new Response(body, { status: range ? 206 : 200, headers });
  } catch (e) {
    return backendFailed("read media", isBackendError(e) ? e : null);
  }
}
