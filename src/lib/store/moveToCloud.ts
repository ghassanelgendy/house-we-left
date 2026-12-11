import type { House, Pin } from "../plan/types.ts";
import { callApi } from "./cloudStore.ts";
import type { FetchLike } from "./cloudStore.ts";
import { StoreError } from "./types.ts";

/**
 * Moves a house kept in this browser into the signed-in user's account by
 * replaying it: create the house (same ids), save the owner's version, then
 * add each pin with its file. Every step is "insert if absent" on the
 * server, so a move that stopped half way can be run again with the same
 * state object and carries on where it stopped.
 *
 * The local copy is not touched here. The caller removes it only after
 * `verifyMove` reads the cloud house back with the same pin count.
 */

export interface MoveState {
  houseId: string;
  created: boolean;
  versionSaved: boolean;
  /** Ids of pins already in the account. */
  pinsDone: string[];
}

export interface MoveDeps {
  fetch: FetchLike;
  /** The media blob of a local pin, or null when it is gone. */
  readMedia: (houseId: string, mediaKey: string) => Promise<Blob | null>;
  base?: string;
}

/** A fresh state for one house; keep it (for example in localStorage) to resume a failed move. */
export function newMoveState(houseId: string): MoveState {
  return { houseId, created: false, versionSaved: false, pinsDone: [] };
}

function ownerOf(house: House) {
  const owner = house.members.find((m) => m.role === "owner") ?? house.members[0];
  if (!owner) throw new StoreError("invalid", "The house has no members.");
  return owner;
}

function pinFields(pin: Pin): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    id: pin.id, roomKey: pin.roomKey, u: pin.u, v: pin.v, memberId: pin.memberId,
    kind: pin.kind, text: pin.text, consent: pin.consent,
  };
  if (pin.kind === "voice" && pin.durationSec !== undefined) fields.durationSec = pin.durationSec;
  return fields;
}

/**
 * Replays `house` into the account. Mutates and returns `state`, so a caller
 * that saved it can resume after an error (which is rethrown as StoreError).
 * Returns the cloud house id, which is the local id.
 */
export async function moveToCloud(
  house: House,
  deps: MoveDeps,
  state: MoveState = newMoveState(house.id),
): Promise<{ cloudId: string; state: MoveState }> {
  if (state.houseId !== house.id) throw new StoreError("invalid", "The move state belongs to another house.");
  const api = (p: string) => `${deps.base ?? ""}/api${p}`;
  const json = (method: string, body: unknown): RequestInit => ({
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const owner = ownerOf(house);
  const version = house.versions.find((v) => v.memberId === owner.id) ?? house.versions[0];
  if (!version) throw new StoreError("invalid", "The house has no plan to move.");

  if (!state.created) {
    await callApi(deps.fetch, api("/houses"), json("POST", {
      id: house.id,
      memberId: owner.id,
      versionId: version.id,
      title: house.title,
      locale: house.locale,
      ownerName: owner.displayName,
      plan: version.plan,
      source: version.source,
    }));
    state.created = true;
  }

  if (!state.versionSaved) {
    // The house may have existed already from an earlier try: make the plan the latest one.
    await callApi(deps.fetch, api(`/houses/${encodeURIComponent(house.id)}/version`), json("PUT", {
      plan: version.plan, source: version.source,
    }));
    state.versionSaved = true;
  }

  // Only the owner's own pins can be replayed: the account acts as the owner.
  for (const pin of house.pins) {
    if (state.pinsDone.includes(pin.id) || pin.memberId !== owner.id) continue;
    let init: RequestInit;
    if (pin.kind === "text") {
      init = json("POST", pinFields(pin));
    } else {
      const blob = pin.mediaKey ? await deps.readMedia(house.id, pin.mediaKey) : null;
      if (!blob) {
        // The file is gone from this browser; nothing to move for this pin.
        state.pinsDone.push(pin.id);
        continue;
      }
      const form = new FormData();
      form.set("pin", JSON.stringify(pinFields(pin)));
      form.set("file", blob.type || !pin.mediaType ? blob : new Blob([blob], { type: pin.mediaType }));
      init = { method: "POST", body: form };
    }
    await callApi(deps.fetch, api(`/houses/${encodeURIComponent(house.id)}/pins`), init);
    state.pinsDone.push(pin.id);
  }

  return { cloudId: house.id, state };
}

/** Pins that `moveToCloud` copies: the owner's own, with their file still present. */
export function movablePinCount(house: House, hasMedia: (pin: Pin) => boolean = () => true): number {
  const owner = ownerOf(house);
  return house.pins.filter((p) => p.memberId === owner.id && (p.kind === "text" || hasMedia(p))).length;
}

/**
 * Reads the moved house back. True when it is there with at least
 * `expectedPins` pins: only then may the local copy be removed.
 */
export async function verifyMove(
  houseId: string,
  expectedPins: number,
  deps: Pick<MoveDeps, "fetch" | "base">,
): Promise<boolean> {
  try {
    const got = await callApi<{ house: House }>(
      deps.fetch, `${deps.base ?? ""}/api/houses/${encodeURIComponent(houseId)}`,
    );
    return got.house.id === houseId && got.house.pins.length >= expectedPins;
  } catch {
    return false;
  }
}
