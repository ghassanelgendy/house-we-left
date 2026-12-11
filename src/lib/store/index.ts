import { createDemoStore } from "./demoStore.ts";
import { StoreError } from "./types.ts";
import type { HouseStore } from "./types.ts";

let demo: HouseStore | null = null;

/** The store for a mode. Only the demo store exists so far. */
export function getStore(mode: "demo" | "local" | "cloud"): HouseStore {
  if (mode === "demo") {
    demo ??= createDemoStore();
    return demo;
  }
  throw new StoreError("invalid", "not available yet");
}
