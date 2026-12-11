import "server-only";
import { ERROR_CODES, codeForHttpStatus } from "../errorCodes.ts";
import type { ErrorCode } from "../errorCodes.ts";
import { runtimeEnv } from "./env.ts";
import { originAllowed, parseAppOrigins, readLimited } from "./request.ts";
import { MAX_JSON_BYTES } from "./validate.ts";

/**
 * Small helpers every route handler shares: JSON answers with a plain-English
 * `error` and a stable `code`, the Origin check on state-changing requests,
 * and bounded body readers. Nothing here ever sends a stack trace.
 */

/** Every `code` a JSON error may carry (the same list as src/lib/errorCodes.ts, which the UI imports). */
export { ERROR_CODES };
export type { ErrorCode };

const NO_STORE = { "cache-control": "no-store" };

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

/**
 * A JSON error: `{ error, code, ...extra }`. The code comes from the status
 * unless `extra.code` names a more specific one.
 */
export function fail(status: number, error: string, extra: { code?: ErrorCode } & Record<string, unknown> = {}): Response {
  return json({ error, ...extra, code: extra.code ?? codeForHttpStatus(status) }, status);
}

export const UNAVAILABLE = "We can't reach your saved houses right now. Please try again in a moment.";
export const TOO_LARGE = "This is too large to save.";

/** The backend is not configured or did not answer. */
export function unavailable(): Response {
  return fail(503, UNAVAILABLE, { code: "unavailable" });
}

/** A backend error's code (or an AWS SDK error's name): never its message, rows or secrets. */
function codeOf(error: unknown): string {
  if (typeof error !== "object" || error === null) return "unknown";
  if ("code" in error && error.code) return String(error.code);
  if ("name" in error && error.name) return String(error.name);
  return "unknown";
}

/**
 * Logs a backend error by code only (no rows, no secrets) and answers 503,
 * or 413 when Postgres refused the row for a check (23514): every check the
 * app does not already make itself is a size cap.
 */
export function backendFailed(where: string, error: unknown): Response {
  const code = codeOf(error);
  console.error(`[api] ${where} failed: ${code}`);
  if (code === "23514") return fail(413, TOO_LARGE, { code: "too_large" });
  return unavailable();
}

/** Logs a failure that the route goes on after (a leftover file), by code only. */
export function logFailure(where: string, error: unknown): void {
  console.error(`[api] ${where} failed: ${codeOf(error)}`);
}

/** The host the browser used, behind any proxy. */
function requestHost(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("host");
}

/**
 * State-changing requests must come from this site's own pages: the Origin
 * header has to be one of APP_ORIGINS (comma-separated, for a proxy such as
 * CloudFront that hands the app another Host), the AMPLIFY_APP_URL a
 * deployment sets itself (production and custom environments only, not
 * preview), or name the host the request was sent to. Returns an error
 * response, or null when the request may go on.
 */
export function checkOrigin(request: Request): Response | null {
  const appOrigins = parseAppOrigins([runtimeEnv("APP_ORIGINS"), runtimeEnv("AMPLIFY_APP_URL")].filter(Boolean).join(","));
  const allowed = originAllowed(request.headers.get("origin"), requestHost(request), appOrigins);
  return allowed ? null : fail(403, "This request did not come from the app's own pages.");
}

/** True when the page was served over https (directly or behind a proxy). */
export function isHttps(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return new URL(request.url).protocol === "https:";
}

/** Cookies get `Secure` in production, and whenever the request came over https. */
export function secureCookies(request: Request): boolean {
  return process.env.NODE_ENV === "production" || isHttps(request);
}

/** The origin the browser used, for links handed back to it. */
export function publicOrigin(request: Request): string {
  const host = requestHost(request) ?? new URL(request.url).host;
  return `${isHttps(request) ? "https" : "http"}://${host}`;
}

type Read<T> = { ok: true; body: T } | { ok: false; response: Response };

/** The body's bytes, read with a running limit (Content-Length is not trusted). */
export async function readBytes(request: Request, limit: number, tooLarge = "The request is too large."): Promise<Read<Uint8Array>> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > limit) return { ok: false, response: fail(413, tooLarge) };
  const got = await readLimited(request.body, limit);
  if (!got.ok) {
    return {
      ok: false,
      response: got.reason === "too_large" ? fail(413, tooLarge) : fail(400, "The request could not be read."),
    };
  }
  return { ok: true, body: got.bytes };
}

/** Reads a JSON body of at most MAX_JSON_BYTES. */
export async function readJson(request: Request): Promise<Read<unknown>> {
  const read = await readBytes(request, MAX_JSON_BYTES);
  if (!read.ok) return read;
  try {
    return { ok: true, body: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(read.body)) as unknown };
  } catch {
    return { ok: false, response: fail(400, "The request is not valid JSON.") };
  }
}

/** Reads a multipart form of at most `limit` bytes: buffered with the limit, then parsed. */
export async function readForm(request: Request, limit: number, tooLarge: string): Promise<Read<FormData>> {
  const read = await readBytes(request, limit, tooLarge);
  if (!read.ok) return read;
  try {
    const headers = { "content-type": request.headers.get("content-type") ?? "" };
    const body = read.body as Uint8Array<ArrayBuffer>;
    return { ok: true, body: await new Response(body, { headers }).formData() };
  } catch {
    return { ok: false, response: fail(400, "The upload could not be read. Please try again.") };
  }
}
