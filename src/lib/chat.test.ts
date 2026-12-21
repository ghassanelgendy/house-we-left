import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeLines, newestFromOthers, seenBy, titleWithUnread, unreadCount } from "./chat.ts";
import type { ChatLine } from "./chat.ts";

const line = (id: string, memberId: string, createdAt: string, state?: ChatLine["state"]): ChatLine => ({
  id, memberId, roomKey: "_house", text: id, createdAt, ...(state ? { state } : {}),
});

test("a line the server sends twice is listed once", () => {
  const a = line("a", "x", "2026-12-21T10:00:00.123456+00:00");
  const once = mergeLines([], [a]);
  assert.deepEqual(mergeLines(once, [a]).map((l) => l.id), ["a"]);
});

test("a line on its way becomes the sent line in place, without its state", () => {
  const pending = line("p", "me", "2026-12-21T10:00:05.000Z", "sending");
  const sent = line("p", "me", "2026-12-21T10:00:05.500000+00:00");
  const out = mergeLines([pending], [sent]);
  assert.equal(out.length, 1);
  assert.equal(out[0]?.state, undefined);
  assert.equal(out[0]?.createdAt, sent.createdAt);
});

test("lines on their way stay after what arrived meanwhile", () => {
  const pending = line("p", "me", "2026-12-21T10:00:05.000Z", "sending");
  const theirs = line("t", "you", "2026-12-21T10:00:06.000Z");
  assert.deepEqual(mergeLines([pending], [theirs]).map((l) => l.id), ["t", "p"]);
});

test("unread counts only other people's newer lines", () => {
  const lines = [
    line("a", "you", "2026-12-21T10:00:00Z"),
    line("b", "me", "2026-12-21T10:00:10Z"),
    line("c", "you", "2026-12-21T10:00:20Z"),
  ];
  assert.equal(unreadCount(lines, "me", null), 2);
  assert.equal(unreadCount(lines, "me", "2026-12-21T10:00:05Z"), 1);
  assert.equal(unreadCount(lines, "me", "2026-12-21T10:00:20Z"), 0);
});

test("seen by: those who looked after my newest line, never me", () => {
  const lines = [line("a", "me", "2026-12-21T10:00:00Z"), line("b", "me", "2026-12-21T10:00:10Z")];
  const reads = [
    { memberId: "sara", readAt: "2026-12-21T10:00:11Z" },
    { memberId: "omar", readAt: "2026-12-21T10:00:09Z" },
    { memberId: "me", readAt: "2026-12-21T10:00:30Z" },
  ];
  assert.deepEqual(seenBy(lines, reads, "me"), { lineId: "b", memberIds: ["sara"] });
  assert.equal(seenBy([line("a", "you", "2026-12-21T10:00:00Z")], reads, "me"), null);
});

test("a line that failed to send is not 'seen' and not 'unread'", () => {
  const failed = line("f", "me", "2026-12-21T10:00:00Z", "failed");
  assert.equal(seenBy([failed], [{ memberId: "sara", readAt: "2026-12-21T11:00:00Z" }], "me"), null);
  assert.equal(unreadCount([line("g", "you", "2026-12-21T10:00:00Z", "sending")], "me", null), 0);
});

test("newest from others", () => {
  const lines = [line("a", "you", "2026-12-21T10:00:00Z"), line("b", "me", "2026-12-21T10:00:10Z"), line("c", "sara", "2026-12-21T10:00:05Z")];
  assert.equal(newestFromOthers(lines, "me"), "2026-12-21T10:00:05Z");
  assert.equal(newestFromOthers([], "me"), null);
});

test("the tab title shows the unread count, capped, and is untouched at zero", () => {
  assert.equal(titleWithUnread("The House We Left", 0), "The House We Left");
  assert.equal(titleWithUnread("The House We Left", 3), "(3) The House We Left");
  assert.equal(titleWithUnread("The House We Left", 9), "(9) The House We Left");
  assert.equal(titleWithUnread("The House We Left", 10), "(9+) The House We Left");
  assert.equal(titleWithUnread("x", -2), "x");
});
