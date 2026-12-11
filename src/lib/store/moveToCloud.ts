import { translate } from "../i18n/index.ts";
import type { House, Pin } from "../plan/types.ts";
import { callApi, codeForStatus } from "./cloudStore.ts";
import type { FetchLike } from "./cloudStore.ts";
import { MAX_PIN_TEXT } from "./localStore.ts";
import { StoreError } from "./types.ts";

/**
 * Moves a house kept in this browser into the signed-in user's account by
 * replaying it: create the house (same ids), save the owner's version, then
 * add each pin with its file. Every step is "insert if absent" on the
 * server, so a move that stopped half way can be run again with the same
 * state object and carries on where it stopped.
 *
 * A pin whose file is gone from this browser (or that the server will not
 * take) is still moved, as words: its caption and a note that the photo or
 * recording was not on the device any more. An id the server already holds
 * for someone else (409) is replaced by a fresh one and remembered in the
 * state, so a retry uses the same new id.
 *
 * The local copy is not touched here. The caller removes it only when
 * `notMoved` is empty and `verifyMove` finds every moved pin in the account.
 */

export interface MoveState {
  /** The local house id. */
  houseId: string;
  created: boolean;
  versionSaved: boolean;
  /** Local ids of pins already in the account. */
  pinsDone: string[];
  /** The house's id in the account: the local id, unless that id was taken. */
  cloudId?: string;
  /** Local pin id → its id in the account, for ids that were taken. */
  pinIds?: Record<string, string>;
}

export interface MoveDeps {
  fetch: FetchLike;
  /** The media blob of a local pin, or null when it is gone. */
  readMedia: (houseId: string, mediaKey: string) => Promise<Blob | null>;
  base?: string;
  /** New ids when a local id is taken on the server. */
  uuid?: () => string;
}

export interface MoveResult {
  cloudId: string;
  state: MoveState;
  /** Local ids of pins that were not moved (by another member: the account acts as the owner). */
  notMoved: string[];
  /** Local ids of pins moved as words only, because their file was gone or refused. */
  textOnly: string[];
}

/** A fresh state for one house; keep it (for example in localStorage) to resume a failed move. */
export function newMoveState(houseId: string): MoveState {
  return { houseId, created: false, versionSaved: false, pinsDone: [] };
}

/** The id a local pin has (or will have) in the account. */
export function cloudPinId(state: MoveState, localId: string): string {
  return state.pinIds?.[localId] ?? localId;
}

function ownerOf(house: House) {
  const owner = house.members.find((m) => m.role === "owner") ?? house.members[0];
  if (!owner) throw new StoreError("invalid", "The house has no members.");
  return owner;
}

function pinFields(pin: Pin, id: string): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    id, roomKey: pin.roomKey, u: pin.u, v: pin.v,
    kind: pin.kind, text: pin.text, consent: pin.consent, createdAt: pin.createdAt,
  };
  if (pin.kind === "voice" && pin.durationSec !== undefined) fields.durationSec = pin.durationSec;
  return fields;
}

/** The pin as words only: its caption and a note that its file did not come along. */
function asText(pin: Pin, id: string, locale: House["locale"]): Record<string, unknown> {
  const note = translate(locale, pin.kind === "voice" ? "account.voiceNotMoved" : "account.photoNotMoved");
  const caption = pin.text.trim();
  const room = MAX_PIN_TEXT - note.length - 1;
  // Counted in UTF-16 units, as the server counts; a split last character is dropped.
  const cut = caption.slice(0, Math.max(0, room)).replace(/[\uD800-\uDBFF]$/, "");
  const text = caption ? `${cut} ${note}` : note;
  return {
    id, roomKey: pin.roomKey, u: pin.u, v: pin.v, kind: "text", text, consent: false, createdAt: pin.createdAt,
  };
}

/** Sends one request; 2xx and the statuses in `allow` come back, others throw like callApi. */
async function send(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  allow: number[],
): Promise<{ status: number; body: unknown }> {
  let response: Response;
  try {
    response = await fetchImpl(url, { credentials: "same-origin", cache: "no-store", ...init });
  } catch {
    throw new StoreError("offline", "We can't reach your saved houses right now.");
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.ok || allow.includes(response.status)) return { status: response.status, body };
  const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
    ? body.error
    : undefined;
  throw new StoreError(codeForStatus(response.status), message);
}

const json = (method: string, body: unknown): RequestInit => ({
  method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});

/** How many times a taken id is replaced before the move gives up. */
const ID_RETRIES = 3;

/**
 * Replays `house` into the account. Mutates `state`, so a caller that saved
 * it can resume after an error (which is rethrown as StoreError).
 */
export async function moveToCloud(
  house: House,
  deps: MoveDeps,
  state: MoveState = newMoveState(house.id),
): Promise<MoveResult> {
  if (state.houseId !== house.id) throw new StoreError("invalid", "The move state belongs to another house.");
  const uuid = deps.uuid ?? (() => globalThis.crypto.randomUUID());
  const api = (p: string) => `${deps.base ?? ""}/api${p}`;
  const owner = ownerOf(house);
  const version = house.versions.find((v) => v.memberId === owner.id) ?? house.versions[0];
  if (!version) throw new StoreError("invalid", "The house has no plan to move.");

  if (!state.created) {
    let ids = { id: state.cloudId ?? house.id, memberId: owner.id, versionId: version.id };
    for (let attempt = 0; ; attempt += 1) {
      const got = await send(deps.fetch, api("/houses"), json("POST", {
        ...ids,
        title: house.title,
        locale: house.locale,
        ownerName: owner.displayName,
        plan: version.plan,
        source: version.source,
        createdAt: house.createdAt,
      }), [409]);
      if (got.status !== 409) break;
      // Another account holds this house id: create it under a new one.
      if (attempt >= ID_RETRIES) throw new StoreError("invalid", "The house could not be given a new id.");
      ids = { id: uuid(), memberId: uuid(), versionId: uuid() };
      state.cloudId = ids.id;
    }
    state.cloudId ??= house.id;
    state.created = true;
  }
  const cloudId = state.cloudId ?? house.id;

  if (!state.versionSaved) {
    // The house may have existed already from an earlier try: make the plan the latest one.
    await callApi(deps.fetch, api(`/houses/${encodeURIComponent(cloudId)}/version`), json("PUT", {
      plan: version.plan, source: version.source,
    }));
    state.versionSaved = true;
  }

  const notMoved: string[] = [];
  const textOnly: string[] = [];
  const pinsUrl = api(`/houses/${encodeURIComponent(cloudId)}/pins`);
  for (const pin of house.pins) {
    // Only the owner's own pins can be replayed: the account acts as the owner.
    if (pin.memberId !== owner.id) {
      notMoved.push(pin.id);
      continue;
    }
    if (state.pinsDone.includes(pin.id)) continue;
    const blob = pin.kind !== "text" && pin.mediaKey ? await deps.readMedia(house.id, pin.mediaKey) : null;
    let words = pin.kind !== "text" && !blob;
    for (let attempt = 0; ; attempt += 1) {
      const id = cloudPinId(state, pin.id);
      let init: RequestInit;
      if (pin.kind === "text") {
        init = json("POST", pinFields(pin, id));
      } else if (words || !blob) {
        init = json("POST", asText(pin, id, house.locale));
      } else {
        const form = new FormData();
        form.set("pin", JSON.stringify(pinFields(pin, id)));
        form.set("file", blob.type || !pin.mediaType ? blob : new Blob([blob], { type: pin.mediaType }));
        init = { method: "POST", body: form };
      }
      const got = await send(deps.fetch, pinsUrl, init, [409, 415]);
      if (got.status === 415 && !words) {
        // The server will not keep this file: move the memory as words.
        words = true;
        continue;
      }
      if (got.status === 409) {
        if (attempt >= ID_RETRIES) throw new StoreError("invalid", "A memory could not be given a new id.");
        state.pinIds = { ...state.pinIds, [pin.id]: uuid() };
        continue;
      }
      if (got.status === 415) throw new StoreError("invalid", "A memory could not be moved.");
      break;
    }
    if (words) textOnly.push(pin.id);
    state.pinsDone.push(pin.id);
  }

  return { cloudId, state, notMoved, textOnly };
}

/**
 * Reads the moved house back and lists the expected pin ids (as they are
 * in the account) that it does not hold. `readBack` is false when the
 * house could not be read at all. The local copy may be removed only when
 * it was read back and nothing is missing.
 */
export async function verifyMove(
  cloudId: string,
  expectedPinIds: string[],
  deps: Pick<MoveDeps, "fetch" | "base">,
): Promise<{ readBack: boolean; missing: string[] }> {
  try {
    const got = await callApi<{ house: House }>(
      deps.fetch, `${deps.base ?? ""}/api/houses/${encodeURIComponent(cloudId)}`,
    );
    if (got.house.id !== cloudId) return { readBack: false, missing: expectedPinIds };
    const have = new Set(got.house.pins.map((p) => p.id));
    return { readBack: true, missing: expectedPinIds.filter((id) => !have.has(id)) };
  } catch {
    return { readBack: false, missing: expectedPinIds };
  }
}
