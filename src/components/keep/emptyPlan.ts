import type { Plan } from "../../lib/plan/types.ts";

/** A small unnamed flat for pages with no house of their own: a hall, two rooms and a door left open. */
export const EMPTY_PLAN: Plan = {
  rooms: [
    { key: "a", name: "", kind: "hall", x: 0, y: 2, w: 3, h: 3 },
    { key: "b", name: "", kind: "living", x: 3, y: 0, w: 4, h: 5 },
    { key: "c", name: "", kind: "bedroom", x: 0, y: 0, w: 3, h: 2 },
  ],
  openings: [
    { id: "e", type: "entrance", a: "a", b: null, wall: "s", offset: 0.5 },
    { id: "d1", type: "door", a: "a", b: "b", wall: "e", offset: 0.5 },
    { id: "d2", type: "door", a: "c", b: "a", wall: "s", offset: 0.5 },
    { id: "w1", type: "window", a: "b", b: null, wall: "n", offset: 0.5 },
  ],
};
