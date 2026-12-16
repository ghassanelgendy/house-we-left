import type { Rect, Room, Unit, Wall } from "../plan/types.ts";
import { MIN_ROOM_SIDE } from "../plan/graph.ts";
import { clash, contains } from "./rect.ts";

/** Moves one wall outwards by d (inwards when negative). */
function grow<T extends Rect>(r: T, wall: Wall, d: Unit): T {
  if (wall === "n") return { ...r, y: r.y - d, h: r.h + d };
  if (wall === "s") return { ...r, h: r.h + d };
  if (wall === "w") return { ...r, x: r.x - d, w: r.w + d };
  return { ...r, w: r.w + d };
}

/** Distances from the wall out to each neighbour wall that faces it (negative = overlap). */
function gaps(r: Rect, wall: Wall, others: Rect[]): Unit[] {
  const found: Unit[] = [];
  for (const o of others) {
    const alongside = wall === "n" || wall === "s"
      ? r.x < o.x + o.w && o.x < r.x + r.w
      : r.y < o.y + o.h && o.y < r.y + r.h;
    if (!alongside) continue;
    found.push(
      wall === "e" ? o.x - (r.x + r.w)
      : wall === "w" ? r.x - (o.x + o.w)
      : wall === "s" ? o.y - (r.y + r.h)
      : r.y - (o.y + o.h),
    );
  }
  return found;
}

/** True when the wall already sits flush on a neighbour wall. */
function flush(r: Rect, wall: Wall, others: Rect[]): boolean {
  return gaps(r, wall, others).includes(0);
}

/**
 * How far the wall must move outwards to sit on a facing neighbour wall:
 * 1 closes a one-unit gap, -1 backs out of a one-unit overlap, 0 = no snap.
 * A wall that is already flush on any neighbour counts as snapped and stays.
 */
function pull(r: Rect, wall: Wall, others: Rect[]): Unit {
  const found = gaps(r, wall, others);
  if (found.includes(0)) return 0;
  if (found.includes(-1)) return -1;
  return found.includes(1) ? 1 : 0;
}

/** Snap shift along one axis: `far` is the e or s wall, `near` the w or n wall. */
function shift(r: Rect, far: Wall, near: Wall, others: Rect[]): Unit {
  // A room already flush on either side stays put: a shift would pull it off that wall.
  if (flush(r, far, others) || flush(r, near, others)) return 0;
  return pull(r, far, others) || -pull(r, near, others);
}

/**
 * A room may be put inside another, but never swallows one by moving or
 * growing over it: it can only keep the rooms it already held.
 */
function settle(room: Room, others: Room[], before: Room): Room | null {
  if (room.w < MIN_ROOM_SIDE || room.h < MIN_ROOM_SIDE) return null;
  if (others.some((o) => contains(room, o) && !contains(before, o))) return null;
  return others.some((o) => clash(room, o)) ? null : room;
}

/** Moves a room on the whole-unit grid; null when it would overlap. */
export function snapMove(room: Room, dx: Unit, dy: Unit, others: Room[]): Room | null {
  const rest = others.filter((o) => o.key !== room.key);
  let moved: Room = { ...room, x: Math.round(room.x + dx), y: Math.round(room.y + dy) };
  // Walls snap to neighbours, not to the room it sits in or the rooms it holds.
  const near = rest.filter((o) => !contains(o, moved) && !contains(moved, o));
  moved = { ...moved, x: moved.x + shift(moved, "e", "w", near) };
  moved = { ...moved, y: moved.y + shift(moved, "s", "n", near) };
  return settle(moved, rest, room);
}

/**
 * Moves one wall of a room: positive delta pushes it outwards (the room
 * grows), negative pulls it in. Null when the room would overlap another or
 * become smaller than 2 x 2.
 */
export function snapResize(room: Room, wall: Wall, delta: Unit, others: Room[]): Room | null {
  const rest = others.filter((o) => o.key !== room.key);
  const sized = grow(room, wall, Math.round(delta));
  const near = rest.filter((o) => !contains(o, sized) && !contains(sized, o));
  return settle(grow(sized, wall, pull(sized, wall, near)), rest, room);
}
