"use client";

import { useCallback, useEffect, useState } from "react";
import { backend } from "./backend.ts";

export type SessionStatus = "loading" | "signed-out" | "signed-in" | "unavailable";

export interface SessionUser {
  id: string;
  email: string | null;
  name: string | null;
}

export interface SessionState {
  status: SessionStatus;
  user: SessionUser | null;
  /** Signs out and moves to "signed-out". */
  signOut: () => Promise<void>;
  /** Reads the session again (after a sign-in on the same page, or a retry). */
  refresh: () => void;
}

const CACHE_TTL_MS = 30_000;
let cached: { status: "signed-in" | "signed-out"; user: SessionUser | null; at: number } | null = null;

function freshCache() {
  if (typeof window === "undefined" || !cached) return null;
  if (Date.now() - cached.at > CACHE_TTL_MS) {
    cached = null;
    return null;
  }
  return cached;
}

/** Seeds the client session cache right after sign-in or sign-out so the next screen skips a redundant auth round-trip. */
export function primeSession(user: SessionUser | null): void {
  if (typeof window === "undefined") return;
  cached = { status: user ? "signed-in" : "signed-out", user, at: Date.now() };
}

/**
 * Who is signed in, from the backend client. "unavailable" means the app was
 * built without a backend, or the backend could not be reached (status 0).
 */
export function useSession(): SessionState {
  const initial = freshCache();
  const [status, setStatus] = useState<SessionStatus>(initial ? initial.status : "loading");
  const [user, setUser] = useState<SessionUser | null>(initial ? initial.user : null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    const hit = attempt === 0 ? freshCache() : null;
    if (hit) {
      return () => {
        live = false;
      };
    }
    const client = backend();
    if (!client) {
      queueMicrotask(() => {
        if (live) setStatus("unavailable");
      });
      return () => {
        live = false;
      };
    }
    client.auth.getSession().then(
      ({ data, error }) => {
        if (!live) return;
        if (error && (error.status === 0 || (error.status ?? 0) >= 500)) {
          setUser(null);
          setStatus("unavailable");
          return;
        }
        const u = data?.session?.user;
        const nextUser = u ? { id: u.id, email: u.email ?? null, name: u.name ?? null } : null;
        primeSession(nextUser);
        setUser(nextUser);
        setStatus(nextUser ? "signed-in" : "signed-out");
      },
      () => {
        if (live) setStatus("unavailable");
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  const signOut = useCallback(async () => {
    const client = backend();
    if (client) await client.auth.signOut().catch(() => undefined);
    primeSession(null);
    setUser(null);
    setStatus("signed-out");
  }, []);

  const refresh = useCallback(() => {
    cached = null;
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  return { status, user, signOut, refresh };
}
