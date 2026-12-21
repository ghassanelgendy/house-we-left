import { NextResponse } from "next/server";

/**
 * Session cookie refresh now happens inside `src/lib/server/caller.ts` during
 * the route handler's single auth check, avoiding a duplicate network round-trip
 * on every API call and eliminating blocking auth waits on page navigations.
 */
export function proxy() {
  return NextResponse.next();
}

export const config = {
  matcher: ["/__noop__"],
};
