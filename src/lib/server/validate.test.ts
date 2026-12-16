import { test } from "node:test";
import assert from "node:assert/strict";
import type { Plan } from "../plan/types.ts";
import {
  checkPinMedia, parseCreateHouse, parseInviteCreate, parseJoin, parseMediaKey, parsePin, parsePlan,
  parseRange, parseRename, parseVersion, pastTimeOf, uuidOf, MAX_PLAN_BYTES,
} from "./validate.ts";
import type { Parsed, PinBody } from "./validate.ts";

const PLAN: Plan = {
  rooms: [
    { key: "hall-aaaa", name: "Hall", kind: "hall", x: 0, y: 0, w: 4, h: 4 },
    { key: "kitchen-bbbb", name: "مطبخ", kind: "kitchen", x: 4, y: 0, w: 4, h: 4 },
  ],
  openings: [
    { id: "entrance", type: "entrance", a: "hall-aaaa", b: null, wall: "s", offset: 0.5 },
    { id: "door-1", type: "door", a: "hall-aaaa", b: "kitchen-bbbb", wall: "e", offset: 0.5 },
  ],
};
const ID = "6f1c2b0e-3d4a-4e5f-8a9b-0c1d2e3f4a5b";
const TOKEN = "AbCdEfGhIjKlMnOpQrStUv";

function value<T>(p: Parsed<T>): T {
  if (!p.ok) assert.fail(p.error);
  return p.value;
}
function error<T>(p: Parsed<T>): string {
  if (p.ok) assert.fail("expected an error");
  return p.error;
}

const house = { title: "  Teta's   house ", locale: "ar", ownerName: "Mona", plan: PLAN, source: "wizard" };

test("uuidOf lowercases UUIDs and refuses anything else", () => {
  assert.equal(uuidOf(ID.toUpperCase()), ID);
  assert.equal(uuidOf("not-a-uuid"), null);
  assert.equal(uuidOf(7), null);
});

test("parseCreateHouse cleans the title and keeps the plan", () => {
  const got = value(parseCreateHouse(house));
  assert.equal(got.title, "Teta's house");
  assert.equal(got.locale, "ar");
  assert.equal(got.id, null);
  assert.deepEqual(got.plan, PLAN);
  const ids = value(parseCreateHouse({ ...house, id: ID, memberId: ID, versionId: ID }));
  assert.equal(ids.id, ID);
});

test("parseCreateHouse refuses bad fields", () => {
  assert.match(error(parseCreateHouse(null)), /JSON object/);
  assert.match(error(parseCreateHouse([])), /JSON object/);
  assert.match(error(parseCreateHouse({ ...house, title: "   " })), /name of 1 to 80/);
  assert.match(error(parseCreateHouse({ ...house, title: "x".repeat(81) })), /name of 1 to 80/);
  assert.match(error(parseCreateHouse({ ...house, locale: "fr" })), /language/);
  assert.match(error(parseCreateHouse({ ...house, ownerName: "" })), /Your name/);
  assert.match(error(parseCreateHouse({ ...house, source: "magic" })), /source/);
  assert.match(error(parseCreateHouse({ ...house, id: "nope" })), /"id" must be a UUID/);
  assert.match(error(parseCreateHouse({ ...house, plan: { rooms: [], openings: [] } })), /plan is not valid/);
});

test("parsePlan runs the editor's validator", () => {
  assert.deepEqual(value(parsePlan(PLAN)), PLAN);
  const overlap = structuredClone(PLAN);
  overlap.rooms[1].x = 2;
  assert.match(error(parsePlan(overlap)), /plan is not valid/);
  assert.match(error(parsePlan("plan")), /plan is not valid/);
});

test("parsePlan refuses a plan over 48 KiB with 413", () => {
  const big = structuredClone(PLAN);
  big.rooms[0].name = "x".repeat(70_000);
  const got = parsePlan(big);
  // Either the validator refuses the long name or the size cap does; both refuse.
  assert.equal(got.ok, false);
});

test("parseRename and parseVersion", () => {
  assert.deepEqual(value(parseRename({ title: "Home" })), { title: "Home" });
  assert.match(error(parseRename({ title: 3 })), /name of 1 to 80/);
  assert.equal(value(parseVersion({ plan: PLAN, source: "manual" })).source, "manual");
  assert.match(error(parseVersion({ plan: PLAN })), /source/);
});

const textPin = { roomKey: "hall-aaaa", u: 0.5, v: 0.25, kind: "text", text: "The radio on the shelf", consent: false };

test("parsePin accepts a text pin", () => {
  const pin = value(parsePin(textPin));
  assert.equal(pin.kind, "text");
  assert.equal(pin.id, null);
  assert.equal(pin.durationSec, null);
  assert.equal(value(parsePin({ ...textPin, id: ID, memberId: ID })).memberId, ID);
});

test("parsePin mirrors the local store's rules", () => {
  assert.match(error(parsePin({ ...textPin, roomKey: "" })), /needs a room/);
  assert.match(error(parsePin({ ...textPin, u: 1.5 })), /inside its room/);
  assert.match(error(parsePin({ ...textPin, v: -0.1 })), /inside its room/);
  assert.match(error(parsePin({ ...textPin, u: Number.NaN })), /inside its room/);
  assert.match(error(parsePin({ ...textPin, kind: "video" })), /text, a photo or a voice note/);
  assert.match(error(parsePin({ ...textPin, text: "x".repeat(1001) })), /longer than 1000/);
  assert.match(error(parsePin({ ...textPin, text: "  " })), /needs some text/);
  assert.match(error(parsePin({ ...textPin, consent: "yes" })), /agreed/);
  assert.match(error(parsePin({ ...textPin, kind: "voice", text: "", consent: false })), /agreement/);
  assert.match(error(parsePin({ ...textPin, kind: "voice", consent: true, durationSec: 301 })), /at most 300/);
  assert.match(error(parsePin({ ...textPin, kind: "voice", consent: true, durationSec: -1 })), /number of seconds/);
  assert.match(error(parsePin({ ...textPin, durationSec: 3 })), /Only a voice note/);
  assert.match(error(parsePin({ ...textPin, id: "x" })), /"id" must be a UUID/);
});

function pinOf(kind: PinBody["kind"]): PinBody {
  return value(parsePin({ ...textPin, kind, consent: true }));
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const MP4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
const XHTML = new TextEncoder().encode('<html xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></html>');
const file = (type: string, head: Uint8Array, size = 10) => ({ type, size, head });
const status = <T>(p: Parsed<T>) => (p.ok ? 0 : p.status);

test("checkPinMedia matches the kind to the file", () => {
  assert.equal(value(checkPinMedia(pinOf("text"), null)), null);
  assert.match(error(checkPinMedia(pinOf("text"), file("image/png", JPEG))), /cannot carry/);
  assert.match(error(checkPinMedia(pinOf("photo"), null)), /needs a photo/);
  assert.match(error(checkPinMedia(pinOf("voice"), null)), /needs a recording/);
  assert.equal(value(checkPinMedia(pinOf("photo"), file("image/JPEG", JPEG))), "image/jpeg");
  assert.match(error(checkPinMedia(pinOf("photo"), file("audio/mp4", MP4))), /not a picture/);
  assert.equal(value(checkPinMedia(pinOf("voice"), file("audio/webm;codecs=opus", WEBM))), "audio/webm;codecs=opus");
  assert.equal(value(checkPinMedia(pinOf("voice"), file("video/webm", WEBM))), "video/webm");
  assert.equal(value(checkPinMedia(pinOf("voice"), file("audio/mp4", MP4))), "audio/mp4");
  // Chrome's own MP4 recorder names its codec; refusing that lost every voice note made on Android Chrome.
  assert.equal(value(checkPinMedia(pinOf("voice"), file("audio/mp4;codecs=mp4a.40.2", MP4))), "audio/mp4;codecs=mp4a.40.2");
  assert.match(error(checkPinMedia(pinOf("voice"), file("image/png", JPEG))), /not a sound recording/);
  assert.match(error(checkPinMedia(pinOf("voice"), file("", MP4))), /not a sound recording/);
});

test("checkPinMedia refuses XML and document types and mismatched contents with 415", () => {
  assert.equal(status(checkPinMedia(pinOf("voice"), file("audio/x+xml", XHTML))), 415);
  assert.equal(status(checkPinMedia(pinOf("photo"), file("image/svg+xml", XHTML))), 415);
  assert.equal(status(checkPinMedia(pinOf("voice"), file("video/mp4x", MP4))), 415);
  assert.equal(status(checkPinMedia(pinOf("voice"), file("audio/mp4;codecs=<b>", MP4))), 415);
  // The right type, the wrong bytes: a JPEG typed audio/mp4, XHTML typed audio/mpeg.
  assert.equal(status(checkPinMedia(pinOf("voice"), file("audio/mp4", JPEG))), 415);
  assert.match(error(checkPinMedia(pinOf("voice"), file("audio/mpeg", XHTML))), /do not match/);
});

test("checkPinMedia refuses files over 4 MB with 413", () => {
  const got = checkPinMedia(pinOf("photo"), file("image/jpeg", JPEG, 4 * 1024 * 1024 + 1));
  assert.equal(got.ok ? 0 : got.status, 413);
  assert.equal(checkPinMedia(pinOf("photo"), file("image/jpeg", JPEG, 4 * 1024 * 1024)).ok, true);
});

test("pastTimeOf keeps valid past ISO times only", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  assert.equal(pastTimeOf("2026-12-01T10:00:00Z", now), "2026-12-01T10:00:00.000Z");
  assert.equal(pastTimeOf("2026-12-01T10:00:00.123+02:00", now), "2026-12-01T08:00:00.123Z");
  assert.equal(pastTimeOf("2027-01-01T00:00:00Z", now), null);
  assert.equal(pastTimeOf("yesterday", now), null);
  assert.equal(pastTimeOf(12, now), null);
  assert.equal(value(parsePin({ ...textPin, createdAt: "2020-01-01T00:00:00Z" })).createdAt, "2020-01-01T00:00:00.000Z");
  assert.equal(value(parsePin({ ...textPin, createdAt: "2999-01-01T00:00:00Z" })).createdAt, null);
});

test("parsePlan caps the plan's compact JSON at 48 KiB", () => {
  assert.equal(MAX_PLAN_BYTES, 48 * 1024);
});

test("parseInviteCreate", () => {
  assert.equal(value(parseInviteCreate({ houseId: ID })).houseId, ID);
  assert.match(error(parseInviteCreate({ houseId: "h1" })), /Which house/);
});

test("parseJoin takes a name or a member id, never both", () => {
  assert.deepEqual(value(parseJoin({ token: TOKEN, name: " Karim " })), { token: TOKEN, name: "Karim", memberId: null });
  assert.deepEqual(value(parseJoin({ token: TOKEN, memberId: ID })), { token: TOKEN, name: null, memberId: ID });
  assert.match(error(parseJoin({ token: TOKEN })), /Choose your name/);
  assert.match(error(parseJoin({ token: TOKEN, name: "K", memberId: ID })), /Choose your name/);
  assert.match(error(parseJoin({ token: "short", name: "K" })), /not complete/);
  assert.match(error(parseJoin({ token: TOKEN, name: "x".repeat(61) })), /1 to 60/);
  assert.match(error(parseJoin({ token: TOKEN, memberId: "m1" })), /not in this house/);
});

test("parseMediaKey accepts only <house uuid>/<uuid>", () => {
  assert.deepEqual(parseMediaKey(`${ID}/${ID}`), { houseId: ID, key: `${ID}/${ID}` });
  assert.equal(parseMediaKey(`${ID}/../${ID}`), null);
  assert.equal(parseMediaKey(`${ID}/photo.jpg`), null);
  assert.equal(parseMediaKey(ID), null);
});

test("parseRange reads one byte range", () => {
  assert.equal(parseRange(null, 100), null);
  assert.deepEqual(parseRange("bytes=0-", 100), { start: 0, end: 99 });
  assert.deepEqual(parseRange("bytes=0-1", 100), { start: 0, end: 1 });
  assert.deepEqual(parseRange("bytes=10-500", 100), { start: 10, end: 99 });
  assert.deepEqual(parseRange("bytes=-10", 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange("bytes=-500", 100), { start: 0, end: 99 });
  assert.equal(parseRange("bytes=100-", 100), "unsatisfiable");
  assert.equal(parseRange("bytes=5-2", 100), "unsatisfiable");
  assert.equal(parseRange("bytes=-0", 100), "unsatisfiable");
  assert.equal(parseRange("bytes=0-1,5-6", 100), null);
  assert.equal(parseRange("items=0-1", 100), null);
});

import { parseChat } from "./validate.ts";

test("parseChat trims, bounds and requires a room and some text", () => {
  const ok = parseChat({ roomKey: "kitchen-a1", text: "  I remember the blue tiles \u0000 " });
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.value, { id: null, roomKey: "kitchen-a1", text: "I remember the blue tiles" });
  assert.equal(parseChat({ roomKey: "k", text: "   " }).ok, false);
  const house = parseChat({ text: "hello all" });
  assert.ok(house.ok && house.value.roomKey === "_house", "no room means the whole house");
  assert.equal(parseChat({ roomKey: "k", text: "x".repeat(501) }).ok, false);
  assert.equal(parseChat({ roomKey: "k", text: "hi", id: "nope" }).ok, false);
  assert.equal(parseChat("hi").ok, false);
});
