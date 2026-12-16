/**
 * A floor plan as a standalone SVG file, for printing and for the download.
 * It draws what PlanView draws (walls broken at openings, door swings,
 * window marks, the entrance triangle, room names), in ink on white paper,
 * with no CSS and no script, so any viewer or printer shows it the same.
 */
import { bounds, wallPoint } from "../geometry/rect.ts";
import { translate } from "../i18n/index.ts";
import { furniturePaths } from "./furnitureSvg.ts";
import type { Locale, Opening, Plan, Rect, Room, Wall } from "./types.ts";

/** Drawing pixels per grid unit; the same scale as PlanView. */
export const SVG_SCALE = 40;
const S = SVG_SCALE;
const PAD = 0.95;
const WALL = 5;
const WIDTH: Record<Opening["type"], number> = { door: 0.9, entrance: 1.1, window: 1 };
const ARABIC = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
const INK = "#161c1a";
const MUTED = "#4d5450";
const PAPER = "#ffffff";
const FONT = "Boska, 'Noto Naskh Arabic', Georgia, 'Times New Roman', serif";
/** The printed width never exceeds this, so the plan fits an A4 page with 12 mm margins. */
const MAX_WIDTH_MM = 186;
const MAX_HEIGHT_MM = 200;
/** One grid unit (about half a metre) is at most this many millimetres on paper. */
const MAX_MM_PER_UNIT = 10;

const n2 = (v: number) => Math.round(v * 100) / 100;

/** Text made safe for XML content and attribute values; drops characters XML forbids. */
export function escapeXml(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** The viewBox (in drawing pixels) that shows a rectangle of grid units with the plan's margin. */
export function svgViewBox(box: Rect): { x: number; y: number; w: number; h: number } {
  return {
    x: (box.x - PAD) * S,
    y: (box.y - PAD) * S,
    w: (Math.max(box.w, 2) + PAD * 2) * S,
    h: (Math.max(box.h, 2) + PAD * 2) * S,
  };
}

interface Gap {
  id: string;
  type: Opening["type"];
  wall: Wall;
  horizontal: boolean;
  line: number;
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

/** 0..1, fixed for a given string: each wall end gets its own small overshoot, as on screen. */
function jitter(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

function wallPath(room: Room, gaps: Gap[]): string {
  const parts: string[] = [];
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
  return parts.join("");
}

function openingPath(g: Gap): { d: string; type: Opening["type"] } {
  const t = g.horizontal ? { x: 1, y: 0 } : { x: 0, y: 1 };
  const n = g.wall === "n" ? { x: 0, y: 1 } : g.wall === "s" ? { x: 0, y: -1 } : g.wall === "w" ? { x: 1, y: 0 } : { x: -1, y: 0 };
  const c = g.horizontal ? { x: g.at, y: g.line } : { x: g.line, y: g.at };
  const at = (along: number, inward: number) =>
    `${n2((c.x + t.x * along + n.x * inward) * S)} ${n2((c.y + t.y * along + n.y * inward) * S)}`;
  if (g.type === "door") {
    const r = n2(g.half * 2 * S);
    const sweep = n.x * t.y - n.y * t.x > 0 ? 1 : 0;
    return { type: g.type, d: `M${at(-g.half, 0)}L${at(-g.half, g.half * 2)}A${r} ${r} 0 0 ${sweep} ${at(g.half, 0)}` };
  }
  if (g.type === "window") {
    const d = 2.2 / S;
    return { type: g.type, d: `M${at(-g.half, -d)}L${at(g.half, -d)}M${at(-g.half, d)}L${at(g.half, d)}` };
  }
  return { type: g.type, d: `M${at(-0.3, -0.78)}L${at(0.3, -0.78)}L${at(0, -0.26)}Z` };
}

/** A room name in one or two lines, shrunk when it is still too wide for its room. */
export function fitLabel(text: string, room: Room, base: number): { lines: string[]; size: number; rtl: boolean } {
  const rtl = ARABIC.test(text);
  const per = rtl ? 0.46 : 0.5;
  const roomW = room.w * S - 14;
  const widthOf = (line: string, size: number) => Math.max(line.length, 2) * size * per;
  let lines = [text];
  if (widthOf(text, base) > roomW && room.h * S > base * 2.6) {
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
  const size = widest > roomW ? Math.max(base * 0.62, (base * roomW) / widest) : base;
  return { lines, size: n2(size), rtl };
}

export interface PlanSvgOptions {
  /** Printed above the plan; nothing is printed when omitted or blank. */
  title?: string;
  /** Room names to print instead of `room.name`, by room key (e.g. a translation). */
  labels?: Record<string, string>;
  /** Language of the file's own words (its accessible name, the entrance); English when omitted. */
  locale?: Locale;
}

/**
 * The plan as a complete SVG document: white paper, ink walls, door swings,
 * window marks, the entrance, room names and an optional title. Its size is
 * given in millimetres so it prints at a sensible scale. Every text is escaped.
 */
export function planToSvg(plan: Plan, opts: PlanSvgOptions = {}): string {
  const locale: Locale = opts.locale ?? "en";
  const vb = svgViewBox(bounds(plan.rooms));
  const base = Math.min(Math.max(vb.w / 25, 14), 24);
  const title = (opts.title ?? "").trim();
  const titleRtl = ARABIC.test(title);
  const titleSize = n2(Math.min(Math.max(vb.w / 18, 20), 40));
  const band = title ? n2(titleSize * 2) : 0;
  const box = { x: vb.x, y: vb.y - band, w: vb.w, h: vb.h + band };
  const mmPerPx = Math.min(MAX_WIDTH_MM / box.w, MAX_HEIGHT_MM / box.h, MAX_MM_PER_UNIT / S);
  const gaps = gapsOf(plan);
  const nameOf = (room: Room) => {
    const given = opts.labels?.[room.key];
    return given !== undefined && given.trim() !== "" ? given : room.name;
  };
  const label = escapeXml(translate(locale, "walk.planLabel"));

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" dir="ltr" direction="ltr"`
      + ` width="${n2(box.w * mmPerPx)}mm" height="${n2(box.h * mmPerPx)}mm"`
      + ` viewBox="${n2(box.x)} ${n2(box.y)} ${n2(box.w)} ${n2(box.h)}"`
      + ` role="img" aria-label="${title ? escapeXml(title) : label}"`
      + ` font-family="${escapeXml(FONT)}">`,
  );
  out.push(`<title>${title ? escapeXml(title) : label}</title>`);
  out.push(`<rect x="${n2(box.x)}" y="${n2(box.y)}" width="${n2(box.w)}" height="${n2(box.h)}" fill="${PAPER}"/>`);
  if (title) {
    const x = titleRtl ? box.x + box.w - S * 0.5 : box.x + S * 0.5;
    out.push(
      `<text x="${n2(x)}" y="${n2(box.y + titleSize * 1.15)}" font-size="${titleSize}" fill="${INK}"`
        // "start" is the right-hand end of right-to-left text.
        + ` text-anchor="start" direction="${titleRtl ? "rtl" : "ltr"}"`
        + `${titleRtl ? ` xml:lang="ar"` : ""}>${escapeXml(title)}</text>`,
    );
  }
  out.push(`<g class="walls" fill="none" stroke="${INK}" stroke-width="${WALL}" stroke-linecap="butt">`);
  for (const room of plan.rooms) out.push(`<path d="${wallPath(room, gaps)}"/>`);
  out.push(`</g>`);
  out.push(`<g class="openings">`);
  for (const g of gaps) {
    const { d, type } = openingPath(g);
    if (type === "door") out.push(`<path d="${d}" fill="none" stroke="${MUTED}" stroke-width="1.5"/>`);
    else if (type === "window") out.push(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.5"/>`);
    else out.push(`<path d="${d}" fill="${INK}"><title>${escapeXml(translate(locale, "walk.entrance"))}</title></path>`);
  }
  out.push(`</g>`);
  if (plan.furniture && plan.furniture.length > 0) {
    const byKey = new Map(plan.rooms.map((r) => [r.key, r]));
    out.push(`<g class="furniture" color="${MUTED}" opacity="0.65">`);
    for (const item of plan.furniture) {
      const room = byKey.get(item.roomKey);
      if (!room) continue;
      const fx = n2((room.x + item.u * room.w) * S);
      const fy = n2((room.y + item.v * room.h) * S);
      out.push(`<g transform="translate(${fx}, ${fy}) rotate(${item.rot})">${furniturePaths(item.kind, item.label, item.rot)}</g>`);
    }
    out.push(`</g>`);
  }
  out.push(`<g class="labels" fill="${INK}" text-anchor="middle">`);
  for (const room of plan.rooms) {
    const fit = fitLabel(nameOf(room), room, base);
    const cx = n2((room.x + room.w / 2) * S);
    const cy = (room.y + room.h / 2) * S;
    const top = n2(cy - ((fit.lines.length - 1) * fit.size * 1.1) / 2 + fit.size * 0.35);
    const spans = fit.lines
      .map((line, i) => `<tspan x="${cx}" dy="${i === 0 ? 0 : n2(fit.size * 1.1)}">${escapeXml(line)}</tspan>`)
      .join("");
    out.push(
      `<text class="room" x="${cx}" y="${top}" font-size="${fit.size}" direction="${fit.rtl ? "rtl" : "ltr"}"`
        + `${fit.rtl ? ` xml:lang="ar"` : ""}>${spans}</text>`,
    );
  }
  out.push(`</g>`);
  out.push(`</svg>`);
  return out.join("\n");
}
