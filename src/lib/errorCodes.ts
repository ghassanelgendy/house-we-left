/**
 * Stable codes every JSON error from the app's /api routes carries next to
 * its plain-English `error`, so screens can show their own translated text.
 * Client-safe: no server imports. src/lib/server/http.ts re-exports these.
 */
export const ERROR_CODES = [
  "signed_out",
  "forbidden",
  "removed",
  "not_found",
  "invalid",
  "conflict",
  "name_taken",
  "too_large",
  "bad_type",
  "rate_limited",
  "link_missing",
  "link_revoked",
  "link_expired",
  "link_full",
  "unavailable",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** The code a status gets when a route names no more specific one. */
export function codeForHttpStatus(status: number): ErrorCode {
  switch (status) {
    case 400: return "invalid";
    case 401: return "signed_out";
    case 403: return "forbidden";
    case 404: return "not_found";
    case 409: return "conflict";
    case 413: return "too_large";
    case 415: return "bad_type";
    case 429: return "rate_limited";
    default: return status >= 500 ? "unavailable" : "invalid";
  }
}

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && (ERROR_CODES as readonly string[]).includes(value);
}
