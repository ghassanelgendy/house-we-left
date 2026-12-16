/**
 * Architectural top-down blueprint SVG paths for furniture and keepsakes.
 * Centered at (0, 0) in a roughly 28x28 drawing-pixel box, using `currentColor`
 * so the same symbols work on moss-black PlanView, white print SVG, and layered PNG.
 */
import type { FurnitureKind } from "./types.ts";

function escapeText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** A custom item: a box with its name inside, kept upright whatever the piece's turn. */
function customPaths(label: string | undefined, rot: number): string {
  const chars = [...(label ?? "")];
  const shown = chars.length > 12 ? `${chars.slice(0, 11).join("")}…` : chars.join("");
  return [
    `<rect x="-17" y="-10" width="34" height="20" rx="3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="5 2"/>`,
    `<g transform="rotate(${-rot})"><text x="0" y="2.6" text-anchor="middle" font-size="7.5" fill="currentColor" stroke="none">${escapeText(shown || "?")}</text></g>`,
  ].join("");
}

/** The drawing of one piece; `label` and `rot` matter only for a custom item. */
export function furniturePaths(kind: FurnitureKind, label?: string, rot: number = 0): string {
  switch (kind) {
    case "custom":
      return customPaths(label, rot);
    case "sofa":
      return [
        `<rect x="-15" y="-8" width="30" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
        `<path d="M-15,-2 L-11,-2 L-11,8 M15,-2 L11,-2 L11,8 M-11,-3 L11,-3" fill="none" stroke="currentColor" stroke-width="1.2"/>`,
      ].join("");
    case "table":
      return [
        `<rect x="-12" y="-8" width="24" height="16" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
        `<circle cx="-6" cy="-12" r="2.2" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
        `<circle cx="6" cy="-12" r="2.2" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
        `<circle cx="-6" cy="12" r="2.2" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
        `<circle cx="6" cy="12" r="2.2" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
      ].join("");
    case "bed":
      return [
        `<rect x="-12" y="-15" width="24" height="30" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
        `<rect x="-9" y="-12" width="7" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
        `<rect x="2" y="-12" width="7" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
        `<line x1="-12" y1="-4" x2="12" y2="-4" stroke="currentColor" stroke-width="1.1"/>`,
      ].join("");
    case "rug":
      return [
        `<rect x="-16" y="-11" width="32" height="22" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="3 2"/>`,
        `<rect x="-11" y="-6" width="22" height="12" fill="none" stroke="currentColor" stroke-width="1"/>`,
        `<path d="M-19,-9 L-16,-9 M-19,-3 L-16,-3 M-19,3 L-16,3 M-19,9 L-16,9 M16,-9 L19,-9 M16,-3 L19,-3 M16,3 L19,3 M16,9 L19,9" stroke="currentColor" stroke-width="1"/>`,
      ].join("");
    case "stove":
      return [
        `<rect x="-11" y="-11" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
        `<circle cx="-5" cy="-5" r="3" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
        `<circle cx="5" cy="-5" r="3" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
        `<circle cx="-5" cy="5" r="3" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
        `<circle cx="5" cy="5" r="3" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
      ].join("");
    case "tree":
      return [
        `<circle cx="0" cy="0" r="12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="4 2"/>`,
        `<circle cx="-4" cy="-3" r="5" fill="none" stroke="currentColor" stroke-width="1"/>`,
        `<circle cx="4" cy="2" r="5" fill="none" stroke="currentColor" stroke-width="1"/>`,
        `<circle cx="0" cy="0" r="2" fill="currentColor"/>`,
      ].join("");
    case "bookshelf":
      return [
        `<rect x="-14" y="-5" width="28" height="10" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
        `<line x1="-6" y1="-5" x2="-6" y2="5" stroke="currentColor" stroke-width="1.1"/>`,
        `<line x1="2" y1="-5" x2="2" y2="5" stroke="currentColor" stroke-width="1.1"/>`,
        `<line x1="8" y1="-5" x2="8" y2="5" stroke="currentColor" stroke-width="1.1"/>`,
      ].join("");
    case "armchair":
      return [
        `<rect x="-9" y="-9" width="18" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
        `<path d="M-9,-2 L-5,-2 L-5,9 M9,-2 L5,-2 L5,9 M-5,-3 L5,-3" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
      ].join("");
  }
}
