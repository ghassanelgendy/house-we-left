import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import { bounds, wallPoint } from "@/lib/geometry/rect";
import { translate } from "@/lib/i18n";
import { furniturePaths } from "@/lib/plan/furnitureSvg";
import { resizeRoom } from "@/lib/plan/resize";
import type { ResizeHandle } from "@/lib/plan/resize";
import type { Locale, Opening, Pin, Plan, Rect, Room, Wall } from "@/lib/plan/types";
import styles from "./PlanView.module.css";

/** Rooms from the largest down, so a room inside another is drawn (and pressed) on top of it. */
export function bigFirst(rooms: Room[]): Room[] {
  return [...rooms].sort((a, b) => b.w * b.h - a.w * a.h);
}

/**
 * The floor plan as a drawing. No hooks and no browser APIs, so it renders
 * on the server; pass `onRoomTap` only from a client component.
 */
export type RoomTone = "agreed" | "contested" | "solo";
export type LayerVisibility = "full" | "ghost" | "hidden";

export interface PlanViewProps {
  plan: Plan;
  pins?: Pin[];
  selectedKey?: string | null;
  visitedKeys?: string[];
  /** Other people's plans, drawn behind as coloured outlines. */
  ghost?: { plan: Plan; color: string; label: string; visibility?: "full" | "ghost" }[];
  /** Grid units. */
  marker?: { x: number; y: number } | null;
  onRoomTap?: (key: string) => void;
  locale: Locale;
  className?: string;
  /** Shown instead of `room.name`, e.g. a translated name. */
  roomLabel?: (room: Room) => string;
  /** Fill for a pin's dot; bone when omitted. */
  pinColor?: (pin: Pin) => string;
  /** Draw the ghost outlines over the floors (still under the walls) instead of behind them. */
  ghostAbove?: boolean;
  /**
   * Rooms that are not in `plan` because only someone else drew them: a dashed
   * outline in that person's colour with the room's name, tappable like a room.
   */
  extraRooms?: { room: Room; color: string }[];
  /** A dashed jade rectangle in grid units, e.g. where most versions put the selected room. */
  outline?: { rect: Rect; label: string } | null;
  /** 0..1 for a room by key (1 when omitted): fades the room with its walls, doors and name. */
  roomOpacity?: (key: string) => number;
  /** How long a change of `roomOpacity` takes; 0 (the default) follows the caller frame by frame. */
  fadeMs?: number;
  /** Grid units to fit in view instead of the plan's own bounds, e.g. held still while a room is dragged. */
  fit?: Rect;
  /** Consensus classification for each room floor in Layers. */
  roomTone?: (key: string) => RoomTone | undefined;
  /** Called when an edge or corner resize handle on the selected room is dragged. */
  onRoomResize?: (key: string, next: Rect) => void;
}

/** The viewBox (in drawing pixels) that shows a rectangle of grid units with the plan's margin. */
export function planViewBox(box: Rect): { x: number; y: number; w: number; h: number } {
  return {
    x: (box.x - PAD) * S,
    y: (box.y - PAD) * S,
    w: (Math.max(box.w, 2) + PAD * 2) * S,
    h: (Math.max(box.h, 2) + PAD * 2) * S,
  };
}

/** Drawing pixels per grid unit. */
export const PLAN_SCALE = 40;
const S = PLAN_SCALE;
const PAD = 0.95;
const WALL = 5;
/** The marker's radius with its dark rim, in drawing pixels. */
const MARKER_R = 11.5;
const WIDTH: Record<Opening["type"], number> = { door: 0.9, entrance: 1.1, window: 1 };
const ARABIC = /[֐-ࣿיִ-﷿ﹰ-﻿]/;

/** Dictionary key for "n memories"; Arabic needs the dual and two plural forms. */
export function memoriesKey(count: number): string {
  if (count <= 0) return "walk.memories0";
  if (count === 1) return "walk.memories1";
  if (count === 2) return "walk.memories2";
  return count <= 10 ? "walk.memoriesFew" : "walk.memoriesMany";
}

interface Gap {
  id: string;
  /** Key of the room the opening is measured on. */
  room: string;
  type: Opening["type"];
  wall: Wall;
  horizontal: boolean;
  /** Position of the wall line (y for horizontal walls, x for vertical). */
  line: number;
  /** Centre along the wall. */
  at: number;
  half: number;
}

function gapsOf(plan: Plan): Gap[] {
  const rooms = new Map(plan.rooms.map((r) => [r.key, r]));
  const gaps: Gap[] = [];
  for (const o of plan.openings) {
    const room = rooms.get(o.a);
    if (!room) continue;
    const horizontal = o.wall === "n" || o.wall === "s";
    const length = horizontal ? room.w : room.h;
    const half = Math.min(WIDTH[o.type] / 2, length / 2 - 0.15);
    if (half <= 0) continue;
    const start = horizontal ? room.x : room.y;
    const p = wallPoint(room, o.wall, o.offset);
    const at = Math.min(Math.max(horizontal ? p.x : p.y, start + half + 0.1), start + length - half - 0.1);
    gaps.push({ id: o.id, room: o.a, type: o.type, wall: o.wall, horizontal, line: horizontal ? p.y : p.x, at, half });
  }
  return gaps;
}

/** 0..1, fixed for a given string: gives each wall end its own small overshoot. */
function jitter(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

const n2 = (v: number) => Math.round(v * 100) / 100;

/** Wall strokes for one room, broken wherever an opening sits on that line. */
function wallPath(room: Room, gaps: Gap[]): string {
  const parts: string[] = [];
  {
    for (const wall of ["n", "e", "s", "w"] as const) {
      const horizontal = wall === "n" || wall === "s";
      const line = wall === "n" ? room.y : wall === "s" ? room.y + room.h : wall === "w" ? room.x : room.x + room.w;
      const from = horizontal ? room.x : room.y;
      const to = from + (horizontal ? room.w : room.h);
      const cuts = gaps
        .filter((g) => g.horizontal === horizontal && Math.abs(g.line - line) < 1e-6 && g.at > from && g.at < to)
        .map((g) => [Math.max(g.at - g.half, from + 0.1), Math.min(g.at + g.half, to - 0.1)] as const)
        .filter(([a, b]) => b > a)
        .sort((a, b) => a[0] - b[0]);
      const over = (end: string) => (WALL / 2 + jitter(`${room.key}${wall}${end}`) * 2.5) / S;
      let cursor = from - over("a");
      const runs: [number, number][] = [];
      for (const [a, b] of cuts) {
        if (a > cursor) runs.push([cursor, a]);
        cursor = Math.max(cursor, b);
      }
      runs.push([cursor, to + over("b")]);
      for (const [a, b] of runs) {
        parts.push(
          horizontal
            ? `M${n2(a * S)} ${n2(line * S)}H${n2(b * S)}`
            : `M${n2(line * S)} ${n2(a * S)}V${n2(b * S)}`,
        );
      }
    }
  }
  return parts.join("");
}

/** Unit vectors: `t` runs along the wall, `n` points into the room the opening belongs to. */
function frame(g: Gap) {
  const t = g.horizontal ? { x: 1, y: 0 } : { x: 0, y: 1 };
  const n = g.wall === "n" ? { x: 0, y: 1 } : g.wall === "s" ? { x: 0, y: -1 } : g.wall === "w" ? { x: 1, y: 0 } : { x: -1, y: 0 };
  const c = g.horizontal ? { x: g.at, y: g.line } : { x: g.line, y: g.at };
  return { t, n, c };
}

function Openings(
  { gaps, entranceTitle, styleOf }: { gaps: Gap[]; entranceTitle: string; styleOf: (key: string) => CSSProperties | undefined },
) {
  return (
    <g className={styles.openings}>
      {gaps.map((g) => {
        const { t, n, c } = frame(g);
        const at = (along: number, inward: number) =>
          `${n2((c.x + t.x * along + n.x * inward) * S)} ${n2((c.y + t.y * along + n.y * inward) * S)}`;
        if (g.type === "door") {
          const r = n2(g.half * 2 * S);
          const sweep = n.x * t.y - n.y * t.x > 0 ? 1 : 0;
          return (
            <path
              key={g.id}
              className={styles.swing}
              style={styleOf(g.room)}
              d={`M${at(-g.half, 0)}L${at(-g.half, g.half * 2)}A${r} ${r} 0 0 ${sweep} ${at(g.half, 0)}`}
            />
          );
        }
        if (g.type === "window") {
          const d = 2.2 / S;
          return (
            <path
              key={g.id}
              className={styles.window}
              style={styleOf(g.room)}
              d={`M${at(-g.half, -d)}L${at(g.half, -d)}M${at(-g.half, d)}L${at(g.half, d)}`}
            />
          );
        }
        return (
          <path
            key={g.id}
            className={styles.entrance}
            style={styleOf(g.room)}
            d={`M${at(-0.3, -0.78)}L${at(0.3, -0.78)}L${at(0, -0.26)}Z`}
          >
            <title>{entranceTitle}</title>
          </path>
        );
      })}
    </g>
  );
}

interface Label { lines: string[]; size: number; rtl: boolean }

/** Fits a room name inside its room: one line, else two, else smaller type. */
function fitLabel(text: string, room: Room, base: number): Label {
  const rtl = ARABIC.test(text);
  // Average glyph width over size for PT Sans and Noto Sans Arabic, with a little to spare.
  const per = rtl ? 0.5 : 0.56;
  const room_w = room.w * S - 14;
  const widthOf = (line: string, size: number) => Math.max(line.length, 2) * size * per;
  let lines = [text];
  if (widthOf(text, base) > room_w && room.h * S > base * 2.6) {
    const words = text.split(/\s+/).filter(Boolean);
    let best: string[] | null = null;
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
      const widest = Math.max(pair[0]!.length, pair[1]!.length);
      if (!best || widest < Math.max(best[0]!.length, best[1]!.length)) best = pair;
    }
    if (best) lines = best;
  }
  const widest = Math.max(...lines.map((l) => widthOf(l, base)));
  const size = widest > room_w ? Math.max(base * 0.5, (base * room_w) / widest) : base;
  return { lines, size: n2(size), rtl };
}

const PIN_R = 5.5;

/** How far a room's name steps up while the walk's marker stands at the room's centre. */
function labelLift(label: Label, room: Room): number {
  const half = (label.lines.length * label.size * 1.1) / 2;
  return Math.max(Math.min(half + MARKER_R + 12, (room.h * S) / 2 - half - 6), 0);
}

/**
 * Where a pin's dot is drawn. A dot that would sit on the room's name (or on
 * the marker, when it stands in this room) moves straight down, or up when
 * there is no room below, until it is clear of both.
 */
function pinSpot(pin: Pin, room: Room, label: Label, marked: boolean): { cx: number; cy: number } {
  const cx = (room.x + pin.u * room.w) * S;
  const cy = (room.y + pin.v * room.h) * S;
  const midX = (room.x + room.w / 2) * S;
  const midY = (room.y + room.h / 2) * S;
  const clear = PIN_R + 2;
  const halfW = (Math.max(...label.lines.map((l) => l.length)) * label.size * 0.5) / 2 + clear;
  const halfH = (label.lines.length * label.size * 1.1) / 2 + clear;
  const nameY = midY - (marked ? labelLift(label, room) : 0);
  const top = nameY - halfH;
  const bottom = marked ? Math.max(nameY + halfH, midY + MARKER_R + clear) : nameY + halfH;
  if (Math.abs(cx - midX) >= halfW || cy <= top || cy >= bottom) return { cx: n2(cx), cy: n2(cy) };
  const fitsBelow = bottom + PIN_R + WALL <= (room.y + room.h) * S;
  const fitsAbove = top - PIN_R - WALL >= room.y * S;
  const down = fitsBelow && (cy >= nameY || !fitsAbove);
  return { cx: n2(cx), cy: n2(down || !fitsAbove ? bottom : top) };
}

interface ResizeDrag {
  pointerId: number;
  startX: number;
  startY: number;
  origin: Rect;
}

const resizeDrags = new WeakMap<Element, ResizeDrag>();

const RESIZE_HANDLES: { handle: ResizeHandle; cursor: string }[] = [
  { handle: "n", cursor: "cursor_ns" },
  { handle: "s", cursor: "cursor_ns" },
  { handle: "e", cursor: "cursor_ew" },
  { handle: "w", cursor: "cursor_ew" },
  { handle: "nw", cursor: "cursor_nwse" },
  { handle: "se", cursor: "cursor_nwse" },
  { handle: "ne", cursor: "cursor_nesw" },
  { handle: "sw", cursor: "cursor_nesw" },
];

function handleCoords(room: Room, handle: ResizeHandle): { cx: number; cy: number } {
  const cx = handle.includes("w") ? room.x : handle.includes("e") ? room.x + room.w : room.x + room.w / 2;
  const cy = handle.includes("n") ? room.y : handle.includes("s") ? room.y + room.h : room.y + room.h / 2;
  return { cx: n2(cx * S), cy: n2(cy * S) };
}

function pointerGridDelta(
  el: SVGGraphicsElement,
  dxPx: number,
  dyPx: number,
  vb: { w: number; h: number },
): { dx: number; dy: number } {
  const svg = el.ownerSVGElement;
  if (!svg) return { dx: dxPx / S, dy: dyPx / S };
  const ctm = svg.getScreenCTM();
  if (ctm && ctm.a > 0 && ctm.d > 0) {
    return { dx: dxPx / (ctm.a * S), dy: dyPx / (ctm.d * S) };
  }
  const rect = svg.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    return { dx: (dxPx * (vb.w / rect.width)) / S, dy: (dyPx * (vb.h / rect.height)) / S };
  }
  return { dx: dxPx / S, dy: dyPx / S };
}

export function PlanView({
  plan, pins, selectedKey = null, visitedKeys, ghost, marker, onRoomTap, locale, className, roomLabel, pinColor,
  ghostAbove = false, extraRooms, outline, roomOpacity, fadeMs = 0, fit, roomTone, onRoomResize,
}: PlanViewProps) {
  const all = [
    ...plan.rooms,
    ...(ghost ?? []).flatMap((g) => g.plan.rooms),
    ...(extraRooms ?? []).map((e) => e.room),
  ];
  const vb = planViewBox(fit ?? bounds(all));
  const base = Math.min(Math.max(vb.w / 25, 14), 24);
  const gaps = gapsOf(plan);
  const visited = new Set(visitedKeys ?? []);
  const roomKeys = new Set(plan.rooms.map((r) => r.key));
  const countByRoom = new Map<string, number>();
  for (const pin of pins ?? []) countByRoom.set(pin.roomKey, (countByRoom.get(pin.roomKey) ?? 0) + 1);
  const nameOf = (room: Room) => roomLabel?.(room) ?? room.name;
  const interactive = onRoomTap !== undefined || onRoomResize !== undefined;
  const selectedRoom = onRoomResize && selectedKey ? plan.rooms.find((r) => r.key === selectedKey) ?? null : null;
  /** Inline opacity for whatever belongs to a room; nothing when the caller does not fade rooms. */
  const fade = (key: string, extra?: CSSProperties): CSSProperties | undefined => {
    if (!roomOpacity) return extra;
    const opacity = roomOpacity(key);
    return fadeMs > 0
      ? { ...extra, opacity, transition: `opacity ${fadeMs}ms ease-out, transform 240ms ease-out` }
      : { ...extra, opacity };
  };
  const tapProps = (key: string, aria: string, selected: boolean) =>
    onRoomTap
      ? {
          role: "button",
          tabIndex: 0,
          "aria-label": aria,
          "aria-pressed": selected,
          onClick: () => onRoomTap(key),
          onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            onRoomTap(key);
          },
        }
      : {};
  const ghosts = (ghost ?? []).map((g, i) => (
    <g
      key={i}
      className={[ghostAbove ? styles.ghostAbove : styles.ghost, g.visibility === "ghost" ? styles.ghostShaded : ""].filter(Boolean).join(" ")}
      stroke={g.color}
      aria-label={g.label}
    >
      <title>{g.label}</title>
      {g.plan.rooms.map((r) => (
        <rect key={r.key} x={n2(r.x * S)} y={n2(r.y * S)} width={n2(r.w * S)} height={n2(r.h * S)} />
      ))}
    </g>
  ));

  return (
    <svg
      className={[styles.plan, className].filter(Boolean).join(" ")}
      viewBox={`${n2(vb.x)} ${n2(vb.y)} ${n2(vb.w)} ${n2(vb.h)}`}
      preserveAspectRatio="xMidYMid meet"
      {...{ dir: "ltr" }}
      direction="ltr"
      role={interactive ? "group" : "img"}
      aria-label={translate(locale, "walk.planLabel")}
    >
      {ghostAbove ? null : ghosts}

      {bigFirst(plan.rooms).map((room) => {
        const name = nameOf(room);
        const selected = room.key === selectedKey;
        const state = selected ? styles.selected : visited.has(room.key) ? styles.visited : "";
        const tone = roomTone?.(room.key);
        const toneClass = tone ? styles[`tone_${tone}`] : "";
        const aria = pins
          ? translate(locale, "walk.roomAria", {
              name,
              memories: translate(locale, memoriesKey(countByRoom.get(room.key) ?? 0), {
                count: countByRoom.get(room.key) ?? 0,
              }),
            })
          : name;
        return (
          <g
            key={room.key}
            className={[styles.room, state, toneClass, interactive ? styles.tappable : ""].filter(Boolean).join(" ")}
            style={fade(room.key)}
            data-room-key={room.key}
            {...tapProps(room.key, aria, selected)}
          >
            <rect className={styles.floor} x={n2(room.x * S)} y={n2(room.y * S)} width={n2(room.w * S)} height={n2(room.h * S)} />
            <rect className={styles.glow} x={n2(room.x * S)} y={n2(room.y * S)} width={n2(room.w * S)} height={n2(room.h * S)} />
            <rect
              className={styles.focus}
              x={n2(room.x * S + 6)}
              y={n2(room.y * S + 6)}
              width={n2(Math.max(room.w * S - 12, 0))}
              height={n2(Math.max(room.h * S - 12, 0))}
            />
          </g>
        );
      })}

      {(extraRooms ?? []).map(({ room, color }) => {
        const selected = room.key === selectedKey;
        return (
          <g
            key={room.key}
            className={[styles.room, styles.extra, selected ? styles.selected : "", interactive ? styles.tappable : ""]
              .filter(Boolean).join(" ")}
            {...tapProps(room.key, nameOf(room), selected)}
          >
            <rect className={styles.glow} x={n2(room.x * S)} y={n2(room.y * S)} width={n2(room.w * S)} height={n2(room.h * S)} />
            <rect
              className={styles.extraLine}
              stroke={color}
              x={n2(room.x * S + 2)}
              y={n2(room.y * S + 2)}
              width={n2(Math.max(room.w * S - 4, 0))}
              height={n2(Math.max(room.h * S - 4, 0))}
            />
            <rect
              className={styles.focus}
              x={n2(room.x * S + 8)}
              y={n2(room.y * S + 8)}
              width={n2(Math.max(room.w * S - 16, 0))}
              height={n2(Math.max(room.h * S - 16, 0))}
            />
          </g>
        );
      })}

      {ghostAbove ? ghosts : null}

      {bigFirst(plan.rooms).map((room) => (
        <path key={room.key} className={styles.walls} d={wallPath(room, gaps)} style={fade(room.key)} />
      ))}
      <Openings gaps={gaps} entranceTitle={translate(locale, "walk.entrance")} styleOf={(key) => fade(key)} />

      {outline ? (
        <rect
          className={styles.outline}
          x={n2(outline.rect.x * S + 7)}
          y={n2(outline.rect.y * S + 7)}
          width={n2(Math.max(outline.rect.w * S - 14, 0))}
          height={n2(Math.max(outline.rect.h * S - 14, 0))}
        >
          <title>{outline.label}</title>
        </rect>
      ) : null}

      <g aria-hidden="true" style={{ color: "rgba(227, 226, 218, 0.55)" }}>
        {(plan.furniture ?? []).filter((f) => roomKeys.has(f.roomKey)).map((item) => {
          const room = plan.rooms.find((r) => r.key === item.roomKey) as Room;
          const fx = n2((room.x + item.u * room.w) * S);
          const fy = n2((room.y + item.v * room.h) * S);
          return (
            <g
              key={item.id}
              transform={`translate(${fx}, ${fy}) rotate(${item.rot})`}
              style={fade(item.roomKey)}
              dangerouslySetInnerHTML={{ __html: furniturePaths(item.kind, item.label, item.rot) }}
            />
          );
        })}
      </g>

      <g className={styles.pins} aria-hidden="true">
        {(pins ?? []).filter((p) => roomKeys.has(p.roomKey)).map((pin) => {
          const room = plan.rooms.find((r) => r.key === pin.roomKey) as Room;
          return (
            <circle
              key={pin.id}
              {...pinSpot(pin, room, fitLabel(nameOf(room), room, base), marker != null && room.key === selectedKey)}
              r={PIN_R}
              style={fade(pin.roomKey, pinColor ? { fill: pinColor(pin) } : undefined)}
            />
          );
        })}
      </g>

      <g className={styles.labels} aria-hidden={interactive ? true : undefined}>
        {[...plan.rooms.map((room) => ({ room, color: null as string | null })), ...(extraRooms ?? [])].map(({ room, color }) => {
          const label = fitLabel(nameOf(room), room, base);
          const cx = n2((room.x + room.w / 2) * S);
          const cy = (room.y + room.h / 2) * S;
          // The marker stands at the room's centre, so the name steps up clear of it:
          // half the name's height, the marker's radius and a gap, kept inside the room.
          const lifted = marker != null && room.key === selectedKey;
          const lift = labelLift(label, room);
          return (
            <text
              key={room.key}
              className={styles.label}
              x={cx}
              y={n2(cy - ((label.lines.length - 1) * label.size * 1.1) / 2)}
              fontSize={label.size}
              direction={label.rtl ? "rtl" : "ltr"}
              lang={label.rtl ? "ar" : undefined}
              style={fade(room.key, {
                transform: `translateY(${lifted ? -n2(lift) : 0}px)`,
                ...(color ? { fill: color } : null),
              })}
            >
              {label.lines.map((line, i) => (
                <tspan key={i} x={cx} dy={i === 0 ? 0 : label.size * 1.1}>
                  {line}
                </tspan>
              ))}
            </text>
          );
        })}
      </g>


      {selectedRoom && onRoomResize ? (
        <g className={styles.resizeHandles}>
          {RESIZE_HANDLES.map(({ handle, cursor }) => {
            const { cx, cy } = handleCoords(selectedRoom, handle);
            const isCorner = handle.length === 2;
            const size = isCorner ? 11 : 10;
            const half = size / 2;
            const onPointerDown = (e: PointerEvent<SVGRectElement>) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              resizeDrags.set(e.currentTarget, {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                origin: { x: selectedRoom.x, y: selectedRoom.y, w: selectedRoom.w, h: selectedRoom.h },
              });
            };
            const onPointerMove = (e: PointerEvent<SVGRectElement>) => {
              const drag = resizeDrags.get(e.currentTarget);
              if (!drag || drag.pointerId !== e.pointerId) return;
              const { dx, dy } = pointerGridDelta(e.currentTarget, e.clientX - drag.startX, e.clientY - drag.startY, vb);
              const resized = resizeRoom({ ...selectedRoom, ...drag.origin }, handle, dx, dy, plan.rooms);
              if (resized) onRoomResize(selectedRoom.key, { x: resized.x, y: resized.y, w: resized.w, h: resized.h });
            };
            const endDrag = (e: PointerEvent<SVGRectElement>) => {
              const drag = resizeDrags.get(e.currentTarget);
              if (drag && drag.pointerId === e.pointerId) {
                resizeDrags.delete(e.currentTarget);
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }
            };
            return (
              <rect
                key={handle}
                data-resize-handle={handle}
                className={[styles.resizeHandle, styles[cursor]].filter(Boolean).join(" ")}
                x={n2(cx - half)}
                y={n2(cy - half)}
                width={size}
                height={size}
                rx={isCorner ? 2 : 3}
                aria-label={`${nameOf(selectedRoom)} ${handle}`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
              />
            );
          })}
        </g>
      ) : null}

      {marker ? (
        <g
          className={styles.marker}
          style={{ transform: `translate(${n2(marker.x * S)}px, ${n2(marker.y * S)}px)` } as CSSProperties}
          aria-hidden="true"
        >
          <circle r={MARKER_R - 1.5} />
        </g>
      ) : null}
    </svg>
  );
}
