import { test } from "node:test";
import assert from "node:assert/strict";
import type { Member, PlanVersion } from "../plan/types.ts";
import { orderVersions } from "./versionOrder.ts";

const members: Member[] = [
  { id: "m-early", displayName: "Early", role: "contributor" },
  { id: "m-owner", displayName: "Owner", role: "owner" },
  { id: "m-late", displayName: "Late", role: "contributor" },
];
const v = (id: string, memberId: string): PlanVersion => ({
  id, memberId, source: "manual", plan: { rooms: [], openings: [] }, updatedAt: "2026-12-11T00:00:00Z",
});

test("orderVersions: owner first, then by when the member joined, the same on every read", () => {
  const versions = [v("v3", "m-late"), v("v1", "m-early"), v("v2", "m-owner")];
  const ids = (list: PlanVersion[]) => list.map((x) => x.id);
  assert.deepEqual(ids(orderVersions(versions, members)), ["v2", "v1", "v3"]);
  assert.deepEqual(ids(orderVersions([...versions].reverse(), members)), ["v2", "v1", "v3"]);
  // A version of an unknown member goes last, by id.
  assert.deepEqual(ids(orderVersions([v("vb", "x"), v("va", "y"), v("v2", "m-owner")], members)), ["v2", "va", "vb"]);
});
