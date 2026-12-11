/**
 * The scheduling behind autosave, with no React and no DOM: one write at a
 * time, always of the newest value. A value set while a write is on its way
 * waits, and is written as soon as that write ends, so an older write can
 * never land after a newer one and leave the screen saying "Saved" over
 * older work.
 */

export type QueueStatus = "saved" | "saving" | "error";

export interface FlushOptions {
  /**
   * The page is going away: send with `keepalive`, so the request outlives
   * the page. When `urgent`, the newest value is sent at once even while
   * another write is on its way (waiting for it would lose the value).
   */
  keepalive?: boolean;
  urgent?: boolean;
}

export interface SaveQueueDeps<T> {
  write: (value: T, opts: { keepalive: boolean }) => Promise<void>;
  /** Called on every change of status, with the error of a failed write. */
  onStatus?: (status: QueueStatus, error?: unknown) => void;
}

export interface SaveQueue<T> {
  /** A newer value to write; replaces any value not yet written. Does not write by itself. */
  set(value: T): void;
  /**
   * Writes what is waiting. Resolves when nothing waits and nothing is on its
   * way, or when a write failed (the value is kept for the next flush).
   */
  flush(opts?: FlushOptions): Promise<void>;
  /** A value waits or a write is on its way. */
  busy(): boolean;
  status(): QueueStatus;
  /** How many writes have started (for tests and diagnostics). */
  writes(): number;
}

export function createSaveQueue<T>(deps: SaveQueueDeps<T>): SaveQueue<T> {
  /** The newest value not yet handed to `write`; wrapped so any T (even null) can wait. */
  let waiting: { value: T } | null = null;
  /** The run that is writing now, if any. */
  let running: Promise<void> | null = null;
  let current: QueueStatus = "saved";
  let started = 0;
  /** Set when the run in progress should use keepalive for its next write. */
  let keepaliveNext = false;

  const setStatus = (status: QueueStatus, error?: unknown) => {
    current = status;
    deps.onStatus?.(status, error);
  };

  async function run(): Promise<void> {
    // Never finishes in the same step it starts, so `running` is set before it is cleared.
    await Promise.resolve();
    // Writes one value at a time until nothing newer is waiting.
    while (waiting) {
      const job = waiting;
      waiting = null;
      const keepalive = keepaliveNext;
      keepaliveNext = false;
      started += 1;
      try {
        await deps.write(job.value, { keepalive });
      } catch (e) {
        // Kept for the next try, unless a newer value arrived meanwhile.
        waiting ??= job;
        running = null;
        setStatus("error", e);
        return;
      }
    }
    // Cleared in the same step that found nothing waiting, so a value set
    // right after is never left behind a run that has already finished.
    running = null;
    setStatus("saved");
  }

  return {
    set(value) {
      waiting = { value };
      if (current !== "saving") setStatus("saving");
    },

    flush(opts = {}) {
      if (opts.keepalive) keepaliveNext = true;
      if (running) {
        if (opts.urgent && waiting) {
          // The page is closing: the newest value goes now, beside the write on its way.
          const job = waiting;
          waiting = null;
          started += 1;
          void deps.write(job.value, { keepalive: true }).catch((e: unknown) => {
            waiting ??= job;
            setStatus("error", e);
          });
        }
        // The run in progress picks up anything newer when its write ends.
        return running;
      }
      if (!waiting) return Promise.resolve();
      if (current !== "saving") setStatus("saving");
      running = run();
      return running;
    },

    busy: () => waiting !== null || running !== null,
    status: () => current,
    writes: () => started,
  };
}
