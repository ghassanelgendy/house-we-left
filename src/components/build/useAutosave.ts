"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ErrorCode } from "@/lib/errorCodes";
import type { Plan } from "@/lib/plan/types";
import { errorReason } from "@/lib/store/cloudStore";
import type { HouseStore } from "@/lib/store/types";

export type SaveStatus = "saved" | "saving" | "error";

const SAVE_DELAY_MS = 600;

/** The newest plan not yet written, with the store and house it belongs to. */
interface Pending { store: HouseStore; houseId: string; plan: Plan }

/**
 * Writes the newest plan of the current member a moment after the last
 * change, and at once when the page is hidden or left, through whichever
 * store keeps the house. The status covers the title as well.
 */
export function useAutosave() {
  const [status, setStatus] = useState<SaveStatus>("saved");
  /** Why the last save failed, as an API code; null after a good save. */
  const [reason, setReason] = useState<ErrorCode | null>(null);
  const pending = useRef<Pending | null>(null);
  const timer = useRef<number | null>(null);
  const askedToPersist = useRef(false);
  /** True while a write is on its way. */
  const writing = useRef(false);

  const flush = useCallback(async () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    writing.current = true;
    try {
      await next.store.saveVersion(next.houseId, next.plan, "manual");
      if (pending.current === null) setStatus("saved");
      setReason(null);
      if (!askedToPersist.current && next.store.mode === "local") {
        askedToPersist.current = true;
        // Asks the browser not to clear this site's data when it runs short of space.
        void navigator.storage?.persist?.().catch(() => false);
      }
    } catch (e) {
      // Kept for the next try, unless a newer plan has arrived meanwhile.
      pending.current ??= next;
      setReason(errorReason(e));
      setStatus("error");
    } finally {
      writing.current = false;
    }
  }, []);

  const change = useCallback((store: HouseStore, houseId: string, plan: Plan) => {
    pending.current = { store, houseId, plan };
    setStatus("saving");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
  }, [flush]);

  /* Nothing waits for the timer when the page is being put away or left. */
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onLeave = () => void flush();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onLeave);
      void flush();
    };
  }, [flush]);

  /** True while a change is waiting to be written or being written. */
  const isPending = useCallback(() => pending.current !== null || writing.current, []);
  return { status, reason, setStatus, change, flush, isPending };
}

export type Autosave = ReturnType<typeof useAutosave>;
