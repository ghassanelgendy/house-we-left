import type { House, HouseSummary, Pin, PlanVersion } from "../plan/types.ts";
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
}

/** HTTP status to the store's error code. */
export function codeForStatus(status: number): StoreErrorCode {
  if (status === 401 || status === 403) return "forbidden";
  if (status === 404 || status === 410) return "not_found";
  if (status === 413) return "too_large";
  if (status === 400 || status === 409 || status === 422 || status === 429) return "invalid";
  return "offline";
}

/**
 * Calls one route and returns its JSON. Network failures and 5xx become
 * StoreError("offline"); other failures carry the route's plain-English
 * `error` as the message.
 */
export async function callApi<T>(fetchImpl: FetchLike, url: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetchImpl(url, { credentials: "same-origin", cache: "no-store", ...init });
  } catch {
    throw new StoreError("offline", "We can't reach your saved houses right now.");
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
      ? body.error
      : undefined;
    throw new StoreError(codeForStatus(response.status), message);
  }
  return body as T;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

function randomUuid(): string {
  return globalThis.crypto.randomUUID();
}

export function createCloudStore(deps: CloudDeps = {}): HouseStore {
  const fetchImpl: FetchLike = deps.fetch ?? ((input, init) => fetch(input, init));
  const base = deps.base ?? "";
  const uuid = deps.uuid ?? randomUuid;
  /** The member the visitor acts as, per house, from the last read. */
  const me = new Map<string, string>();

  const path = (p: string) => `${base}/api${p}`;
  const id = (value: string) => encodeURIComponent(value);

  async function getHouse(houseId: string): Promise<House | null> {
    try {
      const got = await callApi<{ house: House; memberId: string }>(fetchImpl, path(`/houses/${id(houseId)}`));
      me.set(houseId, got.memberId);
      return got.house;
    } catch (e) {
      if (e instanceof StoreError && e.code === "not_found") return null;
      throw e;
    }
  }

  return {
    mode: "cloud",
    readOnly: false,

    async currentMemberId(houseId) {
      if (!me.has(houseId)) await getHouse(houseId).catch(() => null);
      return me.get(houseId) ?? null;
    },

    async listHouses() {
      const got = await callApi<{ houses: HouseSummary[] }>(fetchImpl, path("/houses"));
      return got.houses;
    },

    getHouse,

    async createHouse(input) {
      const got = await callApi<{ house: House; memberId: string }>(fetchImpl, path("/houses"), jsonInit("POST", {
        id: uuid(), memberId: uuid(), versionId: uuid(), ...input,
      }));
      me.set(got.house.id, got.memberId);
      return got.house;
    },

    async renameHouse(houseId, title) {
      await callApi(fetchImpl, path(`/houses/${id(houseId)}`), jsonInit("PATCH", { title }));
    },

    async saveVersion(houseId, plan, source) {
      const got = await callApi<{ version: PlanVersion }>(
        fetchImpl, path(`/houses/${id(houseId)}/version`), jsonInit("PUT", { plan, source }),
      );
      return got.version;
    },

    async addPin(houseId, pin, media) {
      if (media && media.size > MAX_MEDIA_BYTES) throw new StoreError("too_large", "The file is larger than 4 MB.");
      const fields = { ...pin, id: (pin as { id?: string }).id ?? uuid() };
      const init: RequestInit = media
        ? (() => {
            const form = new FormData();
            form.set("pin", JSON.stringify(fields));
            form.set("file", media);
            return { method: "POST", body: form };
          })()
        : jsonInit("POST", fields);
      const got = await callApi<{ pin: Pin }>(fetchImpl, path(`/houses/${id(houseId)}/pins`), init);
      return got.pin;
    },

    async deletePin(houseId, pinId) {
      await callApi(fetchImpl, path(`/houses/${id(houseId)}/pins/${id(pinId)}`), { method: "DELETE" });
    },

    async mediaUrl(houseId, mediaKey) {
      if (!mediaKey.startsWith(`${houseId}/`)) throw new StoreError("not_found", "This file is not in this house.");
      return path(`/media/${mediaKey.split("/").map(id).join("/")}`);
    },

    async deleteHouse(houseId) {
      await callApi(fetchImpl, path(`/houses/${id(houseId)}`), { method: "DELETE" });
      me.delete(houseId);
    },
  };
}
