import { DEMO_HOUSE_ID, demoHouse, demoMedia } from "../../demo/house.ts";
import type { HouseSummary } from "../plan/types.ts";
import { StoreError } from "./types.ts";
import type { HouseStore } from "./types.ts";

function readOnly(): never {
  throw new StoreError("read_only", "The demo house cannot be changed.");
}

/** The bundled demo house: read-only, works with no backend. */
export function createDemoStore(): HouseStore {
  return {
    mode: "demo",
    readOnly: true,
    async currentMemberId() {
      return null;
    },
    async listHouses(): Promise<HouseSummary[]> {
      return [{
        id: demoHouse.id,
        title: demoHouse.title,
        roomCount: new Set(demoHouse.versions.flatMap((v) => v.plan.rooms.map((r) => r.key))).size,
        memberCount: demoHouse.members.length,
        updatedAt: demoHouse.updatedAt,
      }];
    },
    async getHouse(id) {
      return id === DEMO_HOUSE_ID ? structuredClone(demoHouse) : null;
    },
    async mediaUrl(houseId, mediaKey) {
      const known = Object.hasOwn(demoMedia, mediaKey) ? demoMedia[mediaKey] : undefined;
      if (houseId !== DEMO_HOUSE_ID || known?.status !== "ready") {
        throw new StoreError("not_found", `No demo media for "${mediaKey}".`);
      }
      return `/demo/${mediaKey}`;
    },
    async createHouse() {
      return readOnly();
    },
    async renameHouse() {
      return readOnly();
    },
    async saveVersion() {
      return readOnly();
    },
    async addPin() {
      return readOnly();
    },
    async deletePin() {
      return readOnly();
    },
    async deleteHouse() {
      return readOnly();
    },
  };
}
