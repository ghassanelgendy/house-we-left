import { centre } from "../geometry/rect.ts";
import type { Plan, Room } from "./types.ts";

function area(r: Room): number {
  return r.w * r.h;
}

function overlap(a: Room, b: Room): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function plain(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** How alike two rooms of different people are, or 0 when they cannot be the same room. */
export function likeness(a: Room, b: Room): number {
  const sameName = plain(a.name) !== "" && plain(a.name) === plain(b.name);
  // "other" says nothing about what a room is, so only its name can tie it to another.
  const sameKind = a.kind === b.kind && a.kind !== "other";
  if (!sameName && !sameKind) return 0;
  // Containment, not overlap over union: a 1x6 hall inside a 2x6 hall is the whole smaller room.
  const inside = overlap(a, b) / Math.min(area(a), area(b));
  const ca = centre(a);
  const cb = centre(b);
  const apart = Math.hypot(ca.x - cb.x, ca.y - cb.y);
  // Rooms that do not touch the same ground count only when they are close by for their size.
  const near = apart <= 1 + 0.5 * Math.sqrt(Math.min(area(a), area(b)));
  if (inside < 0.4 && !near) return 0;
  // Very different shapes of the same kind (a hall and a long corridor) are still allowed, but rank lower.
  const ratio = Math.min(area(a), area(b)) / Math.max(area(a), area(b));
  return inside + (sameName ? 0.5 : 0) + (sameKind ? 0.25 : 0) + 0.1 * ratio - 0.02 * apart;
}

/**
 * Which room of `plan` is the same place as which room of `pool`, when they
 * were drawn separately (so they have different keys) and are not the same
 * size: both plans must already be in the shared frame (see `alignPlan` and
 * `bestFlip`). Rooms that already share a key are left alone. Each room is
 * used once; the best pairs are taken first. Returns plan key to pool key.
 */
export function matchRooms(plan: Plan, pool: Room[]): Map<string, string> {
  const poolKeys = new Set(pool.map((r) => r.key));
  const planKeys = new Set(plan.rooms.map((r) => r.key));
  const loose = plan.rooms.filter((r) => !poolKeys.has(r.key));
  const free = pool.filter((r) => !planKeys.has(r.key));
  const pairs: { from: Room; to: Room; score: number }[] = [];
  for (const from of loose) {
    for (const to of free) {
      const score = likeness(from, to);
      if (score > 0) pairs.push({ from, to, score });
    }
  }
  pairs.sort((x, y) => y.score - x.score);
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const { from, to } of pairs) {
    if (out.has(from.key) || used.has(to.key)) continue;
    out.set(from.key, to.key);
    used.add(to.key);
  }
  return out;
}

/** A copy of the plan with some room keys renamed everywhere they appear. */
export function renameRooms(plan: Plan, rename: Map<string, string>): Plan {
  if (rename.size === 0) return plan;
  const to = (k: string) => rename.get(k) ?? k;
  return {
    rooms: plan.rooms.map((r) => ({ ...r, key: to(r.key) })),
    openings: plan.openings.map((o) => ({ ...o, a: to(o.a), b: o.b === null ? null : to(o.b) })),
    ...(plan.furniture ? { furniture: plan.furniture.map((f) => ({ ...f, roomKey: to(f.roomKey) })) } : {}),
  };
}
