import type { ChatMessage, House, HouseSummary, Locale, NewPin, Pin, Plan, PlanVersion } from "../plan/types.ts";

export type StoreErrorCode =
  | "not_found" | "read_only" | "offline" | "too_large" | "invalid" | "forbidden";

/** The only error type a HouseStore method may throw. */
export class StoreError extends Error {
  readonly code: StoreErrorCode;
  constructor(code: StoreErrorCode, message?: string) {
    super(message ?? code);
    this.name = "StoreError";
    this.code = code;
  }
}

/**
 * Every screen talks to a house through this interface. Three
 * implementations: demo (bundled, read-only), local (this browser), cloud.
 */
export interface HouseStore {
  readonly mode: "demo" | "local" | "cloud";
  readonly readOnly: boolean;
  /** The member the current visitor acts as in this house, if any. */
  currentMemberId(houseId: string): Promise<string | null>;
  listHouses(): Promise<HouseSummary[]>;
  getHouse(id: string): Promise<House | null>;
  /** Creates the house with one owner member and their first version. */
  createHouse(input: {
    title: string;
    locale: Locale;
    ownerName: string;
    plan: Plan;
    source: PlanVersion["source"];
  }): Promise<House>;
  renameHouse(id: string, title: string): Promise<void>;
  /**
   * Replaces the current member's version (one version per member).
   * `options.keepalive` asks a store that sends requests to let this one
   * outlive the page (used when the tab is closed); others ignore it.
   */
  saveVersion(
    houseId: string, plan: Plan, source: PlanVersion["source"], options?: { keepalive?: boolean },
  ): Promise<PlanVersion>;
  addPin(houseId: string, pin: NewPin, media?: Blob): Promise<Pin>;
  deletePin(houseId: string, pinId: string): Promise<void>;
  /**
   * The house's chat, oldest first (`roomKey` null), or only the lines tagged with one room; only newer lines when `after` (an ISO
   * time) is given. Present only on a store whose house has other people.
   */
  listChat?(houseId: string, roomKey: string | null, after?: string): Promise<ChatMessage[]>;
  /**
   * Adds one line to a room's chat as the current member. A client-made `id`
   * makes a retry safe and lets the screen show the line before the server answers.
   */
  sendChat?(houseId: string, roomKey: string | null, text: string, id?: string): Promise<ChatMessage>;
  /** Says the current member has seen the chat. `upTo` is the newest line this screen has shown (its `createdAt`); without it, "now". */
  markChatSeen?(houseId: string, upTo?: string): Promise<void>;
  /** When each member last looked at the chat. */
  chatReads?(houseId: string): Promise<{ memberId: string; readAt: string }[]>;
  /** A URL playable or showable right now. May be short-lived. */
  mediaUrl(houseId: string, mediaKey: string): Promise<string>;
  deleteHouse(id: string): Promise<void>;
}

export const MAX_MEDIA_BYTES = 4 * 1024 * 1024;
export const MAX_VOICE_SECONDS = 300;
