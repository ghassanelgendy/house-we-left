import { centre } from "../geometry/rect.ts";
import { translate } from "../i18n/index.ts";
import { alignPlan, bestFlip } from "./align.ts";
import { matchRooms, renameRooms } from "./match.ts";
import type { House, Locale, Plan, Rect, Room } from "./types.ts";

/**
 * Where a room sits, seen from the middle of the entrance room of an aligned
 * plan (entrance at the bottom): ahead = further up the page (smaller y).
 */
export type Side = "left" | "right" | "ahead" | "behind" | "same";

export type RoomDiff = {
  roomKey: string;
  inA: boolean;
  inB: boolean;
  sideA: Side | null;
  sideB: Side | null;
  /** Distance between the room's centres in the two plans; null unless in both. */
  centreOffset: number | null;
};

/** Rooms whose centres are at least this far apart count as moved. */
const MOVED_UNITS = 2;
/** A room drawn at least this many times larger by area counts as "much bigger". */
const MUCH_BIGGER = 2;
const MAX_QUESTIONS = 3;

function roomOf(plan: Plan, key: string): Room | undefined {
  return plan.rooms.find((r) => r.key === key);
}

/** The room holding the entrance; the first room when the plan has no entrance. */
function anchorRoom(plan: Plan): Room | undefined {
  const entrance = plan.openings.find((o) => o.type === "entrance");
  return (entrance && roomOf(plan, entrance.a)) ?? plan.rooms[0];
}

/** Dominant direction of the room's centre from the entrance room's centre. */
function sideOf(plan: Plan, key: string): Side | null {
  const room = roomOf(plan, key);
  const anchor = anchorRoom(plan);
  if (!room || !anchor) return null;
  const from = centre(anchor);
  const to = centre(room);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return "same";
  // An exact diagonal counts as ahead or behind.
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "left" : "right";
  return dy < 0 ? "ahead" : "behind";
}

/** The middle value; for an even count, the lower of the two middle values. */
function lowerMedian(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * How many versions put a room in roughly the same place. The plans must be
 * aligned already (see `alignedVersions`).
 *
 * The reference rectangle is the median of x, of y, of w and of h, each taken
 * on its own across the plans that contain the room (lower median for an even
 * count). A plan agrees when its rectangle overlaps the reference by at least
 * half of the reference's area. `total` counts every plan, including those
 * without the room. A room in no plan gives agree 0 and a null reference.
 */
export function agreement(
  plans: Plan[],
  roomKey: string,
): { agree: number; total: number; reference: Rect | null } {
  const rects = plans.map((p) => roomOf(p, roomKey)).filter((r) => r !== undefined);
  if (rects.length === 0) return { agree: 0, total: plans.length, reference: null };
  const reference: Rect = {
    x: lowerMedian(rects.map((r) => r.x)),
    y: lowerMedian(rects.map((r) => r.y)),
    w: lowerMedian(rects.map((r) => r.w)),
    h: lowerMedian(rects.map((r) => r.h)),
  };
  const half = (reference.w * reference.h) / 2;
  const agree = rects.filter((r) => overlapArea(r, reference) >= half).length;
  return { agree, total: plans.length, reference };
}

/**
 * The rooms two aligned plans disagree about: a room in only one of them, a
 * room on a different side of the entrance room, or a room whose centre moved
 * by 2 units or more. Rooms come in `a`'s order, then rooms only in `b`.
 */
export function diffPlans(a: Plan, b: Plan): RoomDiff[] {
  const keys = [...new Set([...a.rooms, ...b.rooms].map((r) => r.key))];
  const diffs: RoomDiff[] = [];
  for (const roomKey of keys) {
    const ra = roomOf(a, roomKey);
    const rb = roomOf(b, roomKey);
    const sideA = sideOf(a, roomKey);
    const sideB = sideOf(b, roomKey);
    let centreOffset: number | null = null;
    if (ra && rb) {
      const ca = centre(ra);
      const cb = centre(rb);
      centreOffset = Math.hypot(ca.x - cb.x, ca.y - cb.y);
    }
    if (ra && rb && sideA === sideB && (centreOffset ?? 0) < MOVED_UNITS) continue;
    diffs.push({ roomKey, inA: ra !== undefined, inB: rb !== undefined, sideA, sideB, centreOffset });
  }
  return diffs;
}

/**
 * Every version in the shared frame: aligned on its entrance, then mirrored
 * when that brings it closer to the owner's version (the version of the first
 * member with role "owner"; the first version when there is none).
 */
/** Where one version stands on a room: at the agreed place, elsewhere, or not drawn. */
export type Stance = "agrees" | "differs" | "absent";

/**
 * Each plan's stance on a room, in the order given, by the same rule as
 * `agreement` (the plans must be aligned already).
 */
export function stances(plans: Plan[], roomKey: string): Stance[] {
  const { reference } = agreement(plans, roomKey);
  return plans.map((plan) => {
    const room = roomOf(plan, roomKey);
    if (!room || !reference) return "absent";
    return overlapArea(room, reference) >= (reference.w * reference.h) / 2 ? "agrees" : "differs";
  });
}

/**
 * The room the versions disagree about most: the most versions that drew it
 * away from the agreed place; ties go to the room that appears first. Null
 * when there are no rooms.
 */
export function mostContested(plans: Plan[]): string | null {
  const keys = [...new Set(plans.flatMap((p) => p.rooms.map((r) => r.key)))];
  let best: string | null = null;
  let most = -1;
  for (const key of keys) {
    const away = stances(plans, key).filter((s) => s === "differs").length;
    if (away > most) {
      most = away;
      best = key;
    }
  }
  return best;
}

/**
 * Every version in the shared frame. With `unify`, rooms drawn separately by
 * different people that are plainly the same room (a hall 1 wide and a hall 2
 * wide, in the same place) are given one key, the key the first version to
 * draw it used, so they are compared as one room and not as two.
 */
export function alignedVersions(house: House, unify = false): { memberId: string; plan: Plan }[] {
  const aligned = house.versions.map((v) => ({ memberId: v.memberId, plan: alignPlan(v.plan) }));
  const owner = house.members.find((m) => m.role === "owner");
  const reference = aligned.find((v) => v.memberId === owner?.id) ?? aligned[0];
  if (!reference) return [];
  const placed = aligned.map((v) => (v === reference ? v : { ...v, plan: bestFlip(v.plan, reference.plan) }));
  if (!unify) return placed;
  // The reference first, then the others in turn, each matched against every room seen so far.
  const pool: Room[] = [...reference.plan.rooms];
  const order = [reference, ...placed.filter((v) => v.memberId !== reference.memberId)];
  const done = new Map<string, Plan>();
  for (const v of order) {
    const plan = v === reference ? v.plan : renameRooms(v.plan, matchRooms(v.plan, pool));
    done.set(v.memberId, plan);
    for (const r of plan.rooms) if (!pool.some((p) => p.key === r.key)) pool.push(r);
  }
  return placed.map((v) => ({ ...v, plan: done.get(v.memberId) ?? v.plan }));
}

type Candidate = {
  roomKey: string;
  /** 0 = different sides, 1 = only one person drew it, 2 = very different size. */
  rank: number;
  /** Larger means more contested, within one rank. */
  weight: number;
  order: number;
  template: string;
  vars: Record<string, string>;
};

/**
 * Up to three questions about the rooms relatives remember differently, for
 * the join page and contested rooms. Nobody is framed as wrong: each question
 * states what people remember and asks the reader for their own memory.
 *
 * Each room gets at most one question, the first that applies of:
 * rooms on different sides of the entrance room for different members; rooms
 * only one member drew; rooms one member drew at least twice as large as
 * another. Within a kind the most contested room comes first (more versions
 * away from the agreed place, or the larger size ratio; ties by where the room
 * first appears in the versions). The list takes the top room of each kind in
 * that order, then the runners-up, so the three questions are varied.
 *
 * `names` replaces stored names with display names for the reader's language
 * (room names by room key, member names by member id). The templates put room
 * names in quotation marks, so any free-text name reads correctly mid-sentence.
 */
export function questionsFromDiff(
  house: House,
  locale: Locale,
  names?: { room?: Record<string, string>; member?: Record<string, string> },
): { roomKey: string; text: string }[] {
  const versions = alignedVersions(house, true);
  if (versions.length < 2) return [];
  const plans = versions.map((v) => v.plan);
  const nameOf = (memberId: string): string =>
    names?.member?.[memberId] ??
    house.members.find((m) => m.id === memberId)?.displayName ?? memberId;
  /** The room's name in the first version that contains it. */
  const roomName = (key: string): string => {
    const given = names?.room?.[key];
    if (given !== undefined) return given;
    for (const plan of plans) {
      const room = roomOf(plan, key);
      if (room) return room.name;
    }
    return key;
  };
  const anchorKey = anchorRoom(plans[0])?.key;
  const keys = [...new Set(plans.flatMap((p) => p.rooms.map((r) => r.key)))];

  const candidates: Candidate[] = [];
  keys.forEach((roomKey, order) => {
    const holders = versions.filter((v) => roomOf(v.plan, roomKey));
    const room = roomName(roomKey);
    const first = holders[0];
    const firstSide = sideOf(first.plan, roomKey);
    const otherSide = holders.find((v) => sideOf(v.plan, roomKey) !== firstSide);
    if (otherSide && anchorKey !== undefined && roomKey !== anchorKey) {
      candidates.push({
        roomKey, rank: 0, order, template: "layers.q_sides",
        weight: holders.length - agreement(plans, roomKey).agree,
        vars: {
          a: nameOf(first.memberId), b: nameOf(otherSide.memberId), room,
          anchor: roomName(anchorKey),
        },
      });
      return;
    }
    if (holders.length === 1) {
      candidates.push({
        roomKey, rank: 1, order, weight: 0, template: "layers.q_only",
        vars: { a: nameOf(first.memberId), room },
      });
      return;
    }
    const area = (v: { plan: Plan }): number => {
      const r = roomOf(v.plan, roomKey);
      return r ? r.w * r.h : 0;
    };
    // The first holder wins a tie, so the choice does not depend on sort order.
    const biggest = holders.reduce((best, v) => (area(v) > area(best) ? v : best));
    const smallest = holders.reduce((best, v) => (area(v) < area(best) ? v : best));
    const ratio = area(biggest) / area(smallest);
    if (ratio >= MUCH_BIGGER) {
      candidates.push({
        roomKey, rank: 2, order, weight: ratio, template: "layers.q_size",
        vars: { a: nameOf(biggest.memberId), b: nameOf(smallest.memberId), room },
      });
    }
  });

  candidates.sort((p, q) => p.rank - q.rank || q.weight - p.weight || p.order - q.order);
  // Take the most contested room of each kind before the runner-up of any kind,
  // so one kind of disagreement does not crowd out the others.
  const turn = new Map<Candidate, number>();
  const seen = [0, 0, 0];
  for (const c of candidates) turn.set(c, seen[c.rank]++);
  candidates.sort((p, q) => (turn.get(p) ?? 0) - (turn.get(q) ?? 0));
  return candidates.slice(0, MAX_QUESTIONS).map((c) => ({
    roomKey: c.roomKey,
    text: translate(locale, c.template, c.vars),
  }));
}

export type RoomSpatialSummary = {
  /** Number of visible plans considered. */
  visibleCount: number;
  /** Number of visible plans that include this room. */
  drawnCount: number;
  /** Number of visible plans that agree with the reference placement. */
  agreeCount: number;
  /** Number of visible plans that place this room differently. */
  differCount: number;
  /** Number of visible plans that do not draw this room. */
  missingCount: number;
  /** Max Euclidean distance between any two drawn room centres (grid units, rounded to 1 decimal). */
  centreSpread: number;
};

/**
 * Grounded spatial disagreement summary for one room across the currently
 * visible aligned plans.
 */
export function roomSpatialSummary(plans: Plan[], roomKey: string): RoomSpatialSummary {
  const rects = plans.map((p) => roomOf(p, roomKey)).filter((r): r is Room => r !== undefined);
  const stand = stances(plans, roomKey);
  const agreeCount = stand.filter((s) => s === "agrees").length;
  const differCount = stand.filter((s) => s === "differs").length;
  const missingCount = stand.filter((s) => s === "absent").length;
  let maxDist = 0;
  for (let i = 0; i < rects.length; i++) {
    const ci = centre(rects[i]);
    for (let j = i + 1; j < rects.length; j++) {
      const cj = centre(rects[j]);
      const d = Math.hypot(ci.x - cj.x, ci.y - cj.y);
      if (d > maxDist) maxDist = d;
    }
  }
  const centreSpread = Math.round(maxDist * 10) / 10;
  return {
    visibleCount: plans.length,
    drawnCount: rects.length,
    agreeCount,
    differCount,
    missingCount,
    centreSpread,
  };
}
