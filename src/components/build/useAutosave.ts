"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ErrorCode } from "@/lib/errorCodes";
import type { Plan } from "@/lib/plan/types";
import { errorReason } from "@/lib/store/cloudStore";
import { createSaveQueue } from "@/lib/store/saveQueue";
import type { SaveQueue } from "@/lib/store/saveQueue";
import type { HouseStore } from "@/lib/store/types";

export type SaveStatus = "saved" | "saving" | "error";

const SAVE_DELAY_MS = 600;

/** The newest plan not yet written, with the store and house it belongs to. */
interface Pending { store: HouseStore; houseId: string; plan: Plan }

/**
 * The one status shown for plan and title together, truthfully: an error
 * in either wins, then a save on its way, then "saved".
 */
export function combinedStatus(plan: SaveStatus, title: SaveStatus): SaveStatus {
  if (plan === "error" || title === "error") return "error";
  if (plan === "saving" || title === "saving") return "saving";
  return "saved";
}

/**
 * Writes the newest plan of the current member a moment after the last
 * change, and at once when the page is hidden or left, through whichever
 * store keeps the house. One write at a time (src/lib/store/saveQueue.ts),
 * so an older write never lands after a newer one. The title has its own
 * status (reported by HouseTitle); `status` combines both, and `retry`
 * tries again whichever failed.
 */
export function useAutosave() {
  const [planStatus, setPlanStatus] = useState<SaveStatus>("saved");
  const [titleStatus, setTitleStatus] = useState<SaveStatus>("saved");
  const [touched, setTouched] = useState(false);
  /** Why the last plan save failed, as an API code; null after a good save. */
  const [planReason, setReason] = useState<ErrorCode | null>(null);
  /** Why the last rename failed. */
  const [titleReason, setTitleReason] = useState<ErrorCode | null>(null);
  const timer = useRef<number | null>(null);
  /** The last plan handed to the saver, per house: what the editor shows again when it comes back. */
  const latest = useRef(new Map<string, Plan>());
  /** Tries the failed rename again; set by HouseTitle. */
  const titleRetry = useRef<(() => void) | null>(null);
  const titleState = useRef<SaveStatus>("saved");

  /** Made once; it lives as long as the page (its state is not React state). */
  const [queue] = useState<SaveQueue<Pending>>(() => {
    let askedToPersist = false;
    return createSaveQueue<Pending>({
      write: async (next, { keepalive }) => {
        await next.store.saveVersion(next.houseId, next.plan, "manual", keepalive ? { keepalive } : undefined);
        if (!askedToPersist && next.store.mode === "local") {
          askedToPersist = true;
          // Asks the browser not to clear this site's data when it runs short of space.
          void navigator.storage?.persist?.().catch(() => false);
        }
      },
      onStatus: (status, error) => {
        setPlanStatus(status);
        if (status !== "saved") setTouched(true);
        if (status === "error") setReason(errorReason(error));
        else if (status === "saved") setReason(null);
      },
    });
  });

  const flush = useCallback((opts?: { keepalive?: boolean; urgent?: boolean }) => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    return queue.flush(opts);
  }, [queue]);

  const change = useCallback((store: HouseStore, houseId: string, plan: Plan) => {
    latest.current.set(houseId, plan);
    queue.set({ store, houseId, plan });
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
  }, [flush, queue]);

  /** True while a change is waiting to be written or being written. */
  const isPending = useCallback(() => queue.busy(), [queue]);

  /* Nothing waits for the timer when the page is being put away or left. */
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") void flush({ keepalive: true });
    };
    // keepalive: the request outlives the closing tab; urgent: do not wait behind a write on its way.
    const onLeave = () => void flush({ keepalive: true, urgent: true });
    // Asks before closing only while something is unsaved or failed.
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const unsaved = queue.busy() || titleState.current !== "saved";
      if (!unsaved) return;
      void flush({ keepalive: true });
      e.preventDefault();
      e.returnValue = "";
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("beforeunload", onBeforeUnload);
      void flush();
    };
  }, [flush, queue]);

  /** HouseTitle reports its own save here; `retry` is how a failed rename is tried again. */
  const reportTitle = useCallback((status: SaveStatus, retry?: () => void, error?: unknown) => {
    titleState.current = status;
    titleRetry.current = status === "error" ? retry ?? null : null;
    setTitleStatus(status);
    if (status !== "saved") setTouched(true);
    setTitleReason(status === "error" ? errorReason(error) : null);
  }, []);

  /** Tries again whatever failed: the plan, the title, or both. */
  const retry = useCallback(() => {
    if (queue.status() === "error") void flush();
    if (titleState.current === "error") titleRetry.current?.();
  }, [flush, queue]);

  /** The last plan handed to the saver for this house, if any (newer than any read that is on its way). */
  const lastPlan = useCallback((houseId: string) => latest.current.get(houseId), []);

  const status = combinedStatus(planStatus, titleStatus);
  const reason = planStatus === "error" ? planReason : titleStatus === "error" ? titleReason : null;
  return { status, planStatus, titleStatus, reason, touched, change, flush, retry, reportTitle, isPending, lastPlan };
}

export type Autosave = ReturnType<typeof useAutosave>;
