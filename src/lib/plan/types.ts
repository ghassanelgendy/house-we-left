/**
 * Shared contracts for the whole app. Frozen: change only together with
 * docs/designs/house-we-left.md.
 *
 * Coordinates: whole-number grid units, x grows right, y grows DOWN (as in
 * SVG). One unit is roughly half a metre and is never shown as metres.
 */

export type Unit = number;
import type { Locale } from "../i18n/locales.ts";
export type { Locale };

export type RoomKind =
  | "hall" | "living" | "kitchen" | "bedroom" | "bathroom"
  | "balcony" | "garden" | "stairs" | "storage" | "other";

export const ROOM_KINDS: readonly RoomKind[] = [
  "hall", "living", "kitchen", "bedroom", "bathroom",
  "balcony", "garden", "stairs", "storage", "other",
];

export interface Rect { x: Unit; y: Unit; w: Unit; h: Unit }

export interface Room extends Rect {
  /** Stable across versions of the same house, e.g. "kitchen-1". */
  key: string;
  /** Free text in the speaker's own words, any language. */
  name: string;
  kind: RoomKind;
}

/** n = top (smaller y), s = bottom, w = left (smaller x), e = right. */
export type Wall = "n" | "e" | "s" | "w";

export interface Opening {
  id: string;
  type: "door" | "window" | "entrance";
  /** Room key the opening is measured on. */
  a: string;
  /** Room key on the other side; null means outside. */
  b: string | null;
  /** Which wall of room `a`. */
  wall: Wall;
  /** 0..1 along that wall, from its top or left end. */
  offset: number;
}

export type FurnitureKind =
  | "sofa" | "table" | "bed" | "rug" | "stove" | "tree" | "bookshelf" | "armchair" | "custom";

export const FURNITURE_KINDS: readonly FurnitureKind[] = [
  "sofa", "table", "bed", "rug", "stove", "tree", "bookshelf", "armchair", "custom",
];

/** The ready-made pieces, in the order the catalogue shows them; "custom" is the one the person names. */
export const READY_FURNITURE: readonly FurnitureKind[] = FURNITURE_KINDS.filter((k) => k !== "custom");

/** The longest name of a custom item. */
export const MAX_FURNITURE_LABEL = 30;

export interface FurnitureItem {
  id: string;
  roomKey: string;
  kind: FurnitureKind;
  /** What a custom item is called, in the person's own words; only for kind "custom". */
  label?: string;
  /** Position inside the room, 0..1 from its left and top. */
  u: number;
  v: number;
  /** Quarter-turn rotation in degrees. */
  rot: 0 | 90 | 180 | 270;
}

export interface Plan { rooms: Room[]; openings: Opening[]; furniture?: FurnitureItem[] }

export interface Member {
  id: string;
  displayName: string;
  role: "owner" | "contributor";
}

/** One person's full picture of the house. A snapshot, never a delta. */
export interface PlanVersion {
  id: string;
  memberId: string;
  source: "ai" | "wizard" | "manual";
  plan: Plan;
  /** ISO 8601. */
  updatedAt: string;
}

export type PinKind = "text" | "photo" | "voice";

/** A memory pinned inside a room. Belongs to the house, not to a version. */
export interface Pin {
  id: string;
  roomKey: string;
  /** Position inside the room, 0..1 from its left and top. */
  u: number;
  v: number;
  memberId: string;
  kind: PinKind;
  /** The memory itself for text pins; the typed caption for photo and voice. */
  text: string;
  /** Opaque key resolved through HouseStore.mediaUrl. */
  mediaKey?: string;
  mediaType?: string;
  durationSec?: number;
  /** Voice only: the recorder confirmed the speaker agreed. */
  consent: boolean;
  createdAt: string;
}

/**
 * A pin to add. `id` is optional: a form that may send the same memory twice
 * (a retry) makes one id and sends it every time, so the store keeps one pin.
 */
export type NewPin = Omit<Pin, "id" | "createdAt" | "mediaKey"> & { id?: string };

export interface House {
  id: string;
  title: string;
  locale: Locale;
  members: Member[];
  versions: PlanVersion[];
  pins: Pin[];
  createdAt: string;
  updatedAt: string;
}

export interface HouseSummary {
  id: string;
  title: string;
  roomCount: number;
  memberCount: number;
  updatedAt: string;
}

/* ---------- Room graph: what the wizard and the model both produce ---------- */

export type SizeClass = "tiny" | "small" | "medium" | "large" | "unknown";
export type ShapeClass = "square" | "wide" | "long" | "narrow" | "unknown";
/**
 * One fixed frame for the whole plan: standing in the front door, looking
 * into the house. ahead = -y, behind = +y, left = -x, right = +x.
 */
export type Direction = "left" | "right" | "ahead" | "behind" | "unknown";
export type Connection = "door" | "open" | "window" | "none" | "unknown";

export interface GraphRoom {
  /** Short ascii id, e.g. "r1". Unique in the graph. */
  id: string;
  name: string;
  kind: RoomKind;
  size: SizeClass;
  shape: ShapeClass;
}

export interface Relation {
  from: string;
  /** `to` lies in `direction` of `from`. */
  to: string;
  direction: Direction;
  connects: Connection;
  /** Short quote from the description; empty for wizard input. */
  evidence: string;
}

export interface RoomGraph {
  language: Locale | "mixed";
  entranceRoomId: string;
  rooms: GraphRoom[];
  relations: Relation[];
  unclear: string[];
}

/** Rooms in a drawn plan: big enough for a block of flats or an office building. */
export const MAX_ROOMS = 100;
/** Rooms the quick starts (the wizard and the description) make; more are added in the editor. */
export const MAX_QUICK_ROOMS = 20;

/** Result of the deterministic placer. */
export interface Placement {
  plan: Plan;
  /** Relations the placer could not honour; shown to the user as hints. */
  unplaced: Relation[];
}

/** One line of the chat inside a room. */
export interface ChatMessage {
  id: string;
  roomKey: string;
  memberId: string;
  text: string;
  createdAt: string;
}

export const MAX_CHAT_TEXT = 500;

/** The room key of a chat line that is about the house as a whole, not about one room. */
export const CHAT_HOUSE = "_house";
