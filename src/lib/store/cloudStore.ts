import { codeForHttpStatus, isErrorCode } from "../errorCodes.ts";
import type { ErrorCode } from "../errorCodes.ts";
import type { ChatMessage, House, HouseSummary, Pin, PlanVersion } from "../plan/types.ts";
import { MAX_MEDIA_BYTES, StoreError } from "./types.ts";
import type { HouseStore, StoreErrorCode } from "./types.ts";

/**
 * Houses saved in the user's account, through the app's /api routes. The
 * browser sends its session cookie (or a relative's guest cookie) with every
 * call; the routes decide what the caller may do.
 */

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface CloudDeps {
  fetch?: FetchLike;
  /** Prefix for the API paths; "" in the browser. */
  base?: string;
  uuid?: () => string;
  /** How long one call may take before it counts as offline; CLIENT_TIMEOUT_MS when omitted. */
  timeoutMs?: number;
  /** The same for a call that carries a photo or a recording; UPLOAD_TIMEOUT_MS when omitted. */
  uploadTimeoutMs?: number;
}

/** A call to the app's own API gives up after this long (the server's own limit is 8 s). */
export const CLIENT_TIMEOUT_MS = 10_000;
/**
 * An upload of up to 4 MB from a phone on a slow connection takes longer
 * than a JSON call, so it gets its own, longer limit.
 */
export const UPLOAD_TIMEOUT_MS = 60_000;
/** Browsers refuse a keepalive request whose body is over 64 KiB; a little room is left. */
export const KEEPALIVE_MAX_BODY = 60_000;

/**
 * A StoreError from the cloud store also carries the route's stable `code`
 * (src/lib/errorCodes.ts) as `reason`, so a screen can say exactly what
 * happened, in the reader's language. The StoreError class itself is frozen.
 */
export type CloudStoreError = StoreError & { reason?: ErrorCode };

/** HTTP status to the store's error code. */
export function codeForStatus(status: number): StoreErrorCode {
  if (status === 401 || status === 403) return "forbidden";
  if (status === 404 || status === 410) return "not_found";
  if (status === 413) return "too_large";
  if (status === 400 || status === 409 || status === 415 || status === 422 || status === 429) return "invalid";
  return "offline";
}

/** A StoreError with the API's reason attached. */
export function cloudError(code: StoreErrorCode, reason: ErrorCode, message?: string): CloudStoreError {
  return Object.assign(new StoreError(code, message), { reason });
}

const OFFLINE = "We can't reach your saved houses right now.";

/**
 * Why a store call failed, as one of the API's stable codes: the code the
 * route sent, or one that fits the StoreError's own code. Null for an error
 * that did not come from a store.
 */
export function errorReason(e: unknown): ErrorCode | null {
  if (!(e instanceof StoreError)) return null;
  const reason = (e as CloudStoreError).reason;
  if (isErrorCode(reason)) return reason;
  switch (e.code) {
    case "offline": return "unavailable";
    case "not_found": return "not_found";
    case "too_large": return "too_large";
    case "forbidden": return "forbidden";
    case "invalid": return "invalid";
    default: return null;
  }
}

/** The signal for one call: the caller's own, or a timeout. */
function withTimeout(init: RequestInit, ms: number): RequestInit {
  return init.signal ? init : { ...init, signal: AbortSignal.timeout(ms) };
}

/**
 * Calls one route and returns its JSON. Network failures, timeouts and 5xx
 * become StoreError("offline"); other failures carry the route's
 * plain-English `error` as the message and its `code` as `reason`. Every
 * call gives up after CLIENT_TIMEOUT_MS unless `init` brings its own signal.
 */
export async function callApi<T>(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit = {},
  timeoutMs: number = CLIENT_TIMEOUT_MS,
): Promise<T> {
  let response: Response;
  let body: unknown = null;
  try {
    response = await fetchImpl(url, withTimeout({ credentials: "same-origin", cache: "no-store", ...init }, timeoutMs));
    try {
      body = await response.json();
    } catch (e) {
      // A body cut off by the timeout is the same as no answer.
      if (e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError")) throw e;
      body = null;
    }
  } catch {
    throw cloudError("offline", "unavailable", OFFLINE);
  }
  if (!response.ok) {
    const fields = typeof body === "object" && body !== null ? body as { error?: unknown; code?: unknown } : {};
    const message = typeof fields.error === "string" ? fields.error : undefined;
    const reason = isErrorCode(fields.code) ? fields.code : codeForHttpStatus(response.status);
    throw cloudError(codeForStatus(response.status), reason, message);
  }
  return body as T;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

function randomUuid(): string {
  return globalThis.crypto.randomUUID();
}

const defaultFetch: FetchLike = (input, init) => fetch(input, init);

/**
 * The owner removes a relative from a house, with their version, memories
 * and files. Not part of HouseStore: only the cloud has relatives.
 */
export async function removeMember(houseId: string, memberId: string, deps: CloudDeps = {}): Promise<void> {
  const fetchImpl = deps.fetch ?? defaultFetch;
  const url = `${deps.base ?? ""}/api/houses/${encodeURIComponent(houseId)}/members/${encodeURIComponent(memberId)}`;
  await callApi(fetchImpl, url, { method: "DELETE" }, deps.timeoutMs);
}

export function createCloudStore(deps: CloudDeps = {}): HouseStore {
  const fetchImpl: FetchLike = deps.fetch ?? defaultFetch;
  const base = deps.base ?? "";
  const uuid = deps.uuid ?? randomUuid;
  const timeoutMs = deps.timeoutMs ?? CLIENT_TIMEOUT_MS;
  const uploadTimeoutMs = deps.uploadTimeoutMs ?? UPLOAD_TIMEOUT_MS;
  /** The member the visitor acts as, per house, from the last read. */
  const me = new Map<string, string>();

  const path = (p: string) => `${base}/api${p}`;
  const id = (value: string) => encodeURIComponent(value);
  const call = <T>(url: string, init?: RequestInit) => callApi<T>(fetchImpl, url, init, timeoutMs);

  async function getHouse(houseId: string): Promise<House | null> {
    try {
      const got = await call<{ house: House; memberId: string }>(path(`/houses/${id(houseId)}`));
      me.set(houseId, got.memberId);
      return got.house;
    } catch (e) {
      if (e instanceof StoreError && e.code === "not_found") {
        me.delete(houseId);
        return null;
      }
      throw e;
    }
  }

  return {
    mode: "cloud",
    readOnly: false,

    /**
     * Like the local store: null when there is no house (or nobody is signed
     * in and no relative's cookie is held); offline and other failures throw.
     */
    async currentMemberId(houseId) {
      if (me.has(houseId)) return me.get(houseId) ?? null;
      try {
        await getHouse(houseId);
      } catch (e) {
        if (errorReason(e) === "signed_out") return null;
        throw e;
      }
      return me.get(houseId) ?? null;
    },

    async listHouses() {
      const got = await call<{ houses: HouseSummary[] }>(path("/houses"));
      return got.houses;
    },

    getHouse,

    async createHouse(input) {
      const got = await call<{ house: House; memberId: string }>(path("/houses"), jsonInit("POST", {
        id: uuid(), memberId: uuid(), versionId: uuid(), ...input,
      }));
      me.set(got.house.id, got.memberId);
      return got.house;
    },

    async renameHouse(houseId, title) {
      await call(path(`/houses/${id(houseId)}`), jsonInit("PATCH", { title }));
    },

    async saveVersion(houseId, plan, source, options) {
      const init = jsonInit("PUT", { plan, source });
      // keepalive lets the write outlive a closing tab; browsers cap such a body at 64 KiB.
      if (options?.keepalive && typeof init.body === "string" && new TextEncoder().encode(init.body).length < KEEPALIVE_MAX_BODY) {
        init.keepalive = true;
      }
      const got = await call<{ version: PlanVersion }>(path(`/houses/${id(houseId)}/version`), init);
      return got.version;
    },

    async addPin(houseId, pin, media) {
      if (media && media.size > MAX_MEDIA_BYTES) throw cloudError("too_large", "too_large", "The file is larger than 4 MB.");
      const fields = { ...pin, id: pin.id ?? uuid() };
      if (!media) {
        const got = await call<{ pin: Pin }>(path(`/houses/${id(houseId)}/pins`), jsonInit("POST", fields));
        return got.pin;
      }
      // A file read back from storage may have lost its type; the server checks the type it is sent.
      const file = media.type === "" && pin.mediaType ? new Blob([media], { type: pin.mediaType }) : media;
      const form = new FormData();
      form.set("pin", JSON.stringify(fields));
      form.set("file", file);
      const got = await callApi<{ pin: Pin }>(
        fetchImpl, path(`/houses/${id(houseId)}/pins`), { method: "POST", body: form }, uploadTimeoutMs,
      );
      return got.pin;
    },

    async deletePin(houseId, pinId) {
      await call(path(`/houses/${id(houseId)}/pins/${id(pinId)}`), { method: "DELETE" });
    },

    async listChat(houseId, roomKey, after) {
      const query = [roomKey !== null ? `room=${encodeURIComponent(roomKey)}` : "", after ? `after=${encodeURIComponent(after)}` : ""]
        .filter(Boolean).join("&");
      const got = await call<{ messages: ChatMessage[] }>(path(`/houses/${id(houseId)}/chat?${query}`));
      return got.messages;
    },

    async sendChat(houseId, roomKey, text, lineId) {
      const got = await call<{ message: ChatMessage }>(
        path(`/houses/${id(houseId)}/chat`),
        jsonInit("POST", { id: lineId ?? uuid(), ...(roomKey ? { roomKey } : {}), text }),
      );
      return got.message;
    },

    async markChatSeen(houseId, upTo) {
      await call(path(`/houses/${id(houseId)}/chat/seen`), jsonInit("POST", upTo ? { upTo } : {}));
    },

    async chatReads(houseId) {
      const got = await call<{ reads: { memberId: string; readAt: string }[] }>(path(`/houses/${id(houseId)}/chat/seen`));
      return got.reads;
    },

    async mediaUrl(houseId, mediaKey) {
      if (!mediaKey.startsWith(`${houseId}/`)) throw cloudError("not_found", "not_found", "This file is not in this house.");
      return path(`/media/${mediaKey.split("/").map(id).join("/")}`);
    },

    /** A house that is already gone counts as deleted, as in the local store. */
    async deleteHouse(houseId) {
      try {
        await call(path(`/houses/${id(houseId)}`), { method: "DELETE" });
      } catch (e) {
        if (!(e instanceof StoreError && e.code === "not_found")) throw e;
      }
      me.delete(houseId);
    },
  };
}
