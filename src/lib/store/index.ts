import { createIndexedDbBlobStore } from "./blobs.ts";
import { createDemoStore } from "./demoStore.ts";
import { createLocalStore } from "./localStore.ts";
import { StoreError } from "./types.ts";
import type { HouseStore } from "./types.ts";

let demo: HouseStore | null = null;
let local: HouseStore | null = null;

/** The local store of this browser; StoreError("offline") on the server or with storage switched off. */
function localStore(): HouseStore {
  if (local) return local;
  if (typeof window === "undefined") {
    throw new StoreError("offline", "Houses kept in the browser cannot be read on the server.");
  }
  let storage: Storage;
  try {
    // Reading the property itself throws when the browser blocks site data.
    storage = window.localStorage;
  } catch {
    throw new StoreError("offline", "This browser's storage is not available.");
  }
  if (!storage) throw new StoreError("offline", "This browser's storage is not available.");
  local = createLocalStore({ storage, blobs: createIndexedDbBlobStore() });
  return local;
}

/** The store for a mode. The cloud store does not exist yet. */
export function getStore(mode: "demo" | "local" | "cloud"): HouseStore {
  if (mode === "demo") {
    demo ??= createDemoStore();
    return demo;
  }
  if (mode === "local") return localStore();
  throw new StoreError("invalid", "not available yet");
}
