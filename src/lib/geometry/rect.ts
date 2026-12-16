import type { Rect, Unit, Wall } from "../plan/types.ts";

/** A stretch of one wall, in absolute grid units: x for n/s walls, y for e/w. */
export interface WallSegment { wall: Wall; from: Unit; to: Unit }

/** True when the interiors intersect; touching edges do not count. */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** True when `inner` lies wholly inside `outer` (edges may touch) and is smaller: a room within a room. */
export function contains(outer: Rect, inner: Rect): boolean {
  return outer.x <= inner.x && outer.y <= inner.y
    && outer.x + outer.w >= inner.x + inner.w && outer.y + outer.h >= inner.y + inner.h
    && outer.w * outer.h > inner.w * inner.h;
}

/**
 * Two rooms that may not share ground: their interiors intersect and neither
 * lies wholly inside the other. A room inside a room (a pantry in a kitchen,
 * a wardrobe in a bedroom) is allowed.
 */
export function clash(a: Rect, b: Rect): boolean {
  return rectsOverlap(a, b) && !contains(a, b) && !contains(b, a);
}

/** The part of a's wall that b touches, when it is at least 1 unit long. */
export function sharedWall(a: Rect, b: Rect): WallSegment | null {
  const x0 = Math.max(a.x, b.x);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y0 = Math.max(a.y, b.y);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  if (y1 - y0 >= 1) {
    if (b.x === a.x + a.w) return { wall: "e", from: y0, to: y1 };
    if (b.x + b.w === a.x) return { wall: "w", from: y0, to: y1 };
  }
  if (x1 - x0 >= 1) {
    if (b.y + b.h === a.y) return { wall: "n", from: x0, to: x1 };
    if (b.y === a.y + a.h) return { wall: "s", from: x0, to: x1 };
  }
  return null;
}

/** Smallest rectangle holding all of them; a zero rectangle for an empty list. */
export function bounds(rects: Rect[]): Rect {
  if (rects.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.w));
  const bottom = Math.max(...rects.map((r) => r.y + r.h));
  return { x, y, w: right - x, h: bottom - y };
}

export function centre(r: Rect): { x: number; y: number } {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** The point at `offset` (0..1, from the top or left end) along a wall of r. */
export function wallPoint(r: Rect, wall: Wall, offset: number): { x: number; y: number } {
  if (wall === "n" || wall === "s") {
    return { x: r.x + offset * r.w, y: wall === "n" ? r.y : r.y + r.h };
  }
  return { x: wall === "w" ? r.x : r.x + r.w, y: r.y + offset * r.h };
}

/** Where the middle of a segment sits along r's wall, as an offset 0..1. */
export function segmentOffset(r: Rect, seg: WallSegment): number {
  const mid = (seg.from + seg.to) / 2;
  return seg.wall === "n" || seg.wall === "s" ? (mid - r.x) / r.w : (mid - r.y) / r.h;
}
