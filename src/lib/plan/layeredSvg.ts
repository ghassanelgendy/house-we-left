/**
 * Composite layered blueprint diagram of a house: every relative's floor plan
 * and memory pins overlaid in their distinct color on the moss-black blueprint
 * stage, with a color-coded legend ("whose version is which color") below.
 */
import { bounds } from "../geometry/rect.ts";
import { translate } from "../i18n/index.ts";
import { isRtl } from "../i18n/locales.ts";
import { memberColor } from "./colors.ts";
import { furniturePaths } from "./furnitureSvg.ts";
import { escapeXml } from "./svg.ts";
import type { House, Locale, Rect } from "./types.ts";

const S = 38;
const PAD_X = 48;
const HEADER_H = 88;
const LEGEND_ROW_H = 34;
const BG = "#161c1a";
const GRID = "rgba(159, 199, 184, 0.06)";
const INK = "#e3e2da";
const MUTED = "#8e948d";
const FONT = "Boska, 'Noto Naskh Arabic', Georgia, serif";

function allBounds(house: House): Rect {
  const rects = house.versions.flatMap((v) => v.plan.rooms);
  if (rects.length === 0) return { x: 0, y: 0, w: 10, h: 8 };
  return bounds(rects);
}

export function houseToLayeredSvg(house: House, locale: Locale = house.locale): string {
  const box = allBounds(house);
  const planW = Math.max(box.w, 6) * S;
  const planH = Math.max(box.h, 5) * S;
  const legendCols = Math.min(Math.max(house.versions.length, 1), 2);
  const legendRows = Math.ceil(Math.max(house.versions.length, 1) / legendCols);
  const legendH = 44 + legendRows * LEGEND_ROW_H + 24;

  const width = Math.max(760, Math.ceil(planW + PAD_X * 2));
  const height = HEADER_H + Math.ceil(planH) + 32 + legendH;
  const ox = (width - planW) / 2 - box.x * S;
  const oy = HEADER_H - box.y * S;

  const rtl = isRtl(locale);
  const dir = rtl ? ' dir="rtl"' : "";
  const titleX = rtl ? width - PAD_X : PAD_X;
  const anchor = rtl ? "end" : "start";

  const versionsLabel = translate(locale, "keep.layeredSubtitle", {
    versions: house.versions.length,
    pins: house.pins.length,
  });

  const gridLines: string[] = [];
  for (let gx = 0; gx <= width; gx += 40) {
    gridLines.push(`<line x1="${gx}" y1="0" x2="${gx}" y2="${height}" stroke="${GRID}" stroke-width="1"/>`);
  }
  for (let gy = 0; gy <= height; gy += 40) {
    gridLines.push(`<line x1="0" y1="${gy}" x2="${width}" y2="${gy}" stroke="${GRID}" stroke-width="1"/>`);
  }

  const layers = house.versions
    .map((version, idx) => {
      const color = memberColor(house, version.memberId);
      const member = house.members.find((m) => m.id === version.memberId);
      const name = member?.displayName ?? `${idx + 1}`;
      const rooms = version.plan.rooms
        .map((r) => {
          const rx = Math.round((r.x * S + ox) * 10) / 10;
          const ry = Math.round((r.y * S + oy) * 10) / 10;
          const rw = Math.round(r.w * S * 10) / 10;
          const rh = Math.round(r.h * S * 10) / 10;
          const cx = rx + rw / 2;
          const cy = ry + rh / 2;
          const label = escapeXml(r.name || r.kind);
          return [
            `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="${color}" fill-opacity="0.11" stroke="${color}" stroke-width="3" stroke-opacity="0.9"/>`,
            idx === 0 || version.plan.rooms.length <= 8
              ? `<text x="${cx}" y="${cy}" fill="${color}" fill-opacity="0.92" font-size="13" text-anchor="middle" dominant-baseline="central">${label}</text>`
              : "",
          ].join("");
        })
        .join("");

      const roomMap = new Map(version.plan.rooms.map((r) => [r.key, r]));
      const fallbackPlan = house.versions[0]?.plan.rooms ?? [];
      const pins = house.pins
        .filter((p) => p.memberId === version.memberId)
        .map((p) => {
          const room = roomMap.get(p.roomKey) ?? fallbackPlan.find((r) => r.key === p.roomKey);
          if (!room) return "";
          const px = Math.round(((room.x + p.u * room.w) * S + ox) * 10) / 10;
          const py = Math.round(((room.y + p.v * room.h) * S + oy) * 10) / 10;
          return [
            `<circle cx="${px}" cy="${py}" r="6.5" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="1.5"/>`,
            `<circle cx="${px}" cy="${py}" r="2.6" fill="${color}"/>`,
          ].join("");
        })
        .join("");

      const furn = (version.plan.furniture ?? [])
        .map((f) => {
          const room = roomMap.get(f.roomKey);
          if (!room) return "";
          const fx = Math.round(((room.x + f.u * room.w) * S + ox) * 10) / 10;
          const fy = Math.round(((room.y + f.v * room.h) * S + oy) * 10) / 10;
          return `<g transform="translate(${fx},${fy}) rotate(${f.rot})" color="${color}" opacity="0.55">${furniturePaths(f.kind, f.label, f.rot)}</g>`;
        })
        .join("");
      return `<g data-member="${escapeXml(name)}">${rooms}${furn}${pins}</g>`;
    })
    .join("\n  ");

  const legendTop = HEADER_H + Math.ceil(planH) + 32;
  const colW = (width - PAD_X * 2) / legendCols;
  const legendItems = house.versions
    .map((version, idx) => {
      const color = memberColor(house, version.memberId);
      const member = house.members.find((m) => m.id === version.memberId);
      const name = escapeXml(member?.displayName ?? `${idx + 1}`);
      const count = translate(locale, "keep.layeredRoomsCount", { n: version.plan.rooms.length });
      const col = idx % legendCols;
      const row = Math.floor(idx / legendCols);
      const swatchX = rtl ? width - PAD_X - col * colW - 18 : PAD_X + col * colW;
      const textX = rtl ? swatchX - 10 : swatchX + 28;
      const y = legendTop + 36 + row * LEGEND_ROW_H;
      return [
        `<rect x="${swatchX}" y="${y - 10}" width="18" height="18" fill="${color}" fill-opacity="0.25" stroke="${color}" stroke-width="2.5"/>`,
        `<text x="${textX}" y="${y + 3}" fill="${INK}" font-size="15" text-anchor="${anchor}">${name} <tspan fill="${MUTED}" font-size="13">(${escapeXml(count)})</tspan></text>`,
      ].join("");
    })
    .join("\n  ");

  const legendHeading = escapeXml(translate(locale, "keep.layeredLegend"));
  const footerCredit = escapeXml(translate(locale, "keep.madeWith"));
  const footerX = rtl ? PAD_X : width - PAD_X;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"${dir}>`,
    `  <style>text { font-family: ${FONT}; }</style>`,
    `  <rect width="${width}" height="${height}" fill="${BG}"/>`,
    `  <g>${gridLines.join("")}</g>`,
    `  <text x="${titleX}" y="42" fill="${INK}" font-size="28" text-anchor="${anchor}">${escapeXml(house.title)}</text>`,
    `  <text x="${titleX}" y="68" fill="${MUTED}" font-size="14" text-anchor="${anchor}">${escapeXml(versionsLabel)}</text>`,
    `  <line x1="${PAD_X}" y1="80" x2="${width - PAD_X}" y2="80" stroke="rgba(227,226,218,0.16)" stroke-width="1"/>`,
    `  ${layers}`,
    `  <line x1="${PAD_X}" y1="${legendTop}" x2="${width - PAD_X}" y2="${legendTop}" stroke="rgba(227,226,218,0.16)" stroke-width="1"/>`,
    `  <text x="${titleX}" y="${legendTop + 18}" fill="${MUTED}" font-size="12" letter-spacing="0.08em" text-anchor="${anchor}">${legendHeading.toUpperCase()}</text>`,
    `  ${legendItems}`,
    `  <text x="${footerX}" y="${height - 14}" fill="${MUTED}" font-size="11" text-anchor="end">${footerCredit}</text>`,
    `</svg>`,
  ].join("\n");
}
