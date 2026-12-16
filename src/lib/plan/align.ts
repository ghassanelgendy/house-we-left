import { bounds, centre, wallPoint } from "../geometry/rect.ts";
import type { FurnitureItem, Opening, Plan, Room, Wall } from "./types.ts";

/**
 * Offsets are kept to six decimals. Turning and mirroring compute `1 - offset`,
 * which leaves floating-point dust (1 - (1 - 0.1) is not 0.1); rounding makes
 * the result the same whichever way a plan was turned before it was aligned.
 */
function tidyOffset(offset: number): number {
  return Math.round(offset * 1e6) / 1e6;
}

/** Where each wall ends up after a quarter turn clockwise on the page (y grows down). */
const TURNED: Record<Wall, Wall> = { n: "e", e: "s", s: "w", w: "n" };
const MIRRORED: Record<Wall, Wall> = { n: "n", e: "w", s: "s", w: "e" };

/** One quarter turn clockwise about the origin: the point (x, y) goes to (-y, x). */
function quarterTurn(p: Plan): Plan {
  const furniture: FurnitureItem[] | undefined = p.furniture?.map((f) => ({
    ...f,
    u: tidyOffset(1 - f.v),
    v: tidyOffset(f.u),
    rot: ((f.rot + 90) % 360) as FurnitureItem["rot"],
  }));
  return {
    // `0 - n` rather than `-n`, so a zero stays a plain 0 and never becomes -0.
    rooms: p.rooms.map((r) => ({ ...r, x: 0 - (r.y + r.h), y: r.x, w: r.h, h: r.w })),
    openings: p.openings.map((o) => ({
      ...o,
      wall: TURNED[o.wall],
      // The left end of an n/s wall becomes the top end of an e/w wall, but the
      // top end of an e/w wall becomes the RIGHT end of an n/s wall.
      offset: o.wall === "e" || o.wall === "w" ? tidyOffset(1 - o.offset) : o.offset,
    })),
    ...(furniture !== undefined ? { furniture } : {}),
  };
}

function shift(p: Plan, dx: number, dy: number): Plan {
  return {
    rooms: p.rooms.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy })),
    openings: p.openings.map((o) => ({ ...o })),
    ...(p.furniture !== undefined ? { furniture: p.furniture.map((f) => ({ ...f })) } : {}),
  };
}

function entranceOf(p: Plan): { opening: Opening; room: Room } | null {
  for (const opening of p.openings) {
    if (opening.type !== "entrance") continue;
    const room = p.rooms.find((r) => r.key === opening.a);
    if (room) return { opening, room };
  }
  return null;
}

/** Midpoint of the entrance on its wall, or null when the plan has no entrance. */
export function entranceMidpoint(p: Plan): { x: number; y: number } | null {
  const e = entranceOf(p);
  return e ? wallPoint(e.room, e.opening.wall, e.opening.offset) : null;
}

/**
 * Puts a plan in the shared frame used to compare versions: turned in 90°
 * steps until the entrance is on the south (bottom) wall of its room, then
 * moved by whole units so the entrance midpoint sits at the origin.
 *
 * Rounding rule: the midpoint's y is always a whole number, so it lands exactly
 * on 0. Its x can be fractional (offset × width); the plan moves by
 * `-Math.round(x)`, which leaves the midpoint's x in [-0.5, 0.5) (a midpoint
 * at exactly .5 ends at -0.5). Coordinates stay whole numbers.
 *
 * Every offset is rounded to six decimals. A plan with no entrance is not
 * turned; it is moved so the top-left of its bounds is the origin.
 * Never changes its argument.
 */
export function alignPlan(p: Plan): Plan {
  let plan: Plan = {
    rooms: p.rooms.map((r) => ({ ...r })),
    openings: p.openings.map((o) => ({ ...o, offset: tidyOffset(o.offset) })),
    ...(p.furniture !== undefined ? { furniture: p.furniture.map((f) => ({ ...f })) } : {}),
  };
  for (let turns = 0; turns < 3; turns++) {
    const e = entranceOf(plan);
    if (!e || e.opening.wall === "s") break;
    plan = quarterTurn(plan);
  }
  const mid = entranceMidpoint(plan);
  if (mid) return shift(plan, 0 - Math.round(mid.x), 0 - Math.round(mid.y));
  const b = bounds(plan.rooms);
  return shift(plan, 0 - b.x, 0 - b.y);
}

/** Nearest whole number; exact halves go to the even neighbour. */
function roundHalfEven(v: number): number {
  const floor = Math.floor(v);
  const rest = v - floor;
  if (rest < 0.5) return floor;
  if (rest > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

/**
 * Mirrors an aligned plan left-to-right about the vertical line through its
 * entrance midpoint. East and west walls swap; offsets on north and south
 * walls become `1 - offset` (kept to six decimals).
 *
 * To keep whole-number coordinates the mirror line is snapped to the nearest
 * half unit: a room at x with width w moves to `k - (x + w)`, where k is twice
 * the midpoint's x rounded to a whole number (halves to even, so that flipping
 * twice gives back the same plan for offsets of up to six decimals). A plan
 * with no entrance is mirrored about the middle of its bounds.
 * Never changes its argument.
 */
export function flipPlan(p: Plan): Plan {
  const mid = entranceMidpoint(p);
  const b = bounds(p.rooms);
  const k = mid ? roundHalfEven(2 * mid.x) : 2 * b.x + b.w;
  const furniture: FurnitureItem[] | undefined = p.furniture?.map((f) => ({
    ...f,
    u: tidyOffset(1 - f.u),
    rot: ((360 - f.rot) % 360) as FurnitureItem["rot"],
  }));
  return {
    rooms: p.rooms.map((r) => ({ ...r, x: k - (r.x + r.w) })),
    openings: p.openings.map((o) => ({
      ...o,
      wall: MIRRORED[o.wall],
      offset: o.wall === "n" || o.wall === "s" ? tidyOffset(1 - o.offset) : o.offset,
    })),
    ...(furniture !== undefined ? { furniture } : {}),
  };
}

/** Summed distance between the centres of rooms that both plans contain. */
function centreDistance(p: Plan, reference: Plan): number {
  let sum = 0;
  for (const room of p.rooms) {
    const other = reference.rooms.find((r) => r.key === room.key);
    if (!other) continue;
    const a = centre(room);
    const b = centre(other);
    sum += Math.hypot(a.x - b.x, a.y - b.y);
  }
  return sum;
}

/**
 * Both plans are already aligned. Returns the mirrored plan only when that
 * strictly lowers the summed centre distance to the reference over the rooms
 * both contain; otherwise returns `p` itself.
 */
export function bestFlip(p: Plan, reference: Plan): Plan {
  const flipped = flipPlan(p);
  return centreDistance(flipped, reference) < centreDistance(p, reference) ? flipped : p;
}

/**
 * A plan part of the way from `a` (t = 0) to `b` (t = 1), for animating
 * between two people's versions. `t` is clamped to 0..1.
 *
 * Rooms in both plans move in a straight line, so their x, y, w and h MAY BE
 * FRACTIONAL here: the result is for drawing and is not a valid stored plan
 * except at t = 0 and t = 1, where it deep-equals `a` and `b`. Rooms only in
 * `a` are kept while t < 0.5 and rooms only in `b` appear from t >= 0.5 (the
 * caller fades them). Names, kinds, room order and openings come from `a`
 * while t < 0.5 and from `b` afterwards.
 */
export function interpolate(a: Plan, b: Plan, t: number): Plan {
  const k = Number.isNaN(t) ? 0 : Math.min(1, Math.max(0, t));
  const early = k < 0.5;
  const lead = early ? a : b;
  const other = early ? b : a;
  const mix = (from: number, to: number): number => from + (to - from) * k;
  return {
    rooms: lead.rooms.map((room) => {
      const twin = other.rooms.find((r) => r.key === room.key);
      if (!twin) return { ...room };
      const [ra, rb] = early ? [room, twin] : [twin, room];
      return {
        ...room,
        x: mix(ra.x, rb.x), y: mix(ra.y, rb.y), w: mix(ra.w, rb.w), h: mix(ra.h, rb.h),
      };
    }),
    openings: lead.openings.map((o) => ({ ...o })),
    ...(lead.furniture !== undefined ? { furniture: lead.furniture.map((f) => ({ ...f })) } : {}),
  };
}

/** How `alignPlan` moved a plan: quarter turns clockwise, then a shift by whole units. */
export interface AlignTransform { turns: number; dx: number; dy: number }

/** The turns and shift `alignPlan(p)` applies, so a rectangle in the aligned frame can be brought back. */
export function alignTransform(p: Plan): AlignTransform {
  let plan: Plan = p;
  let turns = 0;
  for (; turns < 3; turns++) {
    const e = entranceOf(plan);
    if (!e || e.opening.wall === "s") break;
    plan = quarterTurn(plan);
  }
  const mid = entranceMidpoint(plan);
  if (mid) return { turns, dx: 0 - Math.round(mid.x), dy: 0 - Math.round(mid.y) };
  const b = bounds(plan.rooms);
  return { turns, dx: 0 - b.x, dy: 0 - b.y };
}

/** A rectangle from the aligned frame, put back where it belongs in the plan that was aligned. */
export function unalignRect(r: { x: number; y: number; w: number; h: number }, t: AlignTransform) {
  let rect = { x: r.x - t.dx, y: r.y - t.dy, w: r.w, h: r.h };
  for (let i = 0; i < t.turns; i++) {
    // The inverse of one quarter turn (x, y, w, h) -> (-(y + h), x, h, w).
    rect = { x: rect.y, y: 0 - rect.x - rect.w, w: rect.h, h: rect.w };
  }
  return rect;
}

/** A furniture item from the aligned frame, put back the way the aligned plan was turned from. */
export function unalignFurniture(f: FurnitureItem, t: AlignTransform): FurnitureItem {
  let item = { ...f };
  for (let i = 0; i < t.turns; i++) {
    // The inverse of one quarter turn: (u, v, rot) -> (v, 1 - u, rot - 90).
    item = { ...item, u: tidyOffset(item.v), v: tidyOffset(1 - item.u), rot: ((item.rot + 270) % 360) as FurnitureItem["rot"] };
  }
  return item;
}
