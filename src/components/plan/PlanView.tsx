import type { CSSProperties, KeyboardEvent } from "react";
import { bounds, wallPoint } from "@/lib/geometry/rect";
import { translate } from "@/lib/i18n";
import type { Locale, Opening, Pin, Plan, Room, Wall } from "@/lib/plan/types";
import styles from "./PlanView.module.css";

/**
 * The floor plan as a drawing. No hooks and no browser APIs, so it renders
 * on the server; pass `onRoomTap` only from a client component.
 */
export interface PlanViewProps {
  plan: Plan;
  pins?: Pin[];
  selectedKey?: string | null;
  visitedKeys?: string[];
  /** Other people's plans, drawn behind as coloured outlines. */
  ghost?: { plan: Plan; color: string; label: string }[];
  /** Grid units. */
  marker?: { x: number; y: number } | null;
  onRoomTap?: (key: string) => void;
  locale: Locale;
  className?: string;
  /** Shown instead of `room.name`, e.g. a translated name. */
  roomLabel?: (room: Room) => string;
  /** Fill for a pin's dot; bone when omitted. */
  pinColor?: (pin: Pin) => string;
}

/** Drawing pixels per grid unit. */
const S = 40;
const PAD = 0.95;
const WALL = 5;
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
    gaps.push({ id: o.id, type: o.type, wall: o.wall, horizontal, line: horizontal ? p.y : p.x, at, half });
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

/** Wall strokes for every room, broken wherever an opening sits on that line. */
function wallPath(plan: Plan, gaps: Gap[]): string {
  const parts: string[] = [];
  for (const room of plan.rooms) {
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

function Openings({ gaps, entranceTitle }: { gaps: Gap[]; entranceTitle: string }) {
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
              d={`M${at(-g.half, -d)}L${at(g.half, -d)}M${at(-g.half, d)}L${at(g.half, d)}`}
            />
          );
        }
        return (
          <path
            key={g.id}
            className={styles.entrance}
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
  const per = rtl ? 0.46 : 0.5;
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
  const size = widest > room_w ? Math.max(base * 0.62, (base * room_w) / widest) : base;
  return { lines, size: n2(size), rtl };
}

export function PlanView({
  plan, pins, selectedKey = null, visitedKeys, ghost, marker, onRoomTap, locale, className, roomLabel, pinColor,
}: PlanViewProps) {
  const all = [...plan.rooms, ...(ghost ?? []).flatMap((g) => g.plan.rooms)];
  const box = bounds(all);
  const vb = {
    x: (box.x - PAD) * S,
    y: (box.y - PAD) * S,
    w: (Math.max(box.w, 2) + PAD * 2) * S,
    h: (Math.max(box.h, 2) + PAD * 2) * S,
  };
  const base = Math.min(Math.max(vb.w / 25, 14), 24);
  const gaps = gapsOf(plan);
  const visited = new Set(visitedKeys ?? []);
  const roomKeys = new Set(plan.rooms.map((r) => r.key));
  const countByRoom = new Map<string, number>();
  for (const pin of pins ?? []) countByRoom.set(pin.roomKey, (countByRoom.get(pin.roomKey) ?? 0) + 1);
  const nameOf = (room: Room) => roomLabel?.(room) ?? room.name;
  const interactive = onRoomTap !== undefined;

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
      {(ghost ?? []).map((g, i) => (
        <g key={i} className={styles.ghost} stroke={g.color} aria-label={g.label}>
          <title>{g.label}</title>
          {g.plan.rooms.map((r) => (
            <rect key={r.key} x={r.x * S} y={r.y * S} width={r.w * S} height={r.h * S} />
          ))}
        </g>
      ))}

      {plan.rooms.map((room) => {
        const name = nameOf(room);
        const selected = room.key === selectedKey;
        const state = selected ? styles.selected : visited.has(room.key) ? styles.visited : "";
        const aria = pins
          ? translate(locale, "walk.roomAria", {
              name,
              memories: translate(locale, memoriesKey(countByRoom.get(room.key) ?? 0), {
                count: countByRoom.get(room.key) ?? 0,
              }),
            })
          : name;
        const handlers = onRoomTap
          ? {
              role: "button",
              tabIndex: 0,
              "aria-label": aria,
              "aria-pressed": selected,
              onClick: () => onRoomTap(room.key),
              onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                onRoomTap(room.key);
              },
            }
          : {};
        return (
          <g
            key={room.key}
            className={[styles.room, state, interactive ? styles.tappable : ""].filter(Boolean).join(" ")}
            {...handlers}
          >
            <rect className={styles.floor} x={room.x * S} y={room.y * S} width={room.w * S} height={room.h * S} />
            <rect className={styles.glow} x={room.x * S} y={room.y * S} width={room.w * S} height={room.h * S} />
            <rect
              className={styles.focus}
              x={room.x * S + 6}
              y={room.y * S + 6}
              width={Math.max(room.w * S - 12, 0)}
              height={Math.max(room.h * S - 12, 0)}
            />
          </g>
        );
      })}

      <path className={styles.walls} d={wallPath(plan, gaps)} />
      <Openings gaps={gaps} entranceTitle={translate(locale, "walk.entrance")} />

      <g className={styles.pins} aria-hidden="true">
        {(pins ?? []).filter((p) => roomKeys.has(p.roomKey)).map((pin) => {
          const room = plan.rooms.find((r) => r.key === pin.roomKey) as Room;
          return (
            <circle
              key={pin.id}
              cx={n2((room.x + pin.u * room.w) * S)}
              cy={n2((room.y + pin.v * room.h) * S)}
              r={5.5}
              style={pinColor ? { fill: pinColor(pin) } : undefined}
            />
          );
        })}
      </g>

      <g className={styles.labels} aria-hidden={interactive ? true : undefined}>
        {plan.rooms.map((room) => {
          const label = fitLabel(nameOf(room), room, base);
          const cx = (room.x + room.w / 2) * S;
          const cy = (room.y + room.h / 2) * S;
          // The marker stands at the room's centre, so the name steps up out of its way.
          const lifted = marker != null && room.key === selectedKey;
          const lift = Math.max(Math.min(label.lines.length * label.size * 0.55 + 14, (room.h * S) / 2 - label.size), 0);
          return (
            <text
              key={room.key}
              className={styles.label}
              x={cx}
              y={cy - ((label.lines.length - 1) * label.size * 1.1) / 2}
              fontSize={label.size}
              direction={label.rtl ? "rtl" : "ltr"}
              lang={label.rtl ? "ar" : undefined}
              style={{ transform: `translateY(${lifted ? -n2(lift) : 0}px)` }}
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

      {marker ? (
        <g
          className={styles.marker}
          style={{ transform: `translate(${n2(marker.x * S)}px, ${n2(marker.y * S)}px)` } as CSSProperties}
          aria-hidden="true"
        >
          <circle r={10} />
        </g>
      ) : null}
    </svg>
  );
}
