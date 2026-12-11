import { adminBackend } from "@/lib/server/admin";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * One real database query. An outside monitor calls this daily so the free
 * plan sees the backend in use; it also tells the owner when it is paused.
 */
export async function GET() {
  const admin = adminBackend();
  if (!admin) return json({ ok: false, error: "No backend is configured for this build." }, 503);
  try {
    const { error } = await admin.from("houses").select("id").limit(1);
    if (error) {
      console.error(`[api] health failed: ${error.code ?? "unknown"}`);
      return json({ ok: false, error: "The database did not answer." }, 503);
    }
    return json({ ok: true });
  } catch {
    return json({ ok: false, error: "The database did not answer." }, 503);
  }
}
