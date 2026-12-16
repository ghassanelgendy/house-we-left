import { clash, contains, rectsOverlap } from "../geometry/rect.ts";
import { matchRooms } from "./match.ts";
import { alignPlan, alignTransform, bestFlip, unalignFurniture, unalignRect } from "./align.ts";
import { editorReducer, initialEditorState } from "./editor.ts";
import { repairOpenings, validatePlan } from "./graph.ts";
import { MAX_ROOMS } from "./types.ts";
import type { FurnitureItem, Plan, Rect, Room } from "./types.ts";

/** Most furniture items one plan may hold (the editor's own limit). */
const MAX_FURNITURE = 60;

/** `room`: the room itself (a new room comes with its doors and furniture); `furniture`: only the furniture inside it. */
export type AdoptPart = "room" | "furniture";

export type Adoption =
  /** `exact`: the room is where the other person drew it; false when that spot was taken and the nearest free one was used. */
  | { ok: true; plan: Plan; added: boolean; exact: boolean }
  /** same: already like mine; overlap: it would sit on another of my rooms; full: no free place; missing: not in theirs */
  | { ok: false; why: "same" | "overlap" | "full" | "missing" | "nofurniture" };

/** How far from the remembered spot a new room may be pushed to find a free one, in grid units. */
const SEARCH = 24;

/** `r` would sit on another room, or swallow one: a room may stand inside another, never over one. */
function blocked(r: Rect, o: Room): boolean {
  return clash(r, o) || contains(r, o);
}

/** The free spot nearest `want`, or null. */
function freeSpot(want: Rect, rooms: Room[]): Rect | null {
  for (let d = 0; d <= SEARCH; d++) {
    for (let dy = -d; dy <= d; dy++) {
      for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        const r = { ...want, x: want.x + dx, y: want.y + dy };
        if (!rooms.some((o) => rectsOverlap(r, o))) return r;
      }
    }
  }
  return null;
}

/**
 * "I remember it like that too": takes one room of someone else's version
 * into mine. Both plans are put in the shared frame first (aligned on the
 * front door), so the room lands where that person drew it relative to the
 * door, whichever way each plan is turned.
 *
 * - A room I do not have is added under the same key (so its memories stay in
 *   it), at their spot or the nearest free one touching my rooms, with a door
 *   to each neighbour they had a door to.
 * - A room I already have takes their position and size (my name stays); it
 *   is refused when that would overlap another of my rooms.
 *
 * The result is always a valid plan, or a reason.
 */
export function adoptRoom(mine: Plan, theirs: Plan, key: string, part: AdoptPart = "room", into: string = key): Adoption {
  const alignedMine = alignPlan(mine);
  const alignedTheirs = bestFlip(alignPlan(theirs), alignedMine);
  const room = alignedTheirs.rooms.find((r) => r.key === key);
  if (!room) return { ok: false, why: "missing" };
  const back = alignTransform(mine);
  const want = unalignRect(room, back);
  // `into`: my room that is the same place as their `key` under another key (see matchRooms).
  const have = mine.rooms.find((r) => r.key === into);

  // Their furniture in this room, turned into my plan's frame, with new ids.
  const taken = new Set((mine.furniture ?? []).map((f) => f.id));
  const theirFurniture = (alignedTheirs.furniture ?? [])
    .filter((f) => f.roomKey === key)
    .map((f): FurnitureItem => {
      const back = unalignFurniture(f, alignTransform(mine));
      let id = back.id;
      for (let n = 2; taken.has(id); n++) id = `${back.id}-${n}`;
      taken.add(id);
      return { ...back, roomKey: into, id };
    });

  if (part === "furniture") {
    if (!have) return { ok: false, why: "missing" };
    if (theirFurniture.length === 0) return { ok: false, why: "nofurniture" };
    const kept = (mine.furniture ?? []).filter((f) => f.roomKey !== into);
    if (kept.length + theirFurniture.length > MAX_FURNITURE) return { ok: false, why: "full" };
    const plan: Plan = { ...mine, furniture: [...kept, ...theirFurniture] };
    return validatePlan(plan).ok ? { ok: true, plan, added: false, exact: true } : { ok: false, why: "overlap" };
  }

  let rooms: Room[];
  let exact = true;
  if (have) {
    if (have.x === want.x && have.y === want.y && have.w === want.w && have.h === want.h) return { ok: false, why: "same" };
    if (mine.rooms.some((o) => o.key !== into && blocked(want, o))) return { ok: false, why: "overlap" };
    rooms = mine.rooms.map((r) => (r.key === into ? { ...r, ...want } : r));
  } else {
    if (mine.rooms.length >= MAX_ROOMS) return { ok: false, why: "full" };
    // Exactly where they drew it, unless that ground is taken; then the nearest free ground.
    const spot = mine.rooms.some((o) => blocked(want, o)) ? freeSpot(want, mine.rooms) : want;
    if (!spot) return { ok: false, why: "full" };
    exact = spot.x === want.x && spot.y === want.y;
    rooms = [...mine.rooms, { key, name: room.name, kind: room.kind, ...spot }];
  }

  // Doors follow the room; the entrance and the other doors are kept, or moved by repairOpenings.
  let plan = repairOpenings({ ...mine, rooms });
  const neighbours = alignedTheirs.openings
    .filter((o) => o.type === "door" && o.b !== null && (o.a === key || o.b === key))
    .map((o) => (o.a === key ? o.b : o.a) as string)
    .filter((other) => plan.rooms.some((r) => r.key === other));
  let state = initialEditorState(plan);
  for (const other of neighbours) {
    const hasDoor = state.plan.openings.some(
      (o) => o.type === "door" && ((o.a === key && o.b === other) || (o.a === other && o.b === key)),
    );
    if (!hasDoor) state = editorReducer(state, { type: "toggleDoor", a: key, b: other });
  }
  plan = state.plan;
  if (!have && theirFurniture.length > 0) {
    const all = [...(plan.furniture ?? []), ...theirFurniture].slice(0, MAX_FURNITURE);
    plan = { ...plan, furniture: all };
  }
  return validatePlan(plan).ok ? { ok: true, plan, added: !have, exact } : { ok: false, why: "overlap" };
}

export interface AdoptChoice {
  /** The room in their version. */
  roomKey: string;
  /** The room of mine it lands on (the same as `roomKey` unless the two are the same place under different keys). */
  into: string;
  part: AdoptPart;
  /** The room is new to my plan. */
  add: boolean;
  result: Adoption;
}

/** The furniture of one room without ids, to tell whether two plans furnish it the same. */
function furnishing(plan: Plan, key: string): string {
  return JSON.stringify(
    (plan.furniture ?? []).filter((f) => f.roomKey === key).map((f) => [f.kind, f.label ?? "", f.u, f.v, f.rot]).sort(),
  );
}

/**
 * Everything one person's version offers my plan: for each room, the room
 * itself when it is new to me or sits elsewhere, and their furniture when
 * they furnished it differently. A choice that cannot be made says why.
 * Pass `only` to look at a single room.
 */
export function adoptChoices(mine: Plan, theirs: Plan, only?: string): AdoptChoice[] {
  const out: AdoptChoice[] = [];
  const alignedMine = alignPlan(mine);
  const aligned = bestFlip(alignPlan(theirs), alignedMine);
  // A room they drew that is plainly one of mine under another key lands on mine, not beside it.
  const same = matchRooms(aligned, alignedMine.rooms);
  for (const room of aligned.rooms) {
    const into = same.get(room.key) ?? room.key;
    if (only !== undefined && room.key !== only && into !== only) continue;
    const add = !mine.rooms.some((r) => r.key === into);
    const roomResult = adoptRoom(mine, theirs, room.key, "room", into);
    if (roomResult.ok || (roomResult.why !== "same" && roomResult.why !== "missing")) {
      out.push({ roomKey: room.key, into, part: "room", add, result: roomResult });
    }
    if (!add && (aligned.furniture ?? []).some((f) => f.roomKey === room.key)) {
      const theirsInMine = adoptRoom(mine, theirs, room.key, "furniture", into);
      const unchanged = theirsInMine.ok && furnishing(theirsInMine.plan, into) === furnishing(mine, into);
      if (!unchanged) out.push({ roomKey: room.key, into, part: "furniture", add: false, result: theirsInMine });
    }
  }
  return out;
}
