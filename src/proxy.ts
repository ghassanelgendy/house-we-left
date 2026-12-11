import { createServerAuth } from "@aws-amplifygen3/auth-js/server";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { runtimeEnv, timedFetch } from "@/lib/server/env";

/**
 * Keeps the sign-in session alive for route handlers: reading the session
 * may extend it, and the refreshed cookie is written back here (a server
 * component cannot set cookies). Next.js 16 calls this file "proxy" (it was
 * "middleware" before); it runs on Node.js.
 */

/** A slow backend must not hold the request: give up after this long. */
const READ_TIMEOUT_MS = 3000;

export async function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const url = runtimeEnv("AMPLIFY_BACKEND_URL");
  const publishableKey = runtimeEnv("AMPLIFY_BACKEND_PUBLISHABLE_KEY");
  // Nothing to refresh without a backend or without any session cookie.
  if (!url || !publishableKey || !/session/.test(request.headers.get("cookie") ?? "")) return response;
  try {
    const auth = createServerAuth({
      baseUrl: `${url}/auth`,
      publishableKey,
      cookies: request.cookies,
      fetch: timedFetch(READ_TIMEOUT_MS),
      setCookies: (cookies) => {
        for (const c of cookies) response.cookies.set(c.name, c.value, c.options);
      },
    });
    await Promise.race([
      auth.getSession(),
      new Promise((resolve) => setTimeout(resolve, READ_TIMEOUT_MS)),
    ]);
  } catch {
    // A failed refresh leaves the request as it was; the route answers 401 if it must.
  }
  return response;
}

export const config = {
  matcher: ["/api/houses/:path*", "/api/invites/:path*", "/api/media/:path*", "/houses", "/h/:path*", "/sign-in"],
};
