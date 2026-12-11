/** Where to go after sign-in when `next` is missing or not safe. */
export const DEFAULT_NEXT = "/houses";

/** Control characters (tab, newline, CR, ...) and backslashes: browsers drop or rewrite them in URLs. */
const UNSAFE = /[\u0000-\u001f\u007f\\]/;

/**
 * The page to open after sign-in: `next` only when it is a path on this
 * site (`origin`), returned as path + query + hash; otherwise "/houses".
 * Refuses anything a browser or router could turn into another host, such
 * as "//host", "/\host", "/<tab>/host", "https://other" and their
 * percent-encoded forms.
 */
export function safeNext(next: string | null | undefined, origin: string): string {
  if (typeof next !== "string" || !next.startsWith("/")) return DEFAULT_NEXT;
  if (UNSAFE.test(next)) return DEFAULT_NEXT;
  let decoded: string;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return DEFAULT_NEXT;
  }
  if (UNSAFE.test(decoded) || decoded.startsWith("//")) return DEFAULT_NEXT;
  let url: URL;
  let base: URL;
  try {
    base = new URL(origin);
    url = new URL(next, base.origin);
  } catch {
    return DEFAULT_NEXT;
  }
  if (url.origin !== base.origin) return DEFAULT_NEXT;
  const path = url.pathname + url.search + url.hash;
  // "/.//host" resolves to the path "//host", which a router reads as another host.
  if (path.startsWith("//") || decodeURIComponent(url.pathname).startsWith("//")) return DEFAULT_NEXT;
  return path;
}
