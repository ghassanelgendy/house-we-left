import { centre, clash, contains, rectsOverlap, segmentOffset, sharedWall } from "../geometry/rect.ts";
import { snapMove, snapResize } from "../geometry/snap.ts";
import { MIN_ROOM_SIDE, repairOpenings, validatePlan } from "./graph.ts";
import { newRoomKey } from "./keys.ts";
import { MAX_FURNITURE_LABEL, MAX_ROOMS } from "./types.ts";
import type { FurnitureItem, FurnitureKind, Opening, Plan, Rect, Room, RoomKind, Unit, Wall } from "./types.ts";

export type EditorState = {
  plan: Plan;
  selectedKey: string | null;
  past: Plan[];
  future: Plan[];
  /**
   * Key of the room whose move or resize made the newest history entry. Set
   * by the reducer only; a later move or resize of the same room with
   * `coalesce: true` joins that entry instead of adding one.
   */
  dragKey?: string;
};

export type EditorAction =
  | { type: "select"; key: string | null }
  | { type: "move"; key: string; dx: Unit; dy: Unit; coalesce?: boolean }
  | { type: "resize"; key: string; wall: Wall; delta: Unit; coalesce?: boolean }
  | { type: "add"; kind: RoomKind; name: string }
  /** A new room inside the selected one (a pantry in a kitchen, a wardrobe in a bedroom). */
  | { type: "addInside"; kind: RoomKind; name: string }
  /** A copy of a room (name, kind, size, furniture) with a new key; at x,y when given, else in the nearest free ground. */
  | { type: "duplicate"; key: string; x?: Unit; y?: Unit }
  | { type: "remove"; key: string }
  | { type: "rename"; key: string; name: string }
  | { type: "setKind"; key: string; kind: RoomKind }
  | { type: "toggleDoor"; a: string; b: string }
  | { type: "addFurniture"; roomKey: string; kind: FurnitureKind; label?: string }
  | { type: "moveFurniture"; id: string; u: number; v: number; coalesce?: boolean }
  | { type: "rotateFurniture"; id: string }
  | { type: "removeFurniture"; id: string }
  | { type: "undo" } | { type: "redo" };

/** The most plans kept for undo. */
export const MAX_HISTORY = 100;
/** The longest room name, the same limit validatePlan checks. */
export const MAX_ROOM_NAME = 60;
/** Width and height of a room made by "add". */
export const NEW_ROOM_SIDE = 4;

/** Order in which walls are tried for a new room; the entrance side is last. */
const WALLS: readonly Wall[] = ["n", "e", "w", "s"];

export function initialEditorState(plan: Plan): EditorState {
  return { plan, selectedKey: null, past: [], future: [] };
}

export function canUndo(state: EditorState): boolean {
  return state.past.length > 0;
}

export function canRedo(state: EditorState): boolean {
  return state.future.length > 0;
}

/** Trimmed and cut to the name limit without splitting a character in two. */
function cleanName(name: string): string {
  let out = "";
  for (const ch of name.trim()) {
    if (out.length + ch.length > MAX_ROOM_NAME) break;
    out += ch;
  }
  return out.trimEnd();
}

/** The next state after a change to the plan, with the old plan kept for undo. */
function commit(
  state: EditorState,
  plan: Plan,
  opts: { selectedKey?: string | null; dragKey?: string; join?: boolean } = {},
): EditorState {
  const join = opts.join === true && state.past.length > 0;
  return {
    plan,
    selectedKey: opts.selectedKey === undefined ? state.selectedKey : opts.selectedKey,
    past: join ? state.past : [...state.past, state.plan].slice(-MAX_HISTORY),
    future: [],
    ...(opts.dragKey === undefined ? {} : { dragKey: opts.dragKey }),
  };
}

/** The state without the drag marker; the same object when there is none. */
function endDrag(state: EditorState): EditorState {
  if (state.dragKey === undefined) return state;
  const { plan, selectedKey, past, future } = state;
  return { plan, selectedKey, past, future };
}

/** Swaps one room for its moved or resized self; refused when the plan cannot be kept valid. */
function reshape(
  state: EditorState,
  room: Room,
  next: Room | null,
  coalesce: boolean | undefined,
): EditorState {
  if (!next) return state;
  if (next.x === room.x && next.y === room.y && next.w === room.w && next.h === room.h) return state;
  const plan = repairOpenings({
    rooms: state.plan.rooms.map((r) => (r.key === room.key ? next : r)),
    openings: state.plan.openings,
    ...(state.plan.furniture !== undefined ? { furniture: state.plan.furniture } : {}),
  });
  // The entrance has nowhere free to go: refuse instead of saving a blocked front door.
  if (!validatePlan(plan).ok) return state;
  return commit(state, plan, {
    dragKey: room.key,
    join: coalesce === true && state.dragKey === room.key,
  });
}

/** Free 4 x 4 spots touching `wall` of `ref`: centred first, then sliding out, nearest first. */
function spotsOnWall(ref: Rect, wall: Wall, side: number, taken: Rect[]): Rect[] {
  const flat = wall === "n" || wall === "s";
  const centred = flat
    ? ref.x + Math.floor((ref.w - side) / 2)
    : ref.y + Math.floor((ref.h - side) / 2);
  // Limits that keep at least 1 unit of shared wall.
  const min = flat ? ref.x - side + 1 : ref.y - side + 1;
  const max = flat ? ref.x + ref.w - 1 : ref.y + ref.h - 1;
  const spots: Rect[] = [];
  for (let d = 0; centred + d <= max || centred - d >= min; d++) {
    for (const along of d === 0 ? [centred] : [centred + d, centred - d]) {
      if (along < min || along > max) continue;
      const spot: Rect = flat
        ? { x: along, y: wall === "n" ? ref.y - side : ref.y + ref.h, w: side, h: side }
        : { x: wall === "w" ? ref.x - side : ref.x + ref.w, y: along, w: side, h: side };
      if (!taken.some((t) => rectsOverlap(spot, t))) spots.push(spot);
    }
  }
  return spots;
}

function distance(a: Rect, b: Rect): number {
  const ca = centre(a);
  const cb = centre(b);
  return Math.hypot(ca.x - cb.x, ca.y - cb.y);
}

/** An opening id that no opening of the plan uses. */
function newOpeningId(openings: Opening[]): string {
  const used = new Set(openings.map((o) => o.id));
  for (let n = openings.length; ; n++) {
    if (!used.has(`door-${n}`)) return `door-${n}`;
  }
}

function doorBetween(a: Room, b: Room, openings: Opening[]): Opening | null {
  const seg = sharedWall(a, b);
  if (!seg) return null;
  return {
    id: newOpeningId(openings), type: "door", a: a.key, b: b.key,
    wall: seg.wall, offset: segmentOffset(a, seg),
  };
}

/**
 * A room inside the selected room: the biggest of 4, 3 or 2 units square that
 * fits where no other room is, scanning from the top-left of the host. No
 * door is made (the room stands inside the other); returns the state itself
 * when nothing is selected or the host has no free ground.
 */
function addInside(state: EditorState, kind: RoomKind, rawName: string, random: () => number): EditorState {
  const { rooms } = state.plan;
  if (rooms.length >= MAX_ROOMS) return state;
  const host = rooms.find((r) => r.key === state.selectedKey);
  if (!host) return state;
  const key = newRoomKey(kind, rooms.map((r) => r.key), random);
  for (let side = NEW_ROOM_SIDE; side >= MIN_ROOM_SIDE; side--) {
    for (let y = host.y; y + side <= host.y + host.h; y++) {
      for (let x = host.x; x + side <= host.x + host.w; x++) {
        const room: Room = { key, name: cleanName(rawName), kind, x, y, w: side, h: side };
        if (!contains(host, room) || rooms.some((o) => o !== host && clash(room, o))) continue;
        // Not over a room the host already holds, so rooms inside a room do not stack.
        if (rooms.some((o) => o !== host && rectsOverlap(room, o))) continue;
        const plan: Plan = { ...state.plan, rooms: [...rooms, room] };
        if (validatePlan(plan).ok) return commit(state, plan, { selectedKey: key });
      }
    }
  }
  return state;
}

function addRoom(
  state: EditorState,
  kind: RoomKind,
  rawName: string,
  random: () => number,
): EditorState {
  const { rooms, openings } = state.plan;
  if (rooms.length >= MAX_ROOMS) return state;
  const key = newRoomKey(kind, rooms.map((r) => r.key), random);
  const blank = { key, name: cleanName(rawName), kind };
  const side = NEW_ROOM_SIDE;

  if (rooms.length === 0) {
    const room: Room = { ...blank, x: 0, y: 0, w: side, h: side };
    const entrance: Opening = { id: "entrance", type: "entrance", a: key, b: null, wall: "s", offset: 0.5 };
    const others = openings.filter((o) => o.type !== "entrance");
    return commit(state, { rooms: [room], openings: [entrance, ...others] }, { selectedKey: key });
  }

  const entranceKey = openings.find((o) => o.type === "entrance")?.a;
  const anchor = rooms.find((r) => r.key === state.selectedKey)
    ?? rooms.find((r) => r.key === entranceKey)
    ?? rooms[0];
  // The asked-for room first; only when it is walled in on every side, the others nearest first.
  const rest = rooms.filter((r) => r !== anchor);
  rest.sort((a, b) => distance(a, anchor) - distance(b, anchor));
  for (const host of [anchor, ...rest]) {
    for (const wall of WALLS) {
      for (const spot of spotsOnWall(host, wall, side, rooms)) {
        const room: Room = { ...blank, ...spot };
        const door = doorBetween(host, room, openings);
        if (!door) continue;
        const plan: Plan = {
          rooms: [...rooms, room],
          openings: [...openings, door],
          ...(state.plan.furniture !== undefined ? { furniture: state.plan.furniture } : {}),
        };
        // Skips a spot that would cover the front door.
        if (validatePlan(plan).ok) return commit(state, plan, { selectedKey: key });
      }
    }
  }
  return state;
}

/** How many separate groups of rooms there are, counting rooms that share a wall as joined. */
function pieces(rooms: Room[]): number {
  const seen = new Set<Room>();
  let count = 0;
  for (const start of rooms) {
    if (seen.has(start)) continue;
    count++;
    seen.add(start);
    const queue = [start];
    for (let r = queue.shift(); r !== undefined; r = queue.shift()) {
      for (const other of rooms) {
        if (seen.has(other) || !sharedWall(r, other)) continue;
        seen.add(other);
        queue.push(other);
      }
    }
  }
  return count;
}

/**
 * The room copied as it is. With `at` the copy goes exactly there or nowhere
 * (the state itself comes back); without it, the nearest free ground. Doors
 * are not copied, but one is made to each neighbour the copy touches.
 */
function duplicateRoom(state: EditorState, key: string, at: { x: Unit; y: Unit } | undefined, random: () => number): EditorState {
  const { rooms, openings } = state.plan;
  const source = rooms.find((r) => r.key === key);
  if (!source || rooms.length >= MAX_ROOMS) return state;
  const newKey = newRoomKey(source.kind, rooms.map((r) => r.key), random);
  const furniture = state.plan.furniture ?? [];
  const copies = furniture
    .filter((f) => f.roomKey === key)
    .map((f, i) => ({ ...f, id: `f-${Math.floor(random() * 1e9).toString(36)}${i}`, roomKey: newKey }));
  if (furniture.length + copies.length > 60) return state;

  const attempt = (x: Unit, y: Unit): EditorState | null => {
    const room: Room = { ...source, key: newKey, x, y };
    if (rooms.some((o) => clash(room, o))) return null;
    const next = [...rooms, room];
    const withDoors = [...openings];
    for (const o of rooms) {
      if (contains(room, o) || contains(o, room)) continue;
      const d = doorBetween(room, o, withDoors);
      if (d) withDoors.push(d);
    }
    const plan: Plan = {
      rooms: next,
      openings: withDoors,
      ...(furniture.length + copies.length > 0 ? { furniture: [...furniture, ...copies] } : {}),
    };
    return validatePlan(plan).ok ? commit(state, plan, { selectedKey: newKey }) : null;
  };

  if (at) return attempt(at.x, at.y) ?? state;
  // Ring by ring around the original, right and below first.
  for (let ring = 1; ring <= 40; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = ring; dx >= -ring; dx--) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const got = attempt(source.x + dx, source.y + dy);
        if (got) return got;
      }
    }
  }
  return state;
}

function removeRoom(state: EditorState, key: string): EditorState {
  const { rooms, openings } = state.plan;
  if (!rooms.some((r) => r.key === key)) return state;
  if (openings.some((o) => o.type === "entrance" && o.a === key)) return state;
  const left = rooms.filter((r) => r.key !== key);
  // Taking the room out must not split the house into more pieces than it is in now.
  if (pieces(left) > pieces(rooms)) return state;
  const furniture = state.plan.furniture?.filter((f) => f.roomKey !== key);
  const plan: Plan = { rooms: left, openings: openings.filter((o) => o.a !== key && o.b !== key), ...(furniture ? { furniture } : {}) };
  return commit(state, plan, { selectedKey: state.selectedKey === key ? null : state.selectedKey });
}

function toggleDoor(state: EditorState, aKey: string, bKey: string): EditorState {
  const { rooms, openings } = state.plan;
  const a = rooms.find((r) => r.key === aKey);
  const b = rooms.find((r) => r.key === bKey);
  if (!a || !b || a === b) return state;
  const joins = (o: Opening) =>
    o.type === "door" && ((o.a === aKey && o.b === bKey) || (o.a === bKey && o.b === aKey));
  if (openings.some(joins)) {
    return commit(state, { ...state.plan, rooms, openings: openings.filter((o) => !joins(o)) });
  }
  const door = doorBetween(a, b, openings);
  return door ? commit(state, { ...state.plan, rooms, openings: [...openings, door] }) : state;
}

function editRoom(state: EditorState, key: string, change: Partial<Pick<Room, "name" | "kind">>): EditorState {
  const room = state.plan.rooms.find((r) => r.key === key);
  if (!room) return state;
  const next = { ...room, ...change };
  if (next.name === room.name && next.kind === room.kind) return state;
  return commit(state, {
    ...state.plan,
    rooms: state.plan.rooms.map((r) => (r === room ? next : r)),
    openings: state.plan.openings,
  });
}

/**
 * The editor's whole behaviour. A refused action returns the state object it
 * was given. `random` is used only to mint the key of an added room.
 */
const FURNITURE_SPOTS: readonly [number, number][] = [
  [0.5, 0.5], [0.28, 0.35], [0.72, 0.35], [0.28, 0.68], [0.72, 0.68], [0.5, 0.25], [0.5, 0.75],
];

function addFurniture(state: EditorState, roomKey: string, kind: FurnitureKind, label: string | undefined, random: () => number): EditorState {
  if (!state.plan.rooms.some((r) => r.key === roomKey)) return state;
  const existing = state.plan.furniture ?? [];
  if (existing.length >= 60) return state;
  const inRoom = existing.filter((f) => f.roomKey === roomKey);
  const [u, v] = FURNITURE_SPOTS[inRoom.length % FURNITURE_SPOTS.length]!;
  const id = `f-${Math.floor(random() * 1e9).toString(36)}`;
  const name = kind === "custom" ? cleanLabel(label) : null;
  if (kind === "custom" && !name) return state;
  const item: FurnitureItem = { id, roomKey, kind, u, v, rot: 0, ...(name ? { label: name } : {}) };
  return commit(state, { ...state.plan, furniture: [...existing, item] });
}

/** A custom item's name: trimmed, spaces made one, cut to the limit without splitting a character; null when empty. */
function cleanLabel(label: string | undefined): string | null {
  let out = "";
  for (const ch of (label ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim()) {
    if (out.length + ch.length > MAX_FURNITURE_LABEL) break;
    out += ch;
  }
  return out.trimEnd() || null;
}

function clampUnit(n: number): number {
  return Math.round(Math.min(0.88, Math.max(0.12, n)) * 1000) / 1000;
}

function moveFurniture(
  state: EditorState,
  id: string,
  u: number,
  v: number,
  coalesce: boolean | undefined,
): EditorState {
  const existing = state.plan.furniture;
  if (!existing) return state;
  const item = existing.find((f) => f.id === id);
  if (!item) return state;
  const nu = clampUnit(u);
  const nv = clampUnit(v);
  if (nu === item.u && nv === item.v) return state;
  const next = existing.map((f) => (f.id === id ? { ...f, u: nu, v: nv } : f));
  const dragKey = `furn:${id}`;
  return commit(state, { ...state.plan, furniture: next }, {
    dragKey,
    join: coalesce === true && state.dragKey === dragKey,
  });
}

function rotateFurniture(state: EditorState, id: string): EditorState {
  const existing = state.plan.furniture;
  if (!existing || !existing.some((f) => f.id === id)) return state;
  const next = existing.map((f) => (f.id === id ? { ...f, rot: ((f.rot + 90) % 360) as FurnitureItem["rot"] } : f));
  return commit(state, { ...state.plan, furniture: next });
}

function removeFurniture(state: EditorState, id: string): EditorState {
  const existing = state.plan.furniture;
  if (!existing || !existing.some((f) => f.id === id)) return state;
  const next = existing.filter((f) => f.id !== id);
  return commit(state, { ...state.plan, furniture: next });
}

export function editorReducer(
  state: EditorState,
  action: EditorAction,
  random: () => number = Math.random,
): EditorState {
  switch (action.type) {
    case "select": {
      const key = state.plan.rooms.some((r) => r.key === action.key) ? action.key : null;
      const settled = endDrag(state);
      return key === settled.selectedKey ? settled : { ...settled, selectedKey: key };
    }
    case "move": {
      const room = state.plan.rooms.find((r) => r.key === action.key);
      if (!room) return state;
      return reshape(state, room, snapMove(room, action.dx, action.dy, state.plan.rooms), action.coalesce);
    }
    case "resize": {
      const room = state.plan.rooms.find((r) => r.key === action.key);
      if (!room) return state;
      const next = snapResize(room, action.wall, action.delta, state.plan.rooms);
      return reshape(state, room, next, action.coalesce);
    }
    case "add":
      return addRoom(state, action.kind, action.name, random);
    case "addInside":
      return addInside(state, action.kind, action.name, random);
    case "duplicate":
      return duplicateRoom(state, action.key, action.x === undefined || action.y === undefined ? undefined : { x: action.x, y: action.y }, random);
    case "remove":
      return removeRoom(state, action.key);
    case "rename":
      return editRoom(state, action.key, { name: cleanName(action.name) });
    case "setKind":
      return editRoom(state, action.key, { kind: action.kind });
    case "toggleDoor":
      return toggleDoor(state, action.a, action.b);
    case "addFurniture":
      return addFurniture(state, action.roomKey, action.kind, action.label, random);
    case "moveFurniture":
      return moveFurniture(state, action.id, action.u, action.v, action.coalesce);
    case "rotateFurniture":
      return rotateFurniture(state, action.id);
    case "removeFurniture":
      return removeFurniture(state, action.id);
    case "undo": {
      const plan = state.past.at(-1);
      if (!plan) return state;
      return {
        plan,
        selectedKey: plan.rooms.some((r) => r.key === state.selectedKey) ? state.selectedKey : null,
        past: state.past.slice(0, -1),
        future: [state.plan, ...state.future],
      };
    }
    case "redo": {
      const plan = state.future[0];
      if (!plan) return state;
      return {
        plan,
        selectedKey: plan.rooms.some((r) => r.key === state.selectedKey) ? state.selectedKey : null,
        past: [...state.past, state.plan].slice(-MAX_HISTORY),
        future: state.future.slice(1),
      };
    }
    default:
      return state;
  }
}

/** A two-argument reducer (the shape React's useReducer wants) with its own random source. */
export function createEditorReducer(
  random: () => number = Math.random,
): (state: EditorState, action: EditorAction) => EditorState {
  return (state, action) => editorReducer(state, action, random);
}
