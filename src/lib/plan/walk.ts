import { centre, wallPoint } from "../geometry/rect.ts";
import type { Opening, Plan } from "./types.ts";

interface Step { to: string; door: Opening }

/** Doors between two rooms of the plan, usable from either side. */
function doorSteps(plan: Plan): Map<string, Step[]> {
  const steps = new Map<string, Step[]>(plan.rooms.map((r) => [r.key, []]));
  for (const door of plan.openings) {
    if (door.type !== "door" || door.b === null) continue;
    const a = steps.get(door.a);
    const b = steps.get(door.b);
    if (!a || !b) continue;
    a.push({ to: door.b, door });
    b.push({ to: door.a, door });
  }
  return steps;
}

/** Breadth-first from `start`; maps each reached room to the step that reached it. */
function explore(plan: Plan, start: string): Map<string, { from: string; door: Opening } | null> {
  const steps = doorSteps(plan);
  const reached = new Map<string, { from: string; door: Opening } | null>();
  if (!steps.has(start)) return reached;
  reached.set(start, null);
  const queue = [start];
  for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
    for (const step of steps.get(key) ?? []) {
      if (reached.has(step.to)) continue;
      reached.set(step.to, { from: key, door: step.door });
      queue.push(step.to);
    }
  }
  return reached;
}

/** Rooms that can be walked to through doors from the entrance room, nearest first. */
export function reachableKeys(plan: Plan): string[] {
  const entrance = plan.openings.find((o) => o.type === "entrance");
  const start = entrance?.a ?? plan.rooms[0]?.key;
  return start === undefined ? [] : [...explore(plan, start).keys()];
}

/** Every room key: the walkable ones breadth-first from the entrance, then the rest. */
export function walkOrder(plan: Plan): string[] {
  const reached = reachableKeys(plan);
  const seen = new Set(reached);
  return [...reached, ...plan.rooms.map((r) => r.key).filter((k) => !seen.has(k))];
}

/** Waypoints from one room's centre to another's, passing through each door on the way. */
export function walkPath(plan: Plan, fromKey: string, toKey: string): { x: number; y: number }[] {
  const rooms = new Map(plan.rooms.map((r) => [r.key, r]));
  const from = rooms.get(fromKey);
  const to = rooms.get(toKey);
  if (!from || !to) return [];
  if (fromKey === toKey) return [centre(from)];

  const reached = explore(plan, fromKey);
  if (!reached.has(toKey)) return [centre(from), centre(to)];

  const points = [centre(to)];
  for (let step = reached.get(toKey); step; step = reached.get(step.from)) {
    const doorRoom = rooms.get(step.door.a);
    const prev = rooms.get(step.from);
    if (!doorRoom || !prev) break;
    points.push(wallPoint(doorRoom, step.door.wall, step.door.offset), centre(prev));
  }
  return points.reverse();
}
