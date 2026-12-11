/**
 * Pure helpers for reading requests: a body read with a running byte limit
 * (never trusting Content-Length), and the Origin rule. No Next.js and no
 * server-only import, so they are tested on Node's test runner.
 */

export type LimitedBody = { ok: true; bytes: Uint8Array } | { ok: false; reason: "too_large" | "unreadable" };

/**
 * Reads a body stream up to `limit` bytes. Stops reading (and cancels the
 * stream) as soon as more arrive, whatever Content-Length said.
 */
export async function readLimited(body: ReadableStream<Uint8Array> | null, limit: number): Promise<LimitedBody> {
  if (!body) return { ok: true, bytes: new Uint8Array(0) };
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, reason: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "unreadable" };
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return { ok: true, bytes };
}

/** The entries of a comma-separated APP_ORIGINS value, as origins ("https://host[:port]"). */
export function parseAppOrigins(value: string | undefined): string[] {
  if (!value) return [];
  return value.split(",").flatMap((entry) => {
    const trimmed = entry.trim();
    if (!trimmed) return [];
    try {
      const url = new URL(trimmed);
      return url.protocol === "https:" || url.protocol === "http:" ? [url.origin] : [];
    } catch {
      return [];
    }
  });
}

/**
 * May a state-changing request with this Origin go on? Yes when it is one of
 * `appOrigins` (the deployed app's public origins, for proxies that change
 * the Host header), or when its host is the host the request was sent to.
 */
export function originAllowed(origin: string | null, requestHost: string | null, appOrigins: string[]): boolean {
  if (!origin) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (appOrigins.includes(parsed.origin)) return true;
  return requestHost !== null && parsed.host === requestHost;
}
