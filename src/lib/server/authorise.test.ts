import { test } from "node:test";
import assert from "node:assert/strict";
import { authorise } from "./authorise.ts";
import type { Action, Caller, HouseFacts, Target } from "./authorise.ts";

const NOW = new Date("2026-12-11T12:00:00Z");
const OWNER_USER = "user-owner";
const OTHER_USER = "user-other";

const house: HouseFacts = {
  id: "h1",
  ownerId: OWNER_USER,
  members: [
    { id: "m-owner", role: "owner", userId: OWNER_USER, inviteId: null },
    { id: "m-guest", role: "contributor", userId: null, inviteId: "i-live" },
    { id: "m-revoked", role: "contributor", userId: null, inviteId: "i-revoked" },
    { id: "m-expired", role: "contributor", userId: null, inviteId: "i-expired" },
    { id: "m-orphan", role: "contributor", userId: null, inviteId: null },
  ],
  invites: [
    { id: "i-live", revokedAt: null, expiresAt: "2027-01-10T00:00:00Z" },
    { id: "i-revoked", revokedAt: "2026-12-10T00:00:00Z", expiresAt: "2027-01-10T00:00:00Z" },
    { id: "i-expired", revokedAt: null, expiresAt: "2026-12-01T00:00:00Z" },
  ],
};

const owner: Caller = { userId: OWNER_USER, guest: null };
const stranger: Caller = { userId: OTHER_USER, guest: null };
const anonymous: Caller = { userId: null, guest: null };
const guest = (memberId: string, houseId = "h1"): Caller => ({ userId: null, guest: { houseId, memberId } });

const onHouse: Target = { kind: "house", house };
const version = (memberId: string): Target => ({ kind: "version", house, memberId });
const pin = (authorId: string): Target => ({ kind: "pin", house, authorId });

function ok(caller: Caller, action: Action, target: Target): boolean {
  return authorise(caller, action, target, NOW).ok;
}

test("creating and listing houses needs a signed-in user", () => {
  assert.equal(ok(owner, "house.create", { kind: "none" }), true);
  assert.equal(ok(owner, "house.list", { kind: "none" }), true);
  const refused = authorise(anonymous, "house.create", { kind: "none" }, NOW);
  assert.deepEqual(refused.ok ? null : refused.status, 401);
  assert.equal(ok(guest("m-guest"), "house.list", { kind: "none" }), false);
});

test("members read the house; strangers and anonymous callers do not", () => {
  assert.equal(ok(owner, "house.read", onHouse), true);
  assert.equal(ok(guest("m-guest"), "house.read", onHouse), true);
  assert.equal(ok(guest("m-guest"), "media.read", onHouse), true);
  const s = authorise(stranger, "house.read", onHouse, NOW);
  assert.equal(s.ok ? 0 : s.status, 403);
  const a = authorise(anonymous, "house.read", onHouse, NOW);
  assert.equal(a.ok ? 0 : a.status, 401);
});

test("only the owner changes the house, invites and members", () => {
  const ownerOnly: Action[] = [
    "house.rename", "house.delete", "invite.create", "invite.list", "invite.revoke", "member.manage",
  ];
  for (const action of ownerOnly) {
    assert.equal(ok(owner, action, onHouse), true, action);
    assert.equal(ok(guest("m-guest"), action, onHouse), false, action);
    assert.equal(ok(stranger, action, onHouse), false, action);
  }
});

test("an owner member whose user is not the house's owner_id is not the owner", () => {
  const odd: HouseFacts = { ...house, ownerId: "someone-else" };
  assert.equal(ok(owner, "house.rename", { kind: "house", house: odd }), false);
});

test("a member writes only their own version", () => {
  assert.equal(ok(owner, "version.save", version("m-owner")), true);
  assert.equal(ok(guest("m-guest"), "version.save", version("m-guest")), true);
  assert.equal(ok(guest("m-guest"), "version.save", version("m-owner")), false);
  assert.equal(ok(owner, "version.save", version("m-guest")), false);
  assert.equal(ok(stranger, "version.save", version("m-owner")), false);
});

test("a member adds pins only as themselves", () => {
  assert.equal(ok(guest("m-guest"), "pin.add", pin("m-guest")), true);
  assert.equal(ok(guest("m-guest"), "pin.add", pin("m-owner")), false);
  assert.equal(ok(stranger, "pin.add", pin("m-owner")), false);
});

test("a member deletes their own pins; the owner deletes any pin", () => {
  assert.equal(ok(guest("m-guest"), "pin.delete", pin("m-guest")), true);
  assert.equal(ok(guest("m-guest"), "pin.delete", pin("m-owner")), false);
  assert.equal(ok(owner, "pin.delete", pin("m-guest")), true);
  assert.equal(ok(owner, "pin.delete", pin("m-owner")), true);
});

test("guests of a revoked, expired or missing invite are refused", () => {
  for (const id of ["m-revoked", "m-expired", "m-orphan"]) {
    const d = authorise(guest(id), "house.read", onHouse, NOW);
    assert.equal(d.ok, false, id);
    assert.equal(d.ok ? 0 : d.status, 403, id);
    assert.equal(ok(guest(id), "pin.add", pin(id)), false, id);
  }
  const revoked = authorise(guest("m-revoked"), "house.read", onHouse, NOW);
  assert.match(revoked.ok ? "" : revoked.error, /switched off/);
  const expired = authorise(guest("m-expired"), "house.read", onHouse, NOW);
  assert.match(expired.ok ? "" : expired.error, /expired/);
});

test("a guest cookie for another house gives nothing here", () => {
  assert.equal(ok(guest("m-guest", "h2"), "house.read", onHouse), false);
});

test("a guest cookie cannot claim the owner's member row", () => {
  assert.equal(ok(guest("m-owner"), "house.read", onHouse), false);
  assert.equal(ok(guest("m-owner"), "house.rename", onHouse), false);
});

test("a signed-in stranger holding a live guest cookie acts as that guest", () => {
  const both: Caller = { userId: OTHER_USER, guest: { houseId: "h1", memberId: "m-guest" } };
  const d = authorise(both, "pin.add", pin("m-guest"), NOW);
  assert.equal(d.ok, true);
  assert.equal(d.ok ? d.member?.id : null, "m-guest");
  assert.equal(ok(both, "house.rename", onHouse), false);
});

test("the decision names the member the caller acts as", () => {
  const d = authorise(owner, "house.read", onHouse, NOW);
  assert.equal(d.ok ? d.member?.id : null, "m-owner");
});

test("refusals carry a stable code", () => {
  const code = (caller: Caller, action: Action, target: Target) => {
    const d = authorise(caller, action, target, NOW);
    return d.ok ? null : d.code;
  };
  assert.equal(code(anonymous, "house.read", onHouse), "signed_out");
  assert.equal(code(stranger, "house.read", onHouse), "forbidden");
  assert.equal(code(guest("m-revoked"), "house.read", onHouse), "link_revoked");
  assert.equal(code(guest("m-expired"), "house.read", onHouse), "link_expired");
  assert.equal(code(guest("m-guest"), "house.rename", onHouse), "forbidden");
});

test("a guest the owner removed is told so (403), not asked to sign in", () => {
  const removed: Caller = { userId: null, guest: null, removedGuest: true };
  const d = authorise(removed, "house.read", onHouse, NOW);
  assert.equal(d.ok ? 0 : d.status, 403);
  assert.equal(d.ok ? null : d.code, "removed");
});
