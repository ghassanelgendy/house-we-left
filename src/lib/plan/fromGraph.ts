import { newRoomKey } from "./keys.ts";
import { placeRooms } from "./place.ts";
import type { Direction, House, Plan, RoomGraph } from "./types.ts";

/** A relation the placer could not honour, kept by room name for the editor's hint list. */
export interface UnplacedHint { room: string; from: string; direction: Direction }

/** The hints for the relations the placer left out, by the rooms' names in the graph. */
export function unplacedHints(graph: RoomGraph, unplaced: RoomGraph["relations"]): UnplacedHint[] {
  const nameOf = (id: string) => graph.rooms.find((r) => r.id === id)?.name ?? "";
  return unplaced.map((rel) => ({ room: nameOf(rel.to), from: nameOf(rel.from), direction: rel.direction }));
}

/**
 * A room graph (from the wizard or a description) as a plan, with the hints
 * for what could not be placed. With `taken`, every new room gets a key no
 * version of the house has used, so one person's new rooms never pick up
 * another room's memories.
 */
export function planFromGraph(graph: RoomGraph, taken?: Iterable<string>): { plan: Plan; hints: UnplacedHint[] } {
  const used = taken ? new Set(taken) : null;
  const { plan, unplaced } = placeRooms(graph, used
    ? (kind) => {
      const key = newRoomKey(kind, used);
      used.add(key);
      return key;
    }
    : undefined);
  return { plan, hints: unplacedHints(graph, unplaced) };
}

/** Every room key any version of the house has used. */
export function takenKeys(house: House): Set<string> {
  return new Set(house.versions.flatMap((v) => v.plan.rooms.map((r) => r.key)));
}
