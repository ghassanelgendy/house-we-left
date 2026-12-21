import { isLocale } from "../i18n/locales.ts";
import { validatePlan } from "../plan/graph.ts";
import type { House, HouseSummary, Member, Pin, PlanVersion } from "../plan/types.ts";
import { MAGIC_BYTES, allowedMediaType, matchesMagic } from "../media/mediaTypes.ts";
import type { BlobStore } from "./blobs.ts";
import { MAX_MEDIA_BYTES, MAX_VOICE_SECONDS, StoreError } from "./types.ts";
import type { HouseStore } from "./types.ts";

export type LocalStorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface LocalStoreDeps {
  storage: LocalStorageLike;
  blobs: BlobStore;
  now?: () => Date;
  uuid?: () => string;
  objectUrl?: (blob: Blob) => string;
}

/** Key of the list of house ids. */
export const INDEX_KEY = "hwl.houses";
/** Version of the stored record shape. */
export const RECORD_VERSION = 1;
/** The same limits as the server (src/lib/server/validate.ts), so any house kept here can be moved into an account. */
export const MAX_TITLE = 80;
export const MAX_PIN_TEXT = 1000;
export const MAX_MEMBER_NAME = 60;

const SOURCES: readonly PlanVersion["source"][] = ["ai", "wizard", "manual"];
const PIN_KINDS: readonly Pin["kind"][] = ["text", "photo", "voice"];
const ROLES: readonly Member["role"][] = ["owner", "contributor"];

type Obj = Record<string, unknown>;

/** Storage key of one house record. */
export function houseKey(id: string): string {
  return `hwl.house.${id}`;
}

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isText(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[]): v is T {
  return typeof v === "string" && (allowed as readonly string[]).includes(v);
}

function inUnit(v: unknown): v is number {
  return typeof v === "number" && v >= 0 && v <= 1;
}

function optional(v: unknown, type: "string" | "number"): boolean {
  return v === undefined || (typeof v === type && (type === "string" || Number.isFinite(v)));
}

/**
 * A title or a name as the server keeps it: trimmed, every run of spaces
 * inside made one space, 1 to `max` characters (counted as code points).
 * Null when it is empty or too long.
 */
export function cleanText(text: unknown, max: number): string | null {
  if (typeof text !== "string") return null;
  const cleaned = text.trim().replace(/\s+/g, " ");
  const length = [...cleaned].length;
  return length >= 1 && length <= max ? cleaned : null;
}

function mustClean(text: unknown, max: number, what: "title" | "name"): string {
  const cleaned = cleanText(text, max);
  if (cleaned === null) {
    throw new StoreError(
      "invalid",
      what === "title" ? `The house needs a name of 1 to ${max} characters.` : `Your name must be 1 to ${max} characters.`,
    );
  }
  return cleaned;
}

/** A version 4 UUID, also on pages served without https (where crypto.randomUUID is missing). */
export function randomUuid(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  // Pages served without https have no randomUUID; build a version 4 id by hand.
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map((n) => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The first thing wrong with a stored house, or null when it can be used. */
function houseProblem(h: unknown, id: string): string | null {
  if (!isObj(h)) return "The house is not an object.";
  if (h.id !== id) return "The house id does not match its storage key.";
  if (typeof h.title !== "string") return "The house has no title.";
  if (!isLocale(h.locale)) return "The house has an unknown language.";
  if (!isText(h.createdAt) || !isText(h.updatedAt)) return "The house has no dates.";

  if (!Array.isArray(h.members) || h.members.length === 0) return "The house has no members.";
  const memberIds = new Set<string>();
  for (const m of h.members as unknown[]) {
    if (!isObj(m) || !isText(m.id) || typeof m.displayName !== "string" || !oneOf(m.role, ROLES)) {
      return "A member of the house is damaged.";
    }
    if (memberIds.has(m.id)) return "Two members of the house share an id.";
    memberIds.add(m.id);
  }

  if (!Array.isArray(h.versions)) return "The house has no list of versions.";
  for (const v of h.versions as unknown[]) {
    if (
      !isObj(v) || !isText(v.id) || !isText(v.memberId) || !memberIds.has(v.memberId)
      || !oneOf(v.source, SOURCES) || !isText(v.updatedAt)
    ) {
      return "A version of the house is damaged.";
    }
    const checked = validatePlan(v.plan);
    if (!checked.ok) return checked.errors[0] ?? "A plan of the house is damaged.";
  }

  if (!Array.isArray(h.pins)) return "The house has no list of pins.";
  for (const p of h.pins as unknown[]) {
    if (
      !isObj(p) || !isText(p.id) || !isText(p.roomKey) || !inUnit(p.u) || !inUnit(p.v)
      || !isText(p.memberId) || !oneOf(p.kind, PIN_KINDS) || typeof p.text !== "string"
      || typeof p.consent !== "boolean" || !isText(p.createdAt)
      || !optional(p.mediaKey, "string") || !optional(p.mediaType, "string")
      || !optional(p.durationSec, "number")
    ) {
      return "A pin of the house is damaged.";
    }
  }
  return null;
}

type ReadResult =
  | { state: "missing" }
  | { state: "corrupt"; reason: string }
  | { state: "ok"; house: House };

function getItem(storage: LocalStorageLike, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    throw new StoreError("offline", "This browser's storage is not available.");
  }
}

function readIndex(storage: LocalStorageLike): string[] {
  const raw = getItem(storage, INDEX_KEY);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((id): id is string => isText(id)))];
  } catch {
    return [];
  }
}

function readRecord(storage: LocalStorageLike, id: string): ReadResult {
  const raw = getItem(storage, houseKey(id));
  if (raw === null) return { state: "missing" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { state: "corrupt", reason: "The saved house is not readable JSON." };
  }
  if (!isObj(parsed) || parsed.v !== RECORD_VERSION) {
    return { state: "corrupt", reason: "The saved house has an unknown format." };
  }
  const reason = houseProblem(parsed.house, id);
  return reason === null
    ? { state: "ok", house: parsed.house as House }
    : { state: "corrupt", reason };
}

/**
 * Ids in the house list whose record is damaged or gone. The house list
 * screen shows them as unreadable with a "remove" button (deleteHouse works
 * on them).
 */
export function listUnreadable(storage: LocalStorageLike): string[] {
  return readIndex(storage).filter((id) => readRecord(storage, id).state !== "ok");
}

function isQuota(e: unknown): boolean {
  if (typeof e !== "object" || e === null) return false;
  const name = "name" in e ? e.name : undefined;
  const code = "code" in e ? e.code : undefined;
  return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED"
    || code === 22 || code === 1014;
}

function summary(house: House): HouseSummary {
  return {
    id: house.id,
    title: house.title,
    roomCount: new Set(house.versions.flatMap((v) => v.plan.rooms.map((r) => r.key))).size,
    memberCount: house.members.length,
    updatedAt: house.updatedAt,
  };
}

/** Houses kept in this browser: records in localStorage, media in a blob store. */
export function createLocalStore(deps: LocalStoreDeps): HouseStore {
  const { storage, blobs } = deps;
  const now = deps.now ?? (() => new Date());
  const uuid = deps.uuid ?? randomUuid;
  const objectUrl = deps.objectUrl ?? ((blob: Blob) => URL.createObjectURL(blob));
  /** One URL per media key, so asking twice does not make a second copy. */
  const urls = new Map<string, string>();

  function setItem(key: string, value: string): void {
    try {
      storage.setItem(key, value);
    } catch (e) {
      throw isQuota(e)
        ? new StoreError("too_large", "This browser has no room left to save the house.")
        : new StoreError("offline", "This browser's storage is not available.");
    }
  }

  function removeItem(key: string): void {
    try {
      storage.removeItem(key);
    } catch {
      throw new StoreError("offline", "This browser's storage is not available.");
    }
  }

  function write(house: House): void {
    setItem(houseKey(house.id), JSON.stringify({ v: RECORD_VERSION, house }));
  }

  /** The house, or null when there is none; a damaged record throws "invalid". */
  function read(id: string): House | null {
    const found = readRecord(storage, id);
    if (found.state === "corrupt") throw new StoreError("invalid", found.reason);
    return found.state === "ok" ? found.house : null;
  }

  function mustRead(id: string): House {
    const house = read(id);
    if (!house) throw new StoreError("not_found", `No house "${id}" in this browser.`);
    return house;
  }

  function owner(house: House): Member {
    return house.members.find((m) => m.role === "owner") ?? house.members[0];
  }

  function checkedPlan(plan: unknown) {
    const checked = validatePlan(plan);
    if (!checked.ok) throw new StoreError("invalid", checked.errors[0] ?? "The plan is not valid.");
    // A copy, so later edits to the caller's plan cannot reach what was saved.
    return structuredClone(checked.plan);
  }

  function forgetUrl(mediaKey: string): void {
    const url = urls.get(mediaKey);
    if (url === undefined) return;
    urls.delete(mediaKey);
    // Only URLs this module made itself are its to revoke.
    if (!deps.objectUrl && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
  }

  return {
    mode: "local",
    readOnly: false,

    async currentMemberId(houseId) {
      const house = read(houseId);
      return house ? owner(house).id : null;
    },

    async listHouses() {
      const found: HouseSummary[] = [];
      for (const id of readIndex(storage)) {
        const record = readRecord(storage, id);
        if (record.state === "ok") found.push(summary(record.house));
      }
      // Newest first; the sort is stable, so equal dates keep the order they were made in.
      return found.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
    },

    async getHouse(id) {
      return read(id);
    },

    async createHouse(input) {
      const plan = checkedPlan(input.plan);
      if (!isLocale(input.locale)) {
        throw new StoreError("invalid", "The house needs a language.");
      }
      if (!oneOf(input.source, SOURCES)) throw new StoreError("invalid", "Unknown plan source.");
      const title = mustClean(input.title, MAX_TITLE, "title");
      const displayName = mustClean(input.ownerName, MAX_MEMBER_NAME, "name");
      const at = now().toISOString();
      const member: Member = { id: uuid(), displayName, role: "owner" };
      const house: House = {
        id: uuid(),
        title,
        locale: input.locale,
        members: [member],
        versions: [{ id: uuid(), memberId: member.id, source: input.source, plan, updatedAt: at }],
        pins: [],
        createdAt: at,
        updatedAt: at,
      };
      const index = readIndex(storage);
      write(house);
      try {
        setItem(INDEX_KEY, JSON.stringify([...index, house.id]));
      } catch (e) {
        // A house that is not in the list could never be found again.
        try {
          removeItem(houseKey(house.id));
        } catch { /* the first failure is the one to report */ }
        throw e;
      }
      return structuredClone(house);
    },

    async renameHouse(id, title) {
      const house = mustRead(id);
      const cleaned = mustClean(title, MAX_TITLE, "title");
      write({ ...house, title: cleaned, updatedAt: now().toISOString() });
    },

    async saveVersion(houseId, plan, source) {
      const house = mustRead(houseId);
      const checked = checkedPlan(plan);
      if (!oneOf(source, SOURCES)) throw new StoreError("invalid", "Unknown plan source.");
      const memberId = owner(house).id;
      const at = now().toISOString();
      const old = house.versions.find((v) => v.memberId === memberId);
      const version: PlanVersion = {
        id: old?.id ?? uuid(), memberId, source, plan: checked, updatedAt: at,
      };
      const versions = old
        ? house.versions.map((v) => (v === old ? version : v))
        : [...house.versions, version];
      write({ ...house, versions, updatedAt: at });
      return structuredClone(version);
    },

    async addPin(houseId, pin, media) {
      const house = mustRead(houseId);
      const bad = (message: string) => new StoreError("invalid", message);
      if (!isObj(pin)) throw bad("The pin is not an object.");
      if (pin.id !== undefined && !isText(pin.id)) throw bad("The pin id must be text.");
      // The same id again is a retry of a pin already kept: give that pin back, do not add a second.
      const again = pin.id === undefined ? undefined : house.pins.find((p) => p.id === pin.id);
      if (again) return { ...again };
      if (!isText(pin.roomKey)) throw bad("The pin needs a room.");
      if (!inUnit(pin.u) || !inUnit(pin.v)) throw bad("The pin must sit inside its room (u and v from 0 to 1).");
      if (!house.members.some((m) => m.id === pin.memberId)) throw bad("The pin's author is not a member of this house.");
      if (!oneOf(pin.kind, PIN_KINDS)) throw bad("The pin must be text, a photo or a voice note.");
      if (typeof pin.text !== "string") throw bad("The pin needs text (it may be empty for a photo or a voice note).");
      if (pin.text.length > MAX_PIN_TEXT) throw bad(`The text is longer than ${MAX_PIN_TEXT} characters.`);
      if (typeof pin.consent !== "boolean") throw bad("The pin must say whether the speaker agreed.");
      if (pin.durationSec !== undefined && !(Number.isFinite(pin.durationSec) && pin.durationSec >= 0)) {
        throw bad("The length of the recording must be a number of seconds.");
      }

      const at = now().toISOString();
      const saved: Pin = {
        id: pin.id ?? uuid(), roomKey: pin.roomKey, u: pin.u, v: pin.v, memberId: pin.memberId,
        kind: pin.kind, text: pin.text, consent: pin.consent, createdAt: at,
      };
      if (pin.kind === "text") {
        if (media) throw bad("A text pin cannot carry a photo or a recording.");
        if (pin.text.trim() === "") throw bad("A text pin needs some text.");
      } else {
        // An empty file is refused here as on the server.
        if (!media || media.size === 0) {
          throw bad(pin.kind === "photo" ? "A photo pin needs a photo." : "A voice pin needs a recording.");
        }
        // The same list and the same first-bytes check as the server (media/mediaTypes.ts),
        // so a house kept here can always be moved into an account.
        const mediaType = allowedMediaType(media.type || pin.mediaType || "", pin.kind);
        const head = new Uint8Array(await media.slice(0, MAGIC_BYTES).arrayBuffer());
        if (!mediaType || !matchesMagic(mediaType, head)) {
          throw bad(pin.kind === "photo" ? "The file is not a picture." : "The file is not a sound recording.");
        }
        if (pin.kind === "voice") {
          if (!pin.consent) throw bad("A voice note needs the speaker's agreement.");
          if (pin.durationSec !== undefined && pin.durationSec > MAX_VOICE_SECONDS) {
            throw bad(`A voice note can be at most ${MAX_VOICE_SECONDS} seconds long.`);
          }
        }
        if (media.size > MAX_MEDIA_BYTES) {
          throw new StoreError("too_large", "The file is larger than 4 MB.");
        }
        saved.mediaKey = `${houseId}/${uuid()}`;
        saved.mediaType = mediaType;
        if (pin.durationSec !== undefined) saved.durationSec = pin.durationSec;
        await blobs.put(saved.mediaKey, media);
      }

      try {
        // Read again just before writing: a rename or another pin saved while the
        // file was being stored must not be overwritten by the copy read above.
        const fresh = mustRead(houseId);
        const raced = fresh.pins.find((p) => p.id === saved.id);
        if (raced) {
          if (saved.mediaKey) await blobs.delete(saved.mediaKey).catch(() => undefined);
          return { ...raced };
        }
        write({ ...fresh, pins: [...fresh.pins, saved], updatedAt: at });
      } catch (e) {
        // Do not leave a blob behind that no pin points at.
        if (saved.mediaKey) await blobs.delete(saved.mediaKey).catch(() => undefined);
        throw e;
      }
      return { ...saved };
    },

    async deletePin(houseId, pinId) {
      const house = mustRead(houseId);
      const pin = house.pins.find((p) => p.id === pinId);
      if (!pin) throw new StoreError("not_found", `No pin "${pinId}" in this house.`);
      write({
        ...house, pins: house.pins.filter((p) => p !== pin), updatedAt: now().toISOString(),
      });
      if (pin.mediaKey) {
        forgetUrl(pin.mediaKey);
        await blobs.delete(pin.mediaKey);
      }
    },

    async mediaUrl(houseId, mediaKey) {
      const missing = () => new StoreError("not_found", `No media "${mediaKey}" in this house.`);
      // A key of another house is never served through this one.
      if (!isText(mediaKey) || !mediaKey.startsWith(`${houseId}/`)) throw missing();
      const known = urls.get(mediaKey);
      if (known !== undefined) return known;
      const blob = await blobs.get(mediaKey);
      if (!blob) throw missing();
      const url = objectUrl(blob);
      urls.set(mediaKey, url);
      return url;
    },

    async deleteHouse(id) {
      // Works on a damaged record too: that is how an unreadable house is removed.
      // The file list is read first: if the file store cannot be reached, nothing is
      // removed and the house stays listed, instead of leaving its files behind unseen.
      const mediaKeys = await blobs.keys(`${id}/`);
      const index = readIndex(storage);
      removeItem(houseKey(id));
      if (index.includes(id)) setItem(INDEX_KEY, JSON.stringify(index.filter((other) => other !== id)));
      for (const key of mediaKeys) {
        forgetUrl(key);
        await blobs.delete(key);
      }
    },
  };
}
