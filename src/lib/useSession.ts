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

/**
 * Who is signed in, from the backend client. "unavailable" means the app was
 * built without a backend, or the backend could not be reached (status 0).
 */
export function useSession(): SessionState {
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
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
        setUser(u ? { id: u.id, email: u.email ?? null, name: u.name ?? null } : null);
        setStatus(u ? "signed-in" : "signed-out");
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
    setUser(null);
    setStatus("signed-out");
  }, []);

  const refresh = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  return { status, user, signOut, refresh };
}
