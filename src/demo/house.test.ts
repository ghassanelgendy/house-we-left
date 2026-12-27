import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { centre, rectsOverlap, sharedWall, wallPoint } from "../lib/geometry/rect.ts";
import { validatePlan, validateRoomGraph } from "../lib/plan/graph.ts";
import { placeRooms } from "../lib/plan/place.ts";
import { reachableKeys } from "../lib/plan/walk.ts";
import type { Plan, Rect, Room } from "../lib/plan/types.ts";
import { demoDescription, demoModelOutput } from "./description.ts";
import {
  DEMO_HOUSE_ID, demoArabicNames, demoHouse, demoMedia, demoPinTextAr,
} from "./house.ts";

const PUBLIC_DEMO = fileURLToPath(new URL("../../public/demo/", import.meta.url));
const ARABIC = /[\u0600-\u06FF]/;

function planOf(memberId: string): Plan {
  const version = demoHouse.versions.find((v) => v.memberId === memberId);
  assert.ok(version, `no version for ${memberId}`);
  return version.plan;
}

function roomOf(plan: Plan, key: string): Room | undefined {
  return plan.rooms.find((r) => r.key === key);
}

const allKeys = new Set(demoHouse.versions.flatMap((v) => v.plan.rooms.map((r) => r.key)));

/** The room's rectangle with the midpoint of the entrance moved to the origin. */
function alignedRect(plan: Plan, key: string): Rect | null {
  const entrance = plan.openings.find((o) => o.type === "entrance")!;
  const origin = wallPoint(roomOf(plan, entrance.a)!, entrance.wall, entrance.offset);
  const r = roomOf(plan, key);
  return r ? { x: r.x - origin.x, y: r.y - origin.y, w: r.w, h: r.h } : null;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Members whose version agrees with the median rectangle, as the design defines it. */
function agreeing(key: string): string[] {
  const rects = demoHouse.versions.flatMap((v) => {
    const rect = alignedRect(v.plan, key);
    return rect ? [{ memberId: v.memberId, rect }] : [];
  });
  const reference: Rect = {
    x: median(rects.map((r) => r.rect.x)), y: median(rects.map((r) => r.rect.y)),
    w: median(rects.map((r) => r.rect.w)), h: median(rects.map((r) => r.rect.h)),
  };
  return rects
    .filter((r) => overlapArea(r.rect, reference) >= (reference.w * reference.h) / 2)
    .map((r) => r.memberId);
}

test("the house has five invented members, one version each", () => {
  assert.equal(demoHouse.id, DEMO_HOUSE_ID);
  assert.equal(DEMO_HOUSE_ID, "demo");
  assert.equal(demoHouse.title, "Teta Aida's house");
  assert.equal(demoHouse.locale, "en");
  assert.deepEqual(
    demoHouse.members.map((m) => [m.id, m.displayName, m.role]),
    [
      ["mona", "Mona", "owner"], ["karim", "Karim", "contributor"],
      ["aida", "Teta Aida", "contributor"], ["hany", "Uncle Hany", "contributor"],
      ["laila", "Laila", "contributor"],
    ],
  );
  assert.deepEqual(
    demoHouse.versions.map((v) => v.memberId).sort(),
    demoHouse.members.map((m) => m.id).sort(),
  );
  assert.equal(new Set(demoHouse.versions.map((v) => v.id)).size, 5);
});

test("every version passes validatePlan with no overlaps", () => {
  for (const v of demoHouse.versions) {
    const result = validatePlan(v.plan);
    assert.deepEqual(result.ok ? [] : result.errors, [], v.id);
    for (const [i, a] of v.plan.rooms.entries()) {
      assert.ok(a.w >= 2 && a.h >= 2, `${v.id} ${a.key} is at least 2x2`);
      assert.ok(a.x >= 0 && a.y >= 0, `${v.id} ${a.key} has no negative coordinates`);
      for (const b of v.plan.rooms.slice(i + 1)) assert.equal(rectsOverlap(a, b), false);
      assert.ok(
        v.plan.rooms.some((b) => b !== a && sharedWall(a, b)),
        `${v.id} ${a.key} shares a wall with another room`,
      );
    }
  }
});

test("all versions share one key namespace", () => {
  const meaning = new Map<string, string>();
  for (const v of demoHouse.versions) {
    for (const r of v.plan.rooms) {
      const what = `${r.kind}|${r.name}`;
      assert.equal(meaning.get(r.key) ?? what, what, `${r.key} means one room everywhere`);
      meaning.set(r.key, what);
    }
  }
  assert.equal(allKeys.size, 8);
  const monaKeys = planOf("mona").rooms.map((r) => r.key);
  for (const v of demoHouse.versions) {
    for (const key of monaKeys) assert.ok(roomOf(v.plan, key), `${v.id} has ${key}`);
  }
});

test("doors sit on real shared walls and every room can be walked to", () => {
  for (const v of demoHouse.versions) {
    for (const o of v.plan.openings) {
      const a = roomOf(v.plan, o.a)!;
      const point = wallPoint(a, o.wall, o.offset);
      if (o.b === null) {
        // Outside openings must not open into another room.
        const inside = v.plan.rooms.some((r) => r !== a
          && point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h);
        assert.equal(inside, false, `${v.id} ${o.id} faces outside`);
        continue;
      }
      const seg = sharedWall(a, roomOf(v.plan, o.b)!);
      assert.ok(seg, `${v.id} ${o.id}: rooms touch`);
      assert.equal(seg.wall, o.wall, `${v.id} ${o.id}: wall`);
      const along = o.wall === "n" || o.wall === "s" ? point.x : point.y;
      assert.ok(along > seg.from && along < seg.to, `${v.id} ${o.id}: within the shared stretch`);
    }
    assert.deepEqual(
      [...reachableKeys(v.plan)].sort(), v.plan.rooms.map((r) => r.key).sort(), v.id,
    );
  }
});

test("each plan has one entrance, on the hall's south wall, at the same point", () => {
  for (const v of demoHouse.versions) {
    const entrances = v.plan.openings.filter((o) => o.type === "entrance");
    assert.equal(entrances.length, 1);
    const e = entrances[0]!;
    assert.equal(e.a, "hall-teta");
    assert.equal(e.b, null);
    assert.equal(e.wall, "s");
    assert.deepEqual(wallPoint(roomOf(v.plan, e.a)!, e.wall, e.offset), { x: 7, y: 12 });
  }
});

test("the plan is about 14 by 12 units", () => {
  const rooms = planOf("mona").rooms;
  assert.equal(Math.max(...rooms.map((r) => r.x + r.w)) - Math.min(...rooms.map((r) => r.x)), 13);
  assert.equal(Math.max(...rooms.map((r) => r.y + r.h)) - Math.min(...rooms.map((r) => r.y)), 12);
});

test("the pantry exists in exactly one version, Teta Aida's", () => {
  const withPantry = demoHouse.versions.filter((v) => roomOf(v.plan, "pantry-teta"));
  assert.deepEqual(withPantry.map((v) => v.memberId), ["aida"]);
  assert.equal(roomOf(withPantry[0]!.plan, "pantry-teta")!.kind, "storage");
});

test("three of five agree on where the kitchen was", () => {
  assert.deepEqual(agreeing("kitchen-teta").sort(), ["aida", "hany", "mona"]);
  const side = (memberId: string) => {
    const plan = planOf(memberId);
    return Math.sign(
      centre(roomOf(plan, "kitchen-teta")!).x - centre(roomOf(plan, "hall-teta")!).x,
    );
  };
  assert.deepEqual(["mona", "aida", "hany"].map(side), [-1, -1, -1]);
  assert.deepEqual(["karim", "laila"].map(side), [1, 1]);
});

test("the other deliberate differences hold", () => {
  const touches = (memberId: string, a: string, b: string) => {
    const plan = planOf(memberId);
    return sharedWall(roomOf(plan, a)!, roomOf(plan, b)!) !== null;
  };
  assert.equal(touches("hany", "balcony-teta", "living-teta"), true);
  assert.equal(touches("hany", "balcony-teta", "bedroom-teta"), false);
  for (const id of ["mona", "karim", "aida", "laila"]) {
    assert.equal(touches(id, "balcony-teta", "bedroom-teta"), true, id);
    assert.equal(touches(id, "balcony-teta", "living-teta"), false, id);
  }
  const area = (memberId: string) => {
    const r = roomOf(planOf(memberId), "children-teta")!;
    return r.w * r.h;
  };
  assert.ok(area("laila") >= 1.5 * area("mona"));
});

test("pins are 14, well formed, and spread over rooms and members", () => {
  assert.equal(demoHouse.pins.length, 14);
  assert.equal(new Set(demoHouse.pins.map((p) => p.id)).size, 14);
  const memberIds = new Set(demoHouse.members.map((m) => m.id));
  const count = { voice: 0, text: 0, photo: 0 };
  for (const p of demoHouse.pins) {
    count[p.kind]++;
    assert.ok(allKeys.has(p.roomKey), `${p.id}: room exists in some version`);
    assert.ok(memberIds.has(p.memberId), `${p.id}: member exists`);
    assert.ok(p.u > 0 && p.u < 1 && p.v > 0 && p.v < 1, `${p.id}: inside the room`);
    assert.ok(p.text.length >= 40, `${p.id}: has a real caption`);
    assert.match(p.createdAt, /^2026-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    assert.equal(new Date(p.createdAt).toISOString(), p.createdAt);
    if (p.kind === "voice") {
      assert.equal(p.consent, true);
      assert.equal(p.mediaType, "audio/mp4");
      assert.match(p.mediaKey ?? "", /^audio\/[a-z-]+\.m4a$/);
      assert.ok(p.durationSec !== undefined && p.durationSec >= 5 && p.durationSec <= 30);
    } else if (p.kind === "photo") {
      assert.equal(p.mediaType, "image/svg+xml");
      assert.match(p.mediaKey ?? "", /^photos\/[a-z-]+\.svg$/);
    } else {
      assert.equal(p.mediaKey, undefined);
      assert.equal(p.mediaType, undefined);
    }
  }
  // Six memories can carry a recording; without one they are written memories.
  const recorded = Object.entries(demoMedia).filter(([k, m]) => k.startsWith("audio/") && m.status === "ready").length;
  assert.deepEqual(count, { voice: recorded, text: 11 - recorded, photo: 3 });
  for (const id of memberIds) assert.ok(demoHouse.pins.some((p) => p.memberId === id), id);
  for (const key of allKeys) assert.ok(demoHouse.pins.some((p) => p.roomKey === key), key);

  const inPantry = demoHouse.pins.filter((p) => p.roomKey === "pantry-teta");
  assert.ok(inPantry.some((p) => p.memberId === "aida"));
  const kitchenMembers = new Set(
    demoHouse.pins.filter((p) => p.roomKey === "kitchen-teta").map((p) => p.memberId),
  );
  assert.ok(kitchenMembers.size >= 2);
});

test("every media key is listed, and every ready file exists", () => {
  const used = demoHouse.pins.flatMap((p) => (p.mediaKey ? [p.mediaKey] : []));
  assert.equal(new Set(used).size, used.length);
  const ready = Object.keys(demoMedia).filter((k) => demoMedia[k].status === "ready");
  assert.deepEqual([...used].sort(), ready.sort());
  for (const [key, { status }] of Object.entries(demoMedia)) {
    if (key.startsWith("photos/")) assert.equal(status, "ready", key);
    // Pending files are the owner's recordings; their memories stay written until then.
    if (status === "ready") {
      assert.ok(existsSync(PUBLIC_DEMO + key), `${key} exists`);
      assert.ok(statSync(PUBLIC_DEMO + key).size <= 1024 * 1024, `${key} is at most 1 MB`);
    }
  }
});

test("the photo illustrations follow the art direction", () => {
  const palette = new Set(["#161c1a", "#1f2725", "#e3e2da", "#8e948d", "#9fc7b8"]);
  for (const key of Object.keys(demoMedia).filter((k) => k.endsWith(".svg"))) {
    const svg = readFileSync(PUBLIC_DEMO + key, "utf8");
    assert.match(svg, /viewBox="0 0 800 600"/, key);
    assert.doesNotMatch(svg, /<text|Gradient|<image|<script|filter/i, key);
    for (const colour of svg.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []) {
      assert.ok(palette.has(colour.toLowerCase()), `${key} uses ${colour}`);
    }
  }
});

test("the Arabic maps cover every room key and pin id", () => {
  assert.deepEqual(Object.keys(demoArabicNames).sort(), [...allKeys].sort());
  assert.deepEqual(
    Object.keys(demoPinTextAr).sort(), demoHouse.pins.map((p) => p.id).sort(),
  );
  for (const text of [...Object.values(demoArabicNames), ...Object.values(demoPinTextAr)]) {
    assert.match(text, ARABIC);
  }
});

test("the recorded model output validates and places cleanly", () => {
  assert.match(demoDescription.ar, ARABIC);
  assert.match(demoDescription.ar, /يمين/);
  assert.match(demoDescription.ar, /شمال/);
  assert.ok(demoDescription.ar.length <= 2000 && demoDescription.en.length > 0);

  const checked = validateRoomGraph(demoModelOutput);
  assert.deepEqual(checked.ok ? [] : checked.errors, []);
  assert.ok(checked.ok);
  assert.deepEqual(checked.graph, demoModelOutput);
  for (const [i, r] of demoModelOutput.rooms.entries()) assert.equal(r.id, `r${i + 1}`);
  for (const rel of demoModelOutput.relations) {
    assert.ok(rel.evidence.length > 0 && demoDescription.ar.includes(rel.evidence), rel.evidence);
  }

  const { plan, unplaced } = placeRooms(demoModelOutput);
  assert.deepEqual(unplaced, []);
  const placed = validatePlan(plan);
  assert.deepEqual(placed.ok ? [] : placed.errors, []);
  assert.equal(plan.rooms.length, 7);
  assert.equal(reachableKeys(plan).length, 7);

  // Golden positions: the same graph always gives the same plan.
  assert.deepEqual(
    plan.rooms.map((r) => [r.name, r.x, r.y, r.w, r.h]),
    [
      ["صالة", 0, 0, 4, 6],
      ["مطبخ", -4, 1, 4, 4],
      ["كرار صغير", -8, 1, 4, 4],
      ["صالون كبير", 4, 1, 4, 4],
      ["حمام", 0, -4, 4, 4],
      ["أوضتي", -4, -4, 4, 4],
      ["أوضة العيال", 4, -4, 4, 4],
    ],
  );
});
