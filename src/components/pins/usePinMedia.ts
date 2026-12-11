"use client";

import { useEffect, useState } from "react";
import type { House, Pin } from "@/lib/plan/types";
import { StoreError } from "@/lib/store/types";
import type { HouseStore } from "@/lib/store/types";

export type PinMedia = { status: "ready"; url: string } | { status: "missing" } | { status: "error" };
/** By pin id. A photo or voice pin with no entry is still being looked up. */
export type PinMediaMap = Record<string, PinMedia>;

/**
 * Resolves every photo and recording up front, so a tap can start sound
 * without waiting. Media the store does not have yet comes back "missing".
 * While a changed house is being looked up, the entries found before stay.
 */
export function usePinMedia(house: House, store: HouseStore): PinMediaMap {
  const [media, setMedia] = useState<PinMediaMap>({});
  useEffect(() => {
    let live = true;
    const lookUp = async (pin: Pin): Promise<[string, PinMedia]> => {
      if (!pin.mediaKey) return [pin.id, { status: "missing" }];
      try {
        return [pin.id, { status: "ready", url: await store.mediaUrl(house.id, pin.mediaKey) }];
      } catch (err) {
        const missing = err instanceof StoreError && err.code === "not_found";
        return [pin.id, { status: missing ? "missing" : "error" }];
      }
    };
    void Promise.all(house.pins.filter((p) => p.kind !== "text").map(lookUp)).then((entries) => {
      if (live) setMedia(Object.fromEntries(entries));
    });
    return () => {
      live = false;
    };
  }, [house, store]);
  return media;
}
