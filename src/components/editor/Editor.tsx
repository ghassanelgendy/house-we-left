"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { CHAT_HOUSE } from "@/lib/plan/types";
import type { KeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/components/i18n/LocaleProvider";
import { PLAN_SCALE, PlanView, bigFirst, planViewBox } from "@/components/plan/PlanView";
import { bounds, clash, sharedWall } from "@/lib/geometry/rect";
import { snapMove, snapResize } from "@/lib/geometry/snap";
import { canRedo, canUndo, createEditorReducer, initialEditorState } from "@/lib/plan/editor";
import type { EditorState } from "@/lib/plan/editor";
import { MIN_ROOM_SIDE } from "@/lib/plan/graph";
import { MAX_ROOMS } from "@/lib/plan/types";
import type { FurnitureKind, Locale, Plan, Rect, Room, RoomKind, Wall } from "@/lib/plan/types";
import { RoomSheet } from "./RoomSheet";
import { Toolbar } from "./Toolbar";
import { usePointerDrag } from "./usePointerDrag";
import { useCanvasView } from "./useCanvasView";
import { useRoomMenu } from "./useRoomMenu";
import styles from "./Editor.module.css";

export interface EditorProps {
  /** The plan to start from. Later changes of this prop are ignored: the editor owns the plan while it is open. */
  plan: Plan;
  /** Called with the new plan after every change to it (not when only the selection changes). */
  onChange: (plan: Plan) => void;
  locale: Locale;
  /** Optional shortcut from the selected room straight to attaching photos/voice notes in Walk. */
  onOpenRoomMemories?: (roomKey: string) => void;
  /** Open the room's chat; absent where the house has no chat. */
  onChatRoom?: (roomKey: string) => void;
  /** Why there is no chat (shown instead of a working button); ignored when `onChatRoom` is given. */
  chatWhy?: string;
  /** Switch to the view that shows the other relatives' rooms. */
  onSeeOthers?: () => void;
  /** Shown at the top of the paper column (on a phone: under the tools). */
  children?: ReactNode;
}

/* ---------- State: the plan reducer plus what the screen needs around it ---------- */

/** Values for a sentence; a room stands for its name. */
type Vars = Record<string, Room | string | number>;
/** A dictionary key under "editor." with its values; `plain` text is shown as it is. */
interface Words { text: string; vars: Vars; plain?: boolean }
/** The newest sentence for the live region; `shake` names the room whose change was refused. */
interface Note extends Words { id: number; shake: string | null }

interface Drag {
  /** The whole editor state when the drag began, put back if the drag is cancelled. */
  start: EditorState;
  key: string;
  mode: "move" | Wall | "furniture";
  /** Alt was held when the press began: the room stays and a copy is dragged to the drop place. */
  copy?: boolean;
  /** The room when the drag began; pointer distances are measured from it. */
  origin: Rect;
  /** Furniture id & starting normalized spot when `mode === "furniture"`. */
  furnitureId?: string;
  furnitureOrigin?: { u: number; v: number };
  /** The plan's bounds when the drag began; the view stays fitted to them until release. */
  box: Rect;
  /** Set while the pointer asks for a place the room cannot take. */
  refusal: Words | null;
}

interface UiState {
  editor: EditorState;
  drag: Drag | null;
  note: Note | null;
  /** Key of the room whose name and kind panel is open. */
  sheetKey: string | null;
}

type UiAction =
  | { type: "select"; key: string | null }
  | { type: "nudge"; key: string; dx: number; dy: number }
  | { type: "stretch"; key: string; wall: Wall; delta: number }
  | { type: "add"; name: string }
  | { type: "addInside"; name: string }
  | { type: "remove"; key: string }
  | { type: "duplicate"; key: string }
  | { type: "toggleDoor"; a: string; b: string }
  | { type: "addFurniture"; roomKey: string; kind: FurnitureKind; label?: string; itemLabel: string }
  | { type: "rotateFurniture"; id: string; itemLabel: string }
  | { type: "removeFurniture"; id: string; itemLabel: string }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "saveRoom"; key: string; name: string; kind: RoomKind }
  | { type: "sheet"; open: boolean }
  | { type: "say"; text: string }
  | { type: "dragStart"; key: string; mode: "move" | Wall; copy?: boolean }
  | { type: "dragFurnitureStart"; roomKey: string; id: string }
  /** Pointer distance from where the drag began, in grid units (not rounded). */
  | { type: "dragTo"; dx: number; dy: number }
  | { type: "dragEnd" }
  | { type: "dragCancel" };

const base = createEditorReducer();

function roomOf(state: EditorState, key: string | null): Room | undefined {
  return state.plan.rooms.find((r) => r.key === key);
}

function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

/** The room with one wall pushed outwards by `delta`, before any snapping. */
function grown(room: Room, wall: Wall, delta: number): Room {
  if (wall === "n") return { ...room, y: room.y - delta, h: room.h + delta };
  if (wall === "s") return { ...room, h: room.h + delta };
  if (wall === "w") return { ...room, x: room.x - delta, w: room.w + delta };
  return { ...room, w: room.w + delta };
}

function moveRefusal(room: Room, dx: number, dy: number, rooms: Room[]): Words {
  const raw = { ...room, x: room.x + dx, y: room.y + dy };
  const other = rooms.find((o) => o.key !== room.key && clash(raw, o));
  if (other) return { text: "cantMoveOverlap", vars: { other } };
  // The geometry allows it, so it was the front door that would have been walled in.
  return { text: snapMove(room, dx, dy, rooms) ? "cantMoveDoor" : "cantMove", vars: {} };
}

function resizeRefusal(room: Room, wall: Wall, delta: number, rooms: Room[]): Words {
  const side = wall === "n" || wall === "s" ? room.h : room.w;
  if (side + delta < MIN_ROOM_SIDE) return { text: "cantResizeSmall", vars: { name: room } };
  const raw = grown(room, wall, delta);
  const other = rooms.find((o) => o.key !== room.key && clash(raw, o));
  if (other) return { text: "cantResizeOverlap", vars: { other } };
  return { text: snapResize(room, wall, delta, rooms) ? "cantResizeDoor" : "cantResize", vars: {} };
}

/** The state with the last refusal's shake switched off, so it cannot play a second time. */
function calm(state: UiState): UiState {
  return state.note?.shake ? { ...state, note: { ...state.note, shake: null } } : state;
}

function say(state: UiState, editor: EditorState, words: Words, shake: string | null = null): UiState {
  return { ...state, editor, note: { ...words, id: (state.note?.id ?? 0) + 1, shake } };
}

function dragTo(state: UiState, drag: Drag, dx: number, dy: number): UiState {
  const before = state.editor;
  const room = roomOf(before, drag.key);
  if (!room) return state;
  const rooms = before.plan.rooms;
  let editor = before;
  let refusal: Words | null = null;

  if (drag.mode === "furniture") {
    if (!drag.furnitureId || !drag.furnitureOrigin) return state;
    const u = drag.furnitureOrigin.u + dx / Math.max(room.w, 1);
    const v = drag.furnitureOrigin.v + dy / Math.max(room.h, 1);
    const next = base(editor, { type: "moveFurniture", id: drag.furnitureId, u, v, coalesce: true });
    if (next === before) return state;
    return { ...state, editor: next };
  }

  if (drag.mode === "move" && drag.copy) {
    // The original stays where it was; every move builds the copy afresh from the start of the drag.
    const x = drag.origin.x + Math.round(dx);
    const y = drag.origin.y + Math.round(dy);
    if (x === drag.origin.x && y === drag.origin.y) {
      if (editor === drag.start && drag.refusal === null) return state;
      return { ...state, editor: drag.start, drag: { ...drag, refusal: null } };
    }
    const next = base(drag.start, { type: "duplicate", key: drag.key, x, y });
    if (next !== drag.start) {
      if (next.plan === before.plan && drag.refusal === null) return state;
      return { ...state, editor: next, drag: { ...drag, refusal: null } };
    }
    const spot = { ...room, x, y };
    const other = drag.start.plan.rooms.find((o) => clash(spot, o));
    const refusal: Words = other ? { text: "cantMoveOverlap", vars: { other } } : { text: "cantDuplicate", vars: {} };
    if (refusal.text === drag.refusal?.text && refusal.vars.other === drag.refusal?.vars.other) return state;
    return { ...state, drag: { ...drag, refusal } };
  }

  if (drag.mode === "move") {
    const ddx = drag.origin.x + Math.round(dx) - room.x;
    const ddy = drag.origin.y + Math.round(dy) - room.y;
    if (ddx !== 0 || ddy !== 0) {
      const next = base(editor, { type: "move", key: room.key, dx: ddx, dy: ddy, coalesce: true });
      if (next !== editor) {
        editor = next;
      } else {
        const snapped = snapMove(room, ddx, ddy, rooms);
        // Unchanged because the room snapped back onto its neighbour is not a refusal.
        if (snapped === null || !sameRect(snapped, room)) {
          refusal = moveRefusal(room, ddx, ddy, rooms);
          // Slide along whichever axis is free, so the room follows the finger along a wall.
          for (const [ax, ay] of [[ddx, 0], [0, ddy]] as const) {
            if (ax === 0 && ay === 0) continue;
            const part = base(editor, { type: "move", key: room.key, dx: ax, dy: ay, coalesce: true });
            if (part === editor) continue;
            editor = part;
            break;
          }
        }
      }
    }
  } else {
    const wall = drag.mode;
    const flat = wall === "n" || wall === "s";
    const outwards = (wall === "n" || wall === "w" ? -1 : 1) * Math.round(flat ? dy : dx);
    // Dragging past the far wall stops at the smallest room instead of being refused.
    const wanted = Math.max(MIN_ROOM_SIDE, (flat ? drag.origin.h : drag.origin.w) + outwards);
    const delta = wanted - (flat ? room.h : room.w);
    if (delta !== 0) {
      const next = base(editor, { type: "resize", key: room.key, wall, delta, coalesce: true });
      if (next !== editor) {
        editor = next;
      } else {
        const snapped = snapResize(room, wall, delta, rooms);
        if (snapped === null || !sameRect(snapped, room)) {
          refusal = resizeRefusal(room, wall, delta, rooms);
          // Go as far as the wall can: it stops against whatever is in the way.
          for (let step = delta - Math.sign(delta); step !== 0; step -= Math.sign(delta)) {
            const part = base(editor, { type: "resize", key: room.key, wall, delta: step, coalesce: true });
            if (part === editor) continue;
            editor = part;
            break;
          }
        }
      }
    }
  }

  const sameRefusal = refusal?.text === drag.refusal?.text && refusal?.vars.other === drag.refusal?.vars.other;
  if (editor === before && sameRefusal) return state;
  return { ...state, editor, drag: { ...drag, refusal } };
}

function step(state: UiState, action: UiAction): UiState {
  const ed = state.editor;
  switch (action.type) {
    case "select": {
      const editor = base(ed, { type: "select", key: action.key });
      return editor === ed ? calm(state) : { ...calm(state), editor };
    }
    case "nudge": {
      const editor = base(ed, { type: "select", key: action.key });
      const room = roomOf(editor, action.key);
      if (!room) return state;
      const text = action.dx < 0 ? "movedLeft" : action.dx > 0 ? "movedRight" : action.dy < 0 ? "movedUp" : "movedDown";
      // One unit away from a neighbour snaps straight back onto it, so the second try goes two.
      for (const k of [1, 2]) {
        const dx = action.dx * k;
        const dy = action.dy * k;
        const next = base(editor, { type: "move", key: room.key, dx, dy });
        const now = roomOf(next, room.key) ?? room;
        // Snapping can pull the room back and sideways; only a step the way that was asked counts.
        const went = (now.x - room.x) * action.dx > 0 || (now.y - room.y) * action.dy > 0;
        if (went) return say(state, next, { text, vars: { name: room } });
        const snapped = snapMove(room, dx, dy, editor.plan.rooms);
        if (k === 1 && snapped !== null) continue;
        return say(state, editor, moveRefusal(room, dx, dy, editor.plan.rooms), room.key);
      }
      return state;
    }
    case "stretch": {
      const editor = base(ed, { type: "select", key: action.key });
      const room = roomOf(editor, action.key);
      if (!room) return state;
      const flat = action.wall === "n" || action.wall === "s";
      const text = flat ? (action.delta > 0 ? "taller" : "shorter") : action.delta > 0 ? "wider" : "narrower";
      for (const k of [1, 2]) {
        const delta = action.delta * k;
        const next = base(editor, { type: "resize", key: room.key, wall: action.wall, delta });
        if (next !== editor) return say(state, next, { text, vars: { name: room } });
        const snapped = snapResize(room, action.wall, delta, editor.plan.rooms);
        if (k === 1 && snapped !== null && sameRect(snapped, room)) continue;
        return say(state, editor, resizeRefusal(room, action.wall, delta, editor.plan.rooms), room.key);
      }
      return state;
    }
    case "addInside": {
      if (ed.plan.rooms.length >= MAX_ROOMS) return say(state, ed, { text: "whyFull", vars: { max: MAX_ROOMS } });
      const next = base(ed, { type: "addInside", kind: "other", name: action.name });
      if (next === ed) return say(state, ed, { text: "cantAddInside", vars: {} });
      return { ...say(state, next, { text: "addedInside", vars: {} }), sheetKey: next.selectedKey };
    }
    case "add": {
      if (ed.plan.rooms.length >= MAX_ROOMS) return say(state, ed, { text: "whyFull", vars: { max: MAX_ROOMS } });
      const next = base(ed, { type: "add", kind: "other", name: action.name });
      if (next === ed) return say(state, ed, { text: "cantAddNoSpace", vars: {} });
      const key = next.selectedKey;
      const door = next.plan.openings.find((o) => o.type === "door" && (o.a === key || o.b === key));
      const host = door ? roomOf(next, door.a === key ? door.b : door.a) : undefined;
      const words: Words = host ? { text: "added", vars: { name: host } } : { text: "addedFirst", vars: {} };
      return { ...say(state, next, words), sheetKey: key };
    }
    case "remove": {
      const room = roomOf(ed, action.key);
      if (!room) return state;
      const next = base(ed, { type: "remove", key: room.key });
      if (next !== ed) return say(state, next, { text: "removed", vars: { name: room } });
      const entrance = ed.plan.openings.some((o) => o.type === "entrance" && o.a === room.key);
      const chosen = base(ed, { type: "select", key: room.key });
      return say(state, chosen, { text: entrance ? "whyEntrance" : "whySplit", vars: {} }, room.key);
    }
    case "addFurniture": {
      const next = base(state.editor, { type: "addFurniture", roomKey: action.roomKey, kind: action.kind, ...(action.label ? { label: action.label } : {}) });
      const room = roomOf(next, action.roomKey);
      if (next === state.editor || !room) return state;
      return say(state, next, { text: "furnitureAdded", vars: { item: action.itemLabel, name: room } });
    }
    case "rotateFurniture": {
      const next = base(state.editor, { type: "rotateFurniture", id: action.id });
      if (next === state.editor) return state;
      return say(state, next, { text: "furnitureRotated", vars: { item: action.itemLabel } });
    }
    case "removeFurniture": {
      const next = base(state.editor, { type: "removeFurniture", id: action.id });
      if (next === state.editor) return state;
      return say(state, next, { text: "furnitureRemoved", vars: { item: action.itemLabel } });
    }
    case "duplicate": {
      const source = roomOf(ed, action.key);
      const next = base(ed, { type: "duplicate", key: action.key });
      const copy = roomOf(next, next.selectedKey);
      if (!source || next === ed || !copy) return say(state, ed, { text: "cantDuplicate", vars: {} });
      return say(state, next, { text: "duplicated", vars: { name: copy } });
    }
    case "toggleDoor": {
      const a = roomOf(ed, action.a);
      const b = roomOf(ed, action.b);
      const next = base(ed, { type: "toggleDoor", a: action.a, b: action.b });
      if (!a || !b || next === ed) return state;
      const added = next.plan.openings.length > ed.plan.openings.length;
      return say(state, next, { text: added ? "doorAdded" : "doorRemoved", vars: { a, b } });
    }
    case "undo": {
      const next = base(ed, { type: "undo" });
      return say(state, next, { text: next === ed ? "whyNoUndo" : "undone", vars: {} });
    }
    case "redo": {
      const next = base(ed, { type: "redo" });
      return say(state, next, { text: next === ed ? "whyNoRedo" : "redone", vars: {} });
    }
    case "saveRoom": {
      const named = base(ed, { type: "rename", key: action.key, name: action.name });
      const next = base(named, { type: "setKind", key: action.key, kind: action.kind });
      const room = roomOf(next, action.key);
      if (!room) return { ...state, sheetKey: null };
      return { ...(next === ed ? state : say(state, next, { text: "saved", vars: { name: room } })), sheetKey: null };
    }
    case "sheet":
      return { ...state, sheetKey: action.open ? ed.selectedKey : null };
    case "say":
      return say(state, ed, { text: action.text, vars: {}, plain: true });
    case "dragStart": {
      // Selecting also closes the last drag's history entry, so this drag gets its own.
      const editor = base(ed, { type: "select", key: action.key });
      const room = roomOf(editor, action.key);
      if (!room) return state;
      const origin = { x: room.x, y: room.y, w: room.w, h: room.h };
      const drag: Drag = {
        start: editor, key: room.key, mode: action.mode, origin, box: bounds(editor.plan.rooms), refusal: null,
        ...(action.copy && action.mode === "move" ? { copy: true } : {}),
      };
      return { ...calm(state), editor, drag };
    }
    case "dragFurnitureStart": {
      const editor = base(ed, { type: "select", key: action.roomKey });
      const room = roomOf(editor, action.roomKey);
      const item = (editor.plan.furniture ?? []).find((f) => f.id === action.id);
      if (!room || !item) return state;
      const origin = { x: room.x, y: room.y, w: room.w, h: room.h };
      const drag: Drag = {
        start: editor,
        key: room.key,
        mode: "furniture",
        origin,
        furnitureId: item.id,
        furnitureOrigin: { u: item.u, v: item.v },
        box: bounds(editor.plan.rooms),
        refusal: null,
      };
      return { ...calm(state), editor, drag };
    }
    case "dragTo":
      return state.drag ? dragTo(state, state.drag, action.dx, action.dy) : state;
    case "dragEnd": {
      const drag = state.drag;
      if (!drag) return state;
      const settled = { ...state, drag: null };
      if (drag.refusal) return say(settled, ed, drag.refusal, drag.key);
      const room = roomOf(ed, drag.key);
      if (!room || ed.plan === drag.start.plan) return settled;
      if (drag.mode === "furniture") return settled;
      if (drag.copy) return say(settled, ed, { text: "duplicated", vars: { name: roomOf(ed, ed.selectedKey) ?? room } });
      return say(settled, ed, { text: drag.mode === "move" ? "moved" : "resized", vars: { name: room } });
    }
    case "dragCancel": {
      const drag = state.drag;
      if (!drag) return state;
      return say({ ...state, drag: null }, drag.start, { text: "dragCancelled", vars: {} });
    }
    default:
      return state;
  }
}

function uiReducer(state: UiState, action: UiAction): UiState {
  const next = step(state, action);
  // The panel belongs to the chosen room: it closes when that room is no longer the chosen one.
  if (next.sheetKey !== null && next.sheetKey !== next.editor.selectedKey) return { ...next, sheetKey: null };
  return next;
}

function initialUi(plan: Plan): UiState {
  return { editor: initialEditorState(plan), drag: null, note: null, sheetKey: null };
}

/* ---------- The screen ---------- */

type Target =
  | { kind: "room"; key: string }
  | { kind: "handle"; key: string; wall: Wall }
  | { kind: "furniture"; id: string; roomKey: string }
  | { kind: "bg" };

const S = PLAN_SCALE;
const WALLS: readonly Wall[] = ["n", "e", "s", "w"];
const ARROWS: Record<string, { dx: number; dy: number; wall: Wall; delta: number }> = {
  ArrowLeft: { dx: -1, dy: 0, wall: "e", delta: -1 },
  ArrowRight: { dx: 1, dy: 0, wall: "e", delta: 1 },
  ArrowUp: { dx: 0, dy: -1, wall: "s", delta: -1 },
  ArrowDown: { dx: 0, dy: 1, wall: "s", delta: 1 },
};
/** Smallest side of a resize handle's touch area, in CSS pixels. */
const HIT = 44;

function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

/**
 * The plan editor: the plan on the stage, its tools in the paper column.
 * Every change goes through the plan reducer, so drags snap as they go and
 * each gesture is one step of undo.
 */
export function Editor({ plan, onChange, locale, onOpenRoomMemories, onChatRoom, chatWhy, onSeeOthers, children }: EditorProps) {
  const t = useT();
  const [ui, dispatch] = useReducer(uiReducer, plan, initialUi);
  const { editor, drag, note, sheetKey } = ui;
  const rooms = editor.plan.rooms;
  const selected = roomOf(editor, editor.selectedKey) ?? null;

  /* The guided tour needs a room chosen to show the room tools; it asks, and the first room is chosen. */
  const noneChosen = selected === null;
  const firstRoomKey = editor.plan.rooms[0]?.key ?? null;
  useEffect(() => {
    if (!noneChosen || firstRoomKey === null) return;
    const choose = () => dispatch({ type: "select", key: firstRoomKey });
    window.addEventListener("hwl:tour-start", choose);
    return () => window.removeEventListener("hwl:tour-start", choose);
  }, [noneChosen, firstRoomKey]);
  const helpId = useId();
  const sheetId = useId();

  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  /** Screen to drawing units, measured when a drag begins; the view does not change until it ends. */
  const toDrawing = useRef<DOMMatrix | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const roomAt = useCallback((clientX: number, clientY: number): string | null => {
    const m = svg.current?.getScreenCTM()?.inverse();
    if (!m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m);
    const x = p.x / S;
    const y = p.y / S;
    // The smallest room under the point, so a room inside a bigger one stays reachable.
    const hit = rooms.filter((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)
      .sort((a, b) => a.w * a.h - b.w * b.h)[0];
    return hit?.key ?? null;
  }, [rooms]);
  const { viewport: canvasBox, view: canvasView, grab: canvasGrab, bind: canvasBind, zoomBy, reset: resetZoom } = useCanvasView(() => dispatch({ type: "dragCancel" }));

  const pickRoom = useCallback((key: string | null) => {
    if (key) dispatch({ type: "select", key });
    dispatch({ type: "dragCancel" });
  }, []);
  const { menu, close: closeMenu } = useRoomMenu(canvasBox, roomAt, pickRoom);
  const menuRoom = menu?.roomKey ? rooms.find((r) => r.key === menu.roomKey) ?? null : null;
  const roomLabel = (r: Room) => r.name || t(`editor.kind_${r.kind}`);

  /* Tell the owner about every new plan. */
  const sent = useRef(editor.plan);
  useEffect(() => {
    if (sent.current === editor.plan) return;
    sent.current = editor.plan;
    onChange(editor.plan);
  }, [editor.plan, onChange]);

  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  /* The view: fitted to the whole plan, held still while a drag is in progress. */
  const box = drag ? drag.box : bounds(rooms);
  const vb = useMemo(
    () => planViewBox({ x: box.x, y: box.y, w: box.w, h: box.h }),
    [box.x, box.y, box.w, box.h],
  );
  const scale = (size && size.w > 0 && size.h > 0 ? Math.min(size.w / vb.w, size.h / vb.h) : 1) * canvasView.k;

  /* When the view refits, glide from the old framing to the new one instead of jumping. */
  const shown = useRef(vb);
  useLayoutEffect(() => {
    const old = shown.current;
    shown.current = vb;
    const el = wrap.current;
    if (!el || old === vb) return;
    const W = el.clientWidth;
    const H = el.clientHeight;
    if (W === 0 || H === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const so = Math.min(W / old.w, H / old.h);
    const sn = Math.min(W / vb.w, H / vb.h);
    const k = so / sn;
    const tx = (W - old.w * so) / 2 - old.x * so - k * ((W - vb.w * sn) / 2 - vb.x * sn);
    const ty = (H - old.h * so) / 2 - old.y * so - k * ((H - vb.h * sn) / 2 - vb.y * sn);
    el.style.transition = "none";
    el.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`;
    // Reading a layout value makes the browser take the starting position before the glide.
    void el.offsetWidth;
    el.style.transition = "";
    el.style.transform = "";
  }, [vb]);

  /* After a room is deleted the focus it held goes to the plan, not to the top of the page. */
  const noteId = note?.id;
  const noteText = note?.text;
  useEffect(() => {
    if (noteText === "removed") svg.current?.focus();
  }, [noteId, noteText]);

  const label = (room: Room) => room.name || t(`editor.kind_${room.kind}`);

  /** Whether Alt was held when the current press began; read when the drag starts. */
  const altHeld = useRef(false);

  const bind = usePointerDrag<Target>({
    onTap(target, at) {
      if (target.kind === "room") return dispatch({ type: "select", key: target.key });
      if (target.kind === "furniture") return dispatch({ type: "select", key: target.roomKey });
      if (target.kind === "bg") return dispatch({ type: "select", key: null });
      // A handle's touch area reaches over the neighbours; a tap there chooses the room under it.
      const m = svg.current?.getScreenCTM()?.inverse();
      if (!m) return;
      const p = new DOMPoint(at.x, at.y).matrixTransform(m);
      const under = rooms.find((r) => p.x >= r.x * S && p.x <= (r.x + r.w) * S && p.y >= r.y * S && p.y <= (r.y + r.h) * S);
      if (under) dispatch({ type: "select", key: under.key });
    },
    onStart(target) {
      if (target.kind === "bg") return;
      // A glide still running would skew the measurement; finish it first.
      if (wrap.current) {
        wrap.current.style.transition = "none";
        void wrap.current.offsetWidth;
        wrap.current.style.transition = "";
      }
      toDrawing.current = svg.current?.getScreenCTM()?.inverse() ?? null;
      if (target.kind === "furniture") {
        dispatch({ type: "dragFurnitureStart", roomKey: target.roomKey, id: target.id });
      } else {
        dispatch({ type: "dragStart", key: target.key, mode: target.kind === "room" ? "move" : target.wall, copy: target.kind === "room" && altHeld.current });
      }
    },
    onMove(target, from, to) {
      const m = toDrawing.current;
      if (target.kind === "bg" || !m) return;
      const a = new DOMPoint(from.x, from.y).matrixTransform(m);
      const b = new DOMPoint(to.x, to.y).matrixTransform(m);
      dispatch({ type: "dragTo", dx: (b.x - a.x) / S, dy: (b.y - a.y) / S });
    },
    onEnd(target) {
      if (target.kind !== "bg") dispatch({ type: "dragEnd" });
    },
    onCancel(target) {
      if (target.kind !== "bg") dispatch({ type: "dragCancel" });
    },
  });

  const onRoomKey = (e: KeyboardEvent<SVGGElement>, room: Room) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrow = ARROWS[e.key];
    if (arrow) {
      e.preventDefault();
      dispatch(
        e.shiftKey
          ? { type: "stretch", key: room.key, wall: arrow.wall, delta: arrow.delta }
          : { type: "nudge", key: room.key, dx: arrow.dx, dy: arrow.dy },
      );
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      dispatch({ type: "select", key: room.key });
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      dispatch({ type: "remove", key: room.key });
    }
  };

  const onUndoKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || typingIn(e.target)) return;
    const key = e.key.toLowerCase();
    if (key === "d") {
      e.preventDefault();
      if (editor.selectedKey) dispatch({ type: "duplicate", key: editor.selectedKey });
      return;
    }
    if (key !== "z" && key !== "y") return;
    e.preventDefault();
    dispatch({ type: key === "y" || e.shiftKey ? "redo" : "undo" });
  };

  /* What the tools need to know about the chosen room. */
  const entranceKey = editor.plan.openings.find((o) => o.type === "entrance")?.a;
  const tools = selected
    ? {
        room: selected,
        label: label(selected),
        removeWhy:
          base(editor, { type: "remove", key: selected.key }) !== editor ? null
          : t(selected.key === entranceKey ? "editor.whyEntrance" : "editor.whySplit"),
        furniture: (editor.plan.furniture ?? []).filter((f) => f.roomKey === selected.key),
        neighbours: rooms
          .filter((r) => r.key !== selected.key && sharedWall(selected, r) !== null)
          .map((r) => ({
            key: r.key,
            label: label(r),
            door: editor.plan.openings.some(
              (o) => o.type === "door" && ((o.a === selected.key && o.b === r.key) || (o.a === r.key && o.b === selected.key)),
            ),
          })),
      }
    : null;

  let message = "";
  if (note) {
    const vars: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(note.vars)) vars[k] = typeof v === "number" || typeof v === "string" ? v : label(v);
    // The same sentence twice in a row is only read out again when the text differs.
    message = (note.plain ? note.text : t(`editor.${note.text}`, vars)) + (note.id % 2 === 1 ? "\u200B" : "");
  }

  /* Sizes in drawing units that come out a fixed size on screen. */
  const px = 1 / scale;
  const handles = selected && !(drag && drag.mode === "move")
    ? WALLS.map((wall) => {
        const flat = wall === "n" || wall === "s";
        const along = (flat ? selected.w : selected.h) * S;
        const across = (flat ? selected.h : selected.w) * S;
        const mid = flat ? (selected.x + selected.w / 2) * S : (selected.y + selected.h / 2) * S;
        const line = wall === "n" ? selected.y * S : wall === "s" ? (selected.y + selected.h) * S
          : wall === "w" ? selected.x * S : (selected.x + selected.w) * S;
        const hit = HIT * px;
        // Most of the touch area lies outside the room, so a small room can still be picked up by its middle.
        const inside = Math.min(hit * 0.4, across * 0.22);
        const outwards = wall === "n" || wall === "w" ? -1 : 1;
        const from = outwards < 0 ? line - (hit - inside) : line - inside;
        const bar = { long: Math.min(30 * px, along * 0.6), thick: 8 * px };
        return {
          wall,
          hit: flat ? { x: mid - hit / 2, y: from, width: hit, height: hit } : { x: from, y: mid - hit / 2, width: hit, height: hit },
          bar: flat
            ? { x: mid - bar.long / 2, y: line - bar.thick / 2, width: bar.long, height: bar.thick }
            : { x: line - bar.thick / 2, y: mid - bar.long / 2, width: bar.thick, height: bar.long },
        };
      })
    : [];

  return (
    <div className={`split ${styles.editor}`} onKeyDown={onUndoKey}>
      <div className={`split-stage ${styles.stage}`} data-tour="plan">
        <div
          className={styles.viewport}
          ref={canvasBox}
          data-own-menu
          data-grab={canvasGrab === "idle" ? undefined : canvasGrab}
          {...canvasBind}
        >
        <div
          className={styles.zoom}
          style={{ transform: `translate(${canvasView.x}px, ${canvasView.y}px) scale(${canvasView.k})` }}
        >
        <div className={styles.fit} ref={wrap}>
          <div className={styles.under} aria-hidden="true">
            <PlanView plan={editor.plan} selectedKey={editor.selectedKey} locale={locale} fit={box} />
          </div>
          <svg
            ref={svg}
            className={styles.surface}
            onPointerDownCapture={(e) => { altHeld.current = e.altKey; }}
            viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
            preserveAspectRatio="xMidYMid meet"
            {...{ dir: "ltr" }}
            direction="ltr"
            role="group"
            aria-label={t("editor.planLabel")}
            tabIndex={-1}
            data-dragging={drag ? drag.mode : undefined}
            {...bind({ kind: "bg" })}
          >
            {bigFirst(rooms).map((room) => (
              <g
                key={room.key}
                className={styles.room}
                role="button"
                tabIndex={0}
                aria-label={t(room.key === entranceKey ? "editor.roomAriaDoor" : "editor.roomAria", {
                  name: label(room), kind: t(`editor.kind_${room.kind}`),
                })}
                aria-pressed={room.key === editor.selectedKey}
                aria-describedby={helpId}
                data-room={room.key}
                onKeyDown={(e) => onRoomKey(e, room)}
                {...bind({ kind: "room", key: room.key })}
              >
                <rect className={styles.hit} x={room.x * S} y={room.y * S} width={room.w * S} height={room.h * S} />
                <rect
                  className={styles.ring}
                  x={room.x * S + 11}
                  y={room.y * S + 11}
                  width={Math.max(room.w * S - 22, 0)}
                  height={Math.max(room.h * S - 22, 0)}
                />
              </g>
            ))}

            {selected ? (
              // The handles' group is never remounted: a handle holding the pointer must stay on the page.
              <g>
                <rect
                  // Only the frame shakes, and a new key for each refusal starts the shake again.
                  key={note?.shake === selected.key ? `no-${note.id}` : "frame"}
                  className={note?.shake === selected.key ? `${styles.frame} ${styles.shake}` : styles.frame}
                  x={selected.x * S + 6}
                  y={selected.y * S + 6}
                  width={Math.max(selected.w * S - 12, 0)}
                  height={Math.max(selected.h * S - 12, 0)}
                />
                {handles.map((h) => (
                  <g key={h.wall} data-handle={h.wall} {...bind({ kind: "handle", key: selected.key, wall: h.wall })}>
                    <rect className={h.wall === "n" || h.wall === "s" ? styles.grabNs : styles.grabEw} {...h.hit} />
                    <rect className={styles.bar} strokeWidth={1.5 * px} {...h.bar} />
                  </g>
                ))}
                {(editor.plan.furniture ?? [])
                  .filter((f) => f.roomKey === selected.key)
                  .map((item) => {
                    const fx = (selected.x + item.u * selected.w) * S;
                    const fy = (selected.y + item.v * selected.h) * S;
                    const hitSize = 52 * px;
                    return (
                      <g
                        key={item.id}
                        className={styles.furnHandle}
                        data-furniture={item.id}
                        {...bind({ kind: "furniture", id: item.id, roomKey: selected.key })}
                      >
                        <rect
                          className={styles.furnHit}
                          x={fx - hitSize / 2}
                          y={fy - hitSize / 2}
                          width={hitSize}
                          height={hitSize}
                        />
                        <circle className={styles.furnRing} cx={fx} cy={fy} r={16 * px} />
                        <circle
                          className={styles.furnDot}
                          cx={fx}
                          cy={fy}
                          r={7 * px}
                        />
                      </g>
                    );
                  })}
              </g>
            ) : null}
          </svg>
        </div>
        </div>
        {menu ? createPortal(
          <div
            className={styles.roomMenu}
            data-room-menu
            role="menu"
            aria-label={menuRoom ? roomLabel(menuRoom) : t("editor.menuCanvas")}
            style={{
              left: Math.max(8, Math.min(menu.x, (typeof window === "undefined" ? 360 : window.innerWidth) - 268)),
              top: Math.max(8, Math.min(menu.y, (typeof window === "undefined" ? 600 : window.innerHeight) - 280)),
            }}
          >
            {menuRoom ? (
              <>
                <p className={styles.menuTitle}><bdi>{roomLabel(menuRoom)}</bdi></p>
                {onChatRoom ? (
                  <button type="button" role="menuitem" onClick={() => { closeMenu(); onChatRoom(menuRoom.key); }}>{t("chat.openAbout", { room: roomLabel(menuRoom) })}</button>
                ) : (
                  <>
                    <button type="button" role="menuitem" aria-disabled="true" onClick={() => undefined}>{t("chat.open")}</button>
                    {chatWhy ? <p className={styles.menuWhy}>{chatWhy}</p> : null}
                  </>
                )}
                {onOpenRoomMemories ? (
                  <button type="button" role="menuitem" onClick={() => { closeMenu(); onOpenRoomMemories(menuRoom.key); }}>
                    {t("editor.addMemoryInRoom", { name: roomLabel(menuRoom) })}
                  </button>
                ) : null}
                <button type="button" role="menuitem" onClick={() => { closeMenu(); dispatch({ type: "duplicate", key: menuRoom.key }); }}>{t("editor.menuDuplicate")}</button>
                <button type="button" role="menuitem" onClick={() => { closeMenu(); dispatch({ type: "addInside", name: t("editor.newRoomName") }); }}>{t("editor.addInside")}</button>
                {onSeeOthers ? (
                  <button type="button" role="menuitem" onClick={() => { closeMenu(); onSeeOthers(); }}>{t("editor.menuOthers")}</button>
                ) : null}
                <button
                  type="button" role="menuitem" className={styles.menuDanger}
                  onClick={() => { closeMenu(); dispatch({ type: "remove", key: menuRoom.key }); }}
                >
                  {t("editor.menuRemove")}
                </button>
              </>
            ) : (
              <>
                <p className={styles.menuTitle}>{t("editor.menuCanvas")}</p>
                <button type="button" role="menuitem" onClick={() => { closeMenu(); dispatch({ type: "add", name: t("editor.newRoomName") }); }}>{t("editor.menuAddRoom")}</button>
                {onSeeOthers ? (
                  <button type="button" role="menuitem" onClick={() => { closeMenu(); onSeeOthers(); }}>{t("editor.menuOthers")}</button>
                ) : null}
              </>
            )}
          </div>,
          document.body,
        ) : null}
        <div className={styles.zoomBar} role="group" aria-label={t("editor.zoomLabel")}>
          <button type="button" onClick={() => zoomBy(1 / 1.25)} aria-label={t("editor.zoomOut")}>−</button>
          <button type="button" onClick={resetZoom} aria-label={t("editor.zoomReset")}>{Math.round(canvasView.k * 100)}%</button>
          <button type="button" onClick={() => zoomBy(1.25)} aria-label={t("editor.zoomIn")}>+</button>
        </div>
        </div>
      </div>

      <div className={`split-column ${styles.column}`}>
        {children ? <div className={styles.head}>{children}</div> : null}
        <div className={styles.tools}>
          <Toolbar
            addWhy={rooms.length >= MAX_ROOMS ? t("editor.whyFull", { max: MAX_ROOMS }) : null}
            undoWhy={canUndo(editor) ? null : t("editor.whyNoUndo")}
            redoWhy={canRedo(editor) ? null : t("editor.whyNoRedo")}
            selected={tools}
            sheetOpen={sheetKey !== null}
            sheetId={sheetId}
            onAdd={() => dispatch({ type: "add", name: t("editor.newRoomName") })}
            onAddInside={selected ? () => dispatch({ type: "addInside", name: t("editor.newRoomName") }) : undefined}
            onUndo={() => dispatch({ type: "undo" })}
            onRedo={() => dispatch({ type: "redo" })}
            onRename={() => dispatch({ type: "sheet", open: sheetKey === null })}
            onRemove={() => selected && dispatch({ type: "remove", key: selected.key })}
            onToggleDoor={(other) => selected && dispatch({ type: "toggleDoor", a: selected.key, b: other })}
            onAddFurniture={(kind, label) => selected && dispatch({ type: "addFurniture", roomKey: selected.key, kind, ...(label ? { label } : {}), itemLabel: label ?? t(`editor.furn_${kind}`) })}
            onRotateFurniture={(id) => {
              const f = (editor.plan.furniture ?? []).find((item) => item.id === id);
              dispatch({ type: "rotateFurniture", id, itemLabel: f ? (f.label ?? t(`editor.furn_${f.kind}`)) : "" });
            }}
            onRemoveFurniture={(id) => {
              const f = (editor.plan.furniture ?? []).find((item) => item.id === id);
              dispatch({ type: "removeFurniture", id, itemLabel: f ? (f.label ?? t(`editor.furn_${f.kind}`)) : "" });
            }}
            onOpenRoomMemories={selected && onOpenRoomMemories ? () => onOpenRoomMemories(selected.key) : undefined}
            onChatRoom={onChatRoom ? () => onChatRoom(selected?.key ?? CHAT_HOUSE) : undefined}
            chatWhy={!onChatRoom ? chatWhy : undefined}
            onBlocked={(why) => dispatch({ type: "say", text: why })}
          />
          <p className={styles.status} role="status" aria-live="polite">{message}</p>
          {selected && sheetKey === selected.key ? (
            <RoomSheet
              key={selected.key}
              id={sheetId}
              room={selected}
              onSave={(name, kind) => dispatch({ type: "saveRoom", key: selected.key, name, kind })}
              onCancel={() => dispatch({ type: "sheet", open: false })}
            />
          ) : null}
        </div>
        <p id={helpId} className={styles.help}>{t("editor.help")}</p>
      </div>
    </div>
  );
}
