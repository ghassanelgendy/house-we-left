import { adminBackend } from "@/lib/server/admin";
import { json } from "@/lib/server/http";
import { bucketReachable, mediaStorage } from "@/lib/server/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

/** The health check answers within this long, or says the backend did not answer. */
const HEALTH_TIMEOUT_MS = 7000;

/**
 * One real database query. An outside monitor calls this daily so the free
 * plan sees the backend in use; it also tells the owner when it is paused.
 * `media` says where new photos and recordings go; with a bucket configured
 * the bucket is checked too, and an unreachable bucket is a 503.
 */
export async function GET() {
  const media = mediaStorage();
  const admin = adminBackend();
  if (!admin) {
    return json({ ok: false, db: false, media, code: "unavailable", error: "No backend is configured for this server." }, 503);
  }
  const [db, bucket] = await Promise.all([
    (async () => {
      try {
        const { error } = await admin.from("houses").select("id").limit(1)
          .abortSignal(AbortSignal.timeout(HEALTH_TIMEOUT_MS));
        if (error) console.error(`[api] health failed: ${error.code || "timeout"}`);
        return !error;
      } catch {
        return false;
      }
    })(),
    bucketReachable(HEALTH_TIMEOUT_MS),
  ]);
  if (!db) {
    return json({ ok: false, db: false, media, code: "unavailable", error: "The database did not answer." }, 503);
  }
  if (bucket === false) {
    return json({
      ok: false, db: true, media, bucket: false, code: "unavailable",
      error: "The media bucket (BUCKET_NAME) did not answer.",
    }, 503);
  }
  return json({ ok: true, db: true, media, ...(bucket === null ? {} : { bucket: true }) });
}
