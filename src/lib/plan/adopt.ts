import { rectsOverlap, sharedWall } from "../geometry/rect.ts";
import { alignPlan, alignTransform, bestFlip, unalignRect } from "./align.ts";
import { editorReducer, initialEditorState } from "./editor.ts";
import { repairOpenings, validatePlan } from "./graph.ts";
import { MAX_ROOMS } from "./types.ts";
import type { Plan, Rect, Room } from "./types.ts";

export type Adoption =
  | { ok: true; plan: Plan; added: boolean }
  /** same: already like mine; overlap: it would sit on another of my rooms; full: no free place; missing: not in theirs */
  | { ok: false; why: "same" | "overlap" | "full" | "missing" };

/** How far from the remembered spot a new room may be pushed to find a free one, in grid units. */
const SEARCH = 24;

function touchesAny(r: Rect, rooms: Room[]): boolean {
  return rooms.some((o) => sharedWall(r, o) !== null);
}

/** The free spot nearest `want` that touches another room, or null. */
function freeSpot(want: Rect, rooms: Room[]): Rect | null {
  for (let d = 0; d <= SEARCH; d++) {
    for (let dy = -d; dy <= d; dy++) {
      for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        const r = { ...want, x: want.x + dx, y: want.y + dy };
        if (!rooms.some((o) => rectsOverlap(r, o)) && touchesAny(r, rooms)) return r;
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
export function adoptRoom(mine: Plan, theirs: Plan, key: string): Adoption {
  const alignedMine = alignPlan(mine);
  const alignedTheirs = bestFlip(alignPlan(theirs), alignedMine);
  const room = alignedTheirs.rooms.find((r) => r.key === key);
  if (!room) return { ok: false, why: "missing" };
  const back = alignTransform(mine);
  const want = unalignRect(room, back);
  const have = mine.rooms.find((r) => r.key === key);

  let rooms: Room[];
  if (have) {
    if (have.x === want.x && have.y === want.y && have.w === want.w && have.h === want.h) return { ok: false, why: "same" };
    if (mine.rooms.some((o) => o.key !== key && rectsOverlap(want, o))) return { ok: false, why: "overlap" };
    rooms = mine.rooms.map((r) => (r.key === key ? { ...r, ...want } : r));
  } else {
    if (mine.rooms.length >= MAX_ROOMS) return { ok: false, why: "full" };
    const spot = freeSpot(want, mine.rooms);
    if (!spot) return { ok: false, why: "full" };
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
  return validatePlan(plan).ok ? { ok: true, plan, added: !have } : { ok: false, why: "overlap" };
}
