import type { Rect, Room, Unit, Wall } from "../plan/types.ts";
import { rectsOverlap } from "./rect.ts";

const MIN_SIDE = 2;

/** Moves one wall outwards by d (inwards when negative). */
function grow<T extends Rect>(r: T, wall: Wall, d: Unit): T {
  if (wall === "n") return { ...r, y: r.y - d, h: r.h + d };
  if (wall === "s") return { ...r, h: r.h + d };
  if (wall === "w") return { ...r, x: r.x - d, w: r.w + d };
  return { ...r, w: r.w + d };
}

/**
 * How far the wall must move outwards to sit on a facing neighbour wall:
 * 1 closes a one-unit gap, -1 backs out of a one-unit overlap, 0 = no snap.
 */
function pull(r: Rect, wall: Wall, others: Rect[]): Unit {
  let found = 0;
  for (const o of others) {
    const alongside = wall === "n" || wall === "s"
      ? r.x < o.x + o.w && o.x < r.x + r.w
      : r.y < o.y + o.h && o.y < r.y + r.h;
    if (!alongside) continue;
    const gap =
      wall === "e" ? o.x - (r.x + r.w)
      : wall === "w" ? r.x - (o.x + o.w)
      : wall === "s" ? o.y - (r.y + r.h)
      : r.y - (o.y + o.h);
    if (gap === -1) return -1;
    if (gap === 1) found = 1;
  }
  return found;
}

function settle(room: Room, others: Room[]): Room | null {
  if (room.w < MIN_SIDE || room.h < MIN_SIDE) return null;
  return others.some((o) => rectsOverlap(room, o)) ? null : room;
}

/** Moves a room on the whole-unit grid; null when it would overlap. */
export function snapMove(room: Room, dx: Unit, dy: Unit, others: Room[]): Room | null {
  const rest = others.filter((o) => o.key !== room.key);
  let moved: Room = { ...room, x: Math.round(room.x + dx), y: Math.round(room.y + dy) };
  moved = { ...moved, x: moved.x + (pull(moved, "e", rest) || -pull(moved, "w", rest)) };
  moved = { ...moved, y: moved.y + (pull(moved, "s", rest) || -pull(moved, "n", rest)) };
  return settle(moved, rest);
}

/**
 * Moves one wall of a room: positive delta pushes it outwards (the room
 * grows), negative pulls it in. Null when the room would overlap another or
 * become smaller than 2 x 2.
 */
export function snapResize(room: Room, wall: Wall, delta: Unit, others: Room[]): Room | null {
  const rest = others.filter((o) => o.key !== room.key);
  const sized = grow(room, wall, Math.round(delta));
  return settle(grow(sized, wall, pull(sized, wall, rest)), rest);
}
