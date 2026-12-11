/** Across the lower part of a room, away from its name in the middle: left, right, centre, then in between. */
const ACROSS = [0.22, 0.78, 0.5, 0.36, 0.64, 0.12, 0.88] as const;
const DOWN = [0.8, 0.8, 0.86, 0.74, 0.74, 0.86, 0.86] as const;

/**
 * Where a new pin sits inside its room, from how many pins the room already
 * has. Deterministic, so the same room fills up the same way every time.
 */
export function pinSpot(existing: number): { u: number; v: number } {
  const n = Math.max(0, Math.floor(existing));
  const i = n % ACROSS.length;
  // Each further round is nudged a little, so pins never sit exactly on top of each other.
  const round = Math.floor(n / ACROSS.length);
  const nudge = round === 0 ? 0 : (round % 2 === 1 ? 1 : -1) * 0.04 * Math.min(Math.ceil(round / 2), 2);
  const clamp = (x: number) => Math.min(0.95, Math.max(0.05, x));
  return { u: clamp((ACROSS[i] as number) + nudge), v: clamp((DOWN[i] as number) - Math.abs(nudge)) };
}
