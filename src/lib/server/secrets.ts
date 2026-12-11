import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Invite tokens and guest secrets: 128 random bits as base64url (22
 * characters). Only their SHA-256 is stored, as 64 hex characters.
 */

const TOKEN_BYTES = 16;
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{22}$/;
const HASH_SHAPE = /^[0-9a-f]{64}$/;

/** A new random token, 128 bits, base64url without padding. */
export function newToken(random: (size: number) => Uint8Array = randomBytes): string {
  return Buffer.from(random(TOKEN_BYTES)).toString("base64url");
}

/** True when `value` looks like a token this module made. */
export function isToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_SHAPE.test(value);
}

/** SHA-256 of the token, as lowercase hex. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Compares two stored hashes in constant time; false for anything that is not a hash. */
export function sameHash(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (!HASH_SHAPE.test(a) || !HASH_SHAPE.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** True when `token` hashes to `storedHash`, compared in constant time. */
export function tokenMatches(token: unknown, storedHash: unknown): boolean {
  if (!isToken(token)) return false;
  return sameHash(hashToken(token), storedHash);
}

/** Name of the per-house guest cookie. */
export function guestCookieName(houseId: string): string {
  return `hwl_g_${houseId}`;
}

/** The guest cookie's value: the member id and the secret, joined by a dot. */
export function guestCookieValue(memberId: string, secret: string): string {
  return `${memberId}.${secret}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Splits a guest cookie into its member id and secret, or null when it is malformed. */
export function parseGuestCookie(value: unknown): { memberId: string; secret: string } | null {
  if (typeof value !== "string") return null;
  const dot = value.indexOf(".");
  if (dot < 0) return null;
  const memberId = value.slice(0, dot).toLowerCase();
  const secret = value.slice(dot + 1);
  if (!UUID.test(memberId) || !isToken(secret)) return null;
  return { memberId, secret };
}
