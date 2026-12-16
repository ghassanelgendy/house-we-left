import { rectsOverlap } from "../geometry/rect.ts";
import type { Rect, Room } from "./types.ts";

export type ResizeHandle = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";

/** Minimum side length (in grid units) for free-shape room resizing (allows thin hallways). */
export const MIN_DYNAMIC_SIDE = 0.5;

/** Default snap increment (in grid units) for drag-and-pull resizing. */
export const RESIZE_SNAP_STEP = 0.5;

const round2 = (v: number): number => Math.round(v * 100) / 100;

const snapTo = (v: number, step: number): number =>
  step > 0 ? round2(Math.round(v / step) * step) : round2(v);

/** Clamps a room rectangle to at least `minSide` on each axis independently (no aspect lock). */
export function clampRoomRect(rect: Rect, minSide: number = MIN_DYNAMIC_SIDE): Rect {
  const min = Math.max(minSide, 0.1);
  return {
    x: round2(rect.x),
    y: round2(rect.y),
    w: round2(Math.max(rect.w, min)),
    h: round2(Math.max(rect.h, min)),
  };
}

/**
 * Computes the resized rectangle for a room pulled by an edge or corner handle.
 * Width and height are clamped independently to `minSide` so hallways can be
 * pulled super thin and tall (e.g. 0.5 x 5+) or wide and narrow.
 */
export function resizeRoomRect(
  origin: Rect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  options?: { minSide?: number; step?: number },
): Rect {
  const min = Math.max(options?.minSide ?? MIN_DYNAMIC_SIDE, 0.1);
  const step = options?.step ?? RESIZE_SNAP_STEP;
  const sdx = snapTo(dx, step);
  const sdy = snapTo(dy, step);

  let left = origin.x;
  let right = origin.x + origin.w;
  let top = origin.y;
  let bottom = origin.y + origin.h;

  if (handle.includes("w")) left = Math.min(origin.x + sdx, right - min);
  if (handle.includes("e")) right = Math.max(origin.x + origin.w + sdx, left + min);
  if (handle.includes("n")) top = Math.min(origin.y + sdy, bottom - min);
  if (handle.includes("s")) bottom = Math.max(origin.y + origin.h + sdy, top + min);

  return {
    x: round2(left),
    y: round2(top),
    w: round2(right - left),
    h: round2(bottom - top),
  };
}

/**
 * Resizes `room` by dragging `handle` by `(dx, dy)` grid units.
 * Returns `null` if the resulting rectangle overlaps any other room.
 */
export function resizeRoom(
  room: Room,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  others: Room[],
  options?: { minSide?: number; step?: number },
): Room | null {
  const next = resizeRoomRect(room, handle, dx, dy, options);
  const overlaps = others.some((o) => o.key !== room.key && rectsOverlap(next, o));
  return overlaps ? null : { ...room, ...next };
}