import "server-only";
import { MAX_JSON_BYTES } from "./validate.ts";

/**
 * Small helpers every route handler shares: JSON answers with a plain-English
 * `error`, the Origin check on state-changing requests, and a bounded JSON
 * body reader. Nothing here ever sends a stack trace.
 */

const NO_STORE = { "cache-control": "no-store" };

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

export function fail(status: number, error: string, extra: Record<string, unknown> = {}): Response {
  return json({ error, ...extra }, status);
}

export const UNAVAILABLE = "We can't reach your saved houses right now. Please try again in a moment.";

/** The backend is not configured or did not answer. */
export function unavailable(): Response {
  return fail(503, UNAVAILABLE);
}

/** Logs a backend error by code only (no rows, no secrets) and answers 503. */
export function backendFailed(where: string, error: unknown): Response {
  const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "unknown";
  console.error(`[api] ${where} failed: ${code}`);
  return unavailable();
}

/** The host the browser used, behind any proxy. */
function requestHost(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("host");
}

/**
 * State-changing requests must come from this site's own pages: the Origin
 * header has to name the host the request was sent to. Returns an error
 * response, or null when the request may go on.
 */
export function checkOrigin(request: Request): Response | null {
  const origin = request.headers.get("origin");
  const host = requestHost(request);
  if (!origin || !host) return fail(403, "This request did not come from the app's own pages.");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return fail(403, "This request did not come from the app's own pages.");
  }
  return originHost === host ? null : fail(403, "This request did not come from the app's own pages.");
}

/** True when the page was served over https (directly or behind a proxy). */
export function isHttps(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return new URL(request.url).protocol === "https:";
}

/** The origin the browser used, for links handed back to it. */
export function publicOrigin(request: Request): string {
  const host = requestHost(request) ?? new URL(request.url).host;
  return `${isHttps(request) ? "https" : "http"}://${host}`;
}

/** Reads a JSON body of at most MAX_JSON_BYTES. */
export async function readJson(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_JSON_BYTES) return { ok: false, response: fail(413, "The request is too large.") };
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, response: fail(400, "The request could not be read.") };
  }
  if (text.length > MAX_JSON_BYTES) return { ok: false, response: fail(413, "The request is too large.") };
  try {
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: fail(400, "The request is not valid JSON.") };
  }
}
