import { test } from "node:test";
import assert from "node:assert/strict";
import {
  guestCookieName, guestCookieValue, hashToken, isToken, newToken, parseGuestCookie, sameHash, tokenMatches,
} from "./secrets.ts";

test("newToken makes 128 bits as 22 base64url characters", () => {
  const token = newToken();
  assert.equal(token.length, 22);
  assert.ok(isToken(token));
  assert.equal(Buffer.from(token, "base64url").length, 16);
});

test("newToken uses the random source it is given", () => {
  const zeros = newToken(() => new Uint8Array(16));
  assert.equal(zeros, "AAAAAAAAAAAAAAAAAAAAAA");
  assert.notEqual(newToken(), newToken());
});

test("hashToken is SHA-256 hex", () => {
  // Known vector: sha256("abc").
  assert.equal(hashToken("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.match(hashToken(newToken()), /^[0-9a-f]{64}$/);
});

test("sameHash compares hashes and refuses anything else", () => {
  const h = hashToken("x");
  assert.equal(sameHash(h, h), true);
  assert.equal(sameHash(h, hashToken("y")), false);
  assert.equal(sameHash(h, h.toUpperCase()), false);
  assert.equal(sameHash(h, h.slice(1)), false);
  assert.equal(sameHash(h, null), false);
  assert.equal(sameHash(undefined, h), false);
});

test("tokenMatches checks a token against its stored hash", () => {
  const token = newToken();
  const stored = hashToken(token);
  assert.equal(tokenMatches(token, stored), true);
  assert.equal(tokenMatches(newToken(), stored), false);
  assert.equal(tokenMatches("short", stored), false);
  assert.equal(tokenMatches(token, null), false);
});

test("isToken accepts only the token shape", () => {
  assert.equal(isToken("a".repeat(22)), true);
  assert.equal(isToken("a".repeat(21)), false);
  assert.equal(isToken("a".repeat(21) + "="), false);
  assert.equal(isToken("a".repeat(21) + "/"), false);
  assert.equal(isToken(42), false);
});

test("guest cookie round trip", () => {
  const id = "0b7e2a8e-1c7b-4b3c-9c11-2f0f3c1d2e4a";
  const secret = newToken();
  assert.equal(guestCookieName(id), `hwl_g_${id}`);
  assert.deepEqual(parseGuestCookie(guestCookieValue(id, secret)), { memberId: id, secret });
  assert.equal(parseGuestCookie(`${id}${secret}`), null);
  assert.equal(parseGuestCookie(`not-a-uuid.${secret}`), null);
  assert.equal(parseGuestCookie(`${id}.short`), null);
  assert.equal(parseGuestCookie(undefined), null);
});
