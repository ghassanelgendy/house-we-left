import "server-only";
import { createServerAuth } from "@aws-amplifygen3/auth-js/server";
import { cookies } from "next/headers";
import type { Admin } from "./admin.ts";
import { backendEnv } from "./admin.ts";
import type { Caller } from "./authorise.ts";
import { BACKEND_TIMEOUT_MS, timedFetch } from "./env.ts";
import { guestCookieName, parseGuestCookie, tokenMatches } from "./secrets.ts";

/** Reads one cookie from the request's Cookie header. */
export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) {
      const raw = part.slice(eq + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}

/**
 * The signed-in user's id, from the session cookie; null when signed out or
 * unreachable. Also writes back any session cookie the auth backend extends,
 * so routes do one auth round-trip instead of needing a separate proxy hop.
 */
async function signedInUser(request: Request): Promise<string | null> {
  const env = backendEnv();
  if (!env) return null;
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader || !/session/.test(cookieHeader)) return null;
  let jar: Awaited<ReturnType<typeof cookies>> | null = null;
  try {
    jar = await cookies();
  } catch {
    // Outside a Next.js request context.
  }
  try {
    const auth = createServerAuth({
      baseUrl: `${env.url}/auth`,
      publishableKey: env.publishableKey,
      cookies: cookieHeader,
      // A slow auth service must not hold the request until the platform's limit.
      fetch: timedFetch(BACKEND_TIMEOUT_MS),
      setCookies: jar
        ? (list) => {
            for (const c of list) {
              try {
                jar.set(c.name, c.value, c.options);
              } catch {
                // Read-only context: ignore.
              }
            }
          }
        : undefined,
    });
    const { data } = await auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * The guest of `houseId`, when the request carries that house's cookie and
 * its secret matches. `removed`: the cookie names a member who is no longer
 * in the house.
 */
async function guestOf(
  request: Request,
  admin: Admin,
  houseId: string,
): Promise<{ guest: Caller["guest"]; removed: boolean }> {
  const parsed = parseGuestCookie(readCookie(request, guestCookieName(houseId)));
  if (!parsed) return { guest: null, removed: false };
  const { data, error } = await admin
    .from("members")
    .select("id, guest_secret_hash")
    .eq("id", parsed.memberId)
    .eq("house_id", houseId)
    .maybeSingle();
  if (error) return { guest: null, removed: false };
  if (!data) return { guest: null, removed: true };
  return {
    guest: tokenMatches(parsed.secret, data.guest_secret_hash) ? { houseId, memberId: data.id } : null,
    removed: false,
  };
}

/**
 * Who is calling: the signed-in user (session cookie, checked with the
 * backend), and for a request about one house, a guest of that house (its
 * HttpOnly cookie, checked against the stored hash). Either may be null.
 */
export async function resolveCaller(request: Request, admin: Admin, houseId?: string): Promise<Caller> {
  const [userId, guest] = await Promise.all([
    signedInUser(request),
    houseId ? guestOf(request, admin, houseId) : Promise.resolve({ guest: null, removed: false }),
  ]);
  return { userId, guest: guest.guest, removedGuest: guest.removed };
}
