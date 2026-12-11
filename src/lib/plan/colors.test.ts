import assert from "node:assert/strict";
import { test } from "node:test";
import { MEMBER_COLORS, memberColor } from "./colors.ts";
import type { House } from "./types.ts";

const STAGE = "#161c1a";
const ACCENT = "#9fc7b8";

function channels(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function distance(a: string, b: string): number {
  const [p, q] = [channels(a), channels(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

function house(memberIds: string[]): House {
  return {
    id: "h", title: "Test", locale: "en",
    members: memberIds.map((id, i) => ({ id, displayName: id, role: i === 0 ? "owner" : "contributor" })),
    versions: [], pins: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
  };
}

test("five well-formed tints", () => {
  assert.equal(MEMBER_COLORS.length, 5);
  for (const c of MEMBER_COLORS) assert.match(c, /^#[0-9a-f]{6}$/);
});

test("every tint passes 3:1 on the stage", () => {
  for (const c of MEMBER_COLORS) assert.ok(contrast(c, STAGE) >= 3, `${c} is ${contrast(c, STAGE)}`);
});

test("tints are apart from each other and from the accent", () => {
  const all = [...MEMBER_COLORS, ACCENT];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const [a, b] = [all[i] as string, all[j] as string];
      assert.ok(distance(a, b) >= 60, `${a} and ${b} are too close`);
    }
  }
});

test("colour follows member order and is stable", () => {
  const h = house(["a", "b", "c", "d", "e"]);
  const got = h.members.map((m) => memberColor(h, m.id));
  assert.deepEqual(got, [...MEMBER_COLORS]);
  assert.equal(memberColor(h, "c"), memberColor(h, "c"));
});

test("a sixth member wraps round; an unknown member still gets a tint", () => {
  const h = house(["a", "b", "c", "d", "e", "f"]);
  assert.equal(memberColor(h, "f"), MEMBER_COLORS[0]);
  assert.ok(MEMBER_COLORS.includes(memberColor(h, "nobody")));
});
