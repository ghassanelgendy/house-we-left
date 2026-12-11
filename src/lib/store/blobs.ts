import { StoreError } from "./types.ts";

/** Where photos and recordings of local houses are kept. */
export interface BlobStore {
  put(key: string, blob: Blob): Promise<void>;
  get(key: string): Promise<Blob | null>;
  delete(key: string): Promise<void>;
  /** Every stored key that starts with `prefix`. */
  keys(prefix: string): Promise<string[]>;
}

/** Keeps blobs in memory: for tests, and for browsers with no IndexedDB. */
export function createMemoryBlobStore(): BlobStore {
  const blobs = new Map<string, Blob>();
  return {
    async put(key, blob) {
      blobs.set(key, blob);
    },
    async get(key) {
      return blobs.get(key) ?? null;
    },
    async delete(key) {
      blobs.delete(key);
    },
    async keys(prefix) {
      return [...blobs.keys()].filter((k) => k.startsWith(prefix));
    },
  };
}

const STORE_NAME = "blobs";

function isQuota(e: unknown): boolean {
  return typeof e === "object" && e !== null && "name" in e
    && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED");
}

function asStoreError(e: unknown): StoreError {
  if (e instanceof StoreError) return e;
  return isQuota(e)
    ? new StoreError("too_large", "This browser has no room left for photos and recordings.")
    : new StoreError("offline", "This browser's storage for photos and recordings is not available.");
}

/**
 * Keeps blobs in IndexedDB. Browser only, but safe to import and to create
 * anywhere: the database is opened on first use. Every method rejects with
 * StoreError("offline") when IndexedDB is missing or cannot be opened.
 */
export function createIndexedDbBlobStore(dbName = "hwl-blobs"): BlobStore {
  let opening: Promise<IDBDatabase> | null = null;

  function open(): Promise<IDBDatabase> {
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new StoreError("offline", "IndexedDB is not available here."));
        return;
      }
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        // Another tab upgrading or the browser closing the database: open again next time.
        db.onversionchange = () => {
          db.close();
          opening = null;
        };
        db.onclose = () => {
          opening = null;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new StoreError("offline", "IndexedDB is blocked by another tab."));
    }).catch((e: unknown) => {
      // A failed open is tried again on the next call.
      opening = null;
      throw asStoreError(e);
    });
    return opening;
  }

  /** Runs one request in its own transaction and waits for the transaction to finish. */
  async function run<T>(
    mode: IDBTransactionMode,
    request: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const req = request(tx.objectStore(STORE_NAME));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error ?? req.error);
        tx.onabort = () => reject(tx.error ?? req.error);
      });
    } catch (e) {
      throw asStoreError(e);
    }
  }

  return {
    async put(key, blob) {
      await run("readwrite", (s) => s.put(blob, key));
    },
    async get(key) {
      const found: unknown = await run("readonly", (s) => s.get(key));
      return found instanceof Blob ? found : null;
    },
    async delete(key) {
      await run("readwrite", (s) => s.delete(key));
    },
    async keys(prefix) {
      // The range is made inside the request, after the database is known to exist.
      const found = await run("readonly", (s) =>
        s.getAllKeys(IDBKeyRange.bound(prefix, `${prefix}￿`)));
      return found.filter((k): k is string => typeof k === "string");
    },
  };
}
