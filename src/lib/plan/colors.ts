import type { House } from "./types.ts";

/**
 * Flat tints for relatives' layers and pin authors. Each one reads on the
 * stage (#161c1a) at 3:1 or better and is distinct from the jade accent,
 * which is kept for the visitor's marker and the one action.
 */
export const MEMBER_COLORS: readonly string[] = [
  "#e6c05a", // straw
  "#7fa8ea", // washed blue
  "#e58a8a", // rose
  "#c4a5e2", // lilac
  "#a9cf6e", // leaf
];

/** Stable by the member's position in `house.members`; unknown members get the first tint. */
export function memberColor(house: House, memberId: string): string {
  const index = house.members.findIndex((m) => m.id === memberId);
  return MEMBER_COLORS[(index < 0 ? 0 : index) % MEMBER_COLORS.length] as string;
}
