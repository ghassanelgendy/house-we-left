import { errorText } from "@/lib/i18n";
import type { Locale } from "@/lib/plan/types";
import { UPLOAD_TIMEOUT_MS, errorReason } from "@/lib/store/cloudStore";
import { getStore } from "@/lib/store";
import { cloudPinId, moveToCloud, newMoveState, verifyMove } from "@/lib/store/moveToCloud";
import type { MoveState } from "@/lib/store/moveToCloud";
import { StoreError } from "@/lib/store/types";
import { translate } from "@/lib/i18n";

/**
 * Saving houses kept in this browser into the signed-in account, without
 * asking. One run at a time for the whole page, so two screens that both
 * notice a local house never move it twice.
 */

const MOVE_KEY = (id: string) => `hwl.move.${id}`;

function readMoveState(id: string): MoveState {
  try {
    const raw = window.localStorage.getItem(MOVE_KEY(id));
    if (raw) {
      const parsed = JSON.parse(raw) as MoveState;
      if (parsed.houseId === id && Array.isArray(parsed.pinsDone)) return parsed;
    }
  } catch { /* a damaged state starts again; every step is "insert if absent" */ }
  return newMoveState(id);
}

function writeMoveState(state: MoveState | null, id: string): void {
  try {
    if (state) window.localStorage.setItem(MOVE_KEY(id), JSON.stringify(state));
    else window.localStorage.removeItem(MOVE_KEY(id));
  } catch { /* storage off: the move still works, it just cannot resume */ }
}

/** What happened to one house. `cloudId` is set when it is now in the account and gone from this browser. */
export interface MoveOutcome {
  id: string;
  title: string;
  notes: string[];
  /** The house's id in the account when the move is complete (the local copy removed or kept only for files). */
  cloudId: string | null;
  /** True when the house is fully in the account and the local copy was removed. */
  done: boolean;
}

/** Moves one local house into the account and checks that it arrived. Never throws. */
export async function moveLocalHouse(id: string, title: string, locale: Locale): Promise<MoveOutcome> {
  const t = (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars);
  const notes: string[] = [];
  const store = getStore("local");
  try {
    const house = await store.getHouse(id);
    if (!house) return { id, title, notes, cloudId: null, done: false };
    // Null only when the file is confirmed gone; any other failure (storage
    // offline or blocked, a stalled read) throws, so this house is kept.
    const readMedia = async (houseId: string, key: string): Promise<Blob | null> => {
      let url: string;
      try {
        url = await store.mediaUrl(houseId, key);
      } catch (e) {
        if (e instanceof StoreError && e.code === "not_found") return null;
        throw e;
      }
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) });
        if (!response.ok) throw new Error(`status ${response.status}`);
        return await response.blob();
      } catch {
        throw new StoreError("offline", "A photo or recording in this browser could not be read.");
      }
    };
    const state = readMoveState(house.id);
    let result: Awaited<ReturnType<typeof moveToCloud>>;
    try {
      result = await moveToCloud(house, { fetch: (url, init) => fetch(url, init), readMedia }, state);
    } finally {
      writeMoveState(state, house.id);
    }
    // Every pin that was moved must be in the account, by id; and none may have been left out.
    const moved = house.pins.filter((p) => !result.notMoved.includes(p.id)).map((p) => cloudPinId(state, p.id));
    const check = await verifyMove(result.cloudId, moved, { fetch: (url, init) => fetch(url, init) });
    const left = result.notMoved.length + check.missing.length;
    if (check.readBack && left === 0 && result.fileRefused.length > 0) {
      // The server would not take some files, which are still here: keep this copy so they are not lost.
      notes.push(t("account.moveFilesKept", { title, n: result.fileRefused.length }));
      return { id, title, notes, cloudId: result.cloudId, done: false };
    }
    if (check.readBack && left === 0) {
      let removed = true;
      try {
        await store.deleteHouse(house.id);
      } catch {
        // The house is in the account; only the clean-up here failed. Say so, not "not saved".
        removed = false;
      }
      if (removed) writeMoveState(null, house.id);
      notes.push(t(removed ? "account.moved" : "account.movedNotRemoved", { title }));
      if (result.textOnly.length > 0) notes.push(t("account.movedTextOnly", { title, n: result.textOnly.length }));
      return { id, title, notes, cloudId: result.cloudId, done: removed };
    }
    notes.push(check.readBack ? t("account.moveSome", { title, n: left }) : t("account.moveKept", { title }));
    return { id, title, notes, cloudId: null, done: false };
  } catch (e) {
    // The reader's own sentence for the API's code; never the server's English.
    notes.push(t("account.moveFailed", { title, reason: errorText(locale, errorReason(e)) }));
    return { id, title, notes, cloudId: null, done: false };
  }
}

let running: Promise<unknown> | null = null;
/** Houses already tried in this page's life, so one that fails is not retried in a loop. */
const tried = new Set<string>();

/** Whether any of these houses has not been tried yet this visit. */
export function hasUntried(list: { id: string }[]): boolean {
  return list.some((h) => !tried.has(h.id));
}

/** Forgets which houses were tried (the "try again" button). */
export function forgetTried(): void {
  tried.clear();
}

/**
 * Moves every local house not yet tried this visit, one after another.
 * `only` limits it to some ids. Returns what happened to each; an empty list
 * when another run is already going (it will report for itself).
 */
export async function syncLocalHouses(
  locale: Locale,
  opts: { only?: { id: string; title: string }[]; onProgress?: (title: string) => void } = {},
): Promise<MoveOutcome[]> {
  if (running) return [];
  let list: { id: string; title: string }[];
  try {
    list = opts.only ?? (await getStore("local").listHouses());
  } catch {
    return [];
  }
  const todo = list.filter((h) => !tried.has(h.id));
  if (todo.length === 0) return [];
  const run = (async () => {
    const outcomes: MoveOutcome[] = [];
    for (const h of todo) {
      tried.add(h.id);
      opts.onProgress?.(h.title);
      outcomes.push(await moveLocalHouse(h.id, h.title, locale));
    }
    return outcomes;
  })();
  running = run;
  try {
    return await run;
  } finally {
    running = null;
  }
}
