import { test } from "node:test";
import assert from "node:assert/strict";
import { demoHouse } from "../../demo/house.ts";
import type { House } from "../../lib/plan/types.ts";
import {
  allChat, chatText, mapBounded, mediaExtension, mediaPath, memoriesText, pinsWithMedia, planFiles, printHref, printedVersion, readmeText, safeFileName, validShareUrl, zipName,
} from "./bundle.ts";

test("file names drop path and reserved characters and keep Arabic", () => {
  assert.equal(safeFileName("Teta's house: 1/2", "x"), "Teta's house- 1-2");
  assert.equal(safeFileName("بيت تيتا عايدة", "x"), "بيت تيتا عايدة");
  assert.equal(safeFileName("  ../..  ", "fallback"), "fallback");
  assert.equal(safeFileName("a".repeat(100), "x").length, 60);
});

test("media extensions come from the type, then the key", () => {
  assert.equal(mediaExtension({ mediaType: "audio/webm;codecs=opus", mediaKey: "h/1" }), "webm");
  assert.equal(mediaExtension({ mediaType: "image/jpeg" }), "jpg");
  assert.equal(mediaExtension({ mediaType: "application/x-odd", mediaKey: "photos/a.PNG" }), "png");
  assert.equal(mediaExtension({}), "bin");
});

test("the demo house gives one drawing per version, media paths and a README in both languages", () => {
  const plans = planFiles(demoHouse);
  assert.equal(plans.length, demoHouse.versions.length);
  assert.equal(new Set(plans.map((p) => p.name)).size, plans.length);
  assert.ok(plans.some((p) => p.name === "plan-Teta Aida.svg"));
  for (const p of plans) assert.match(p.text, /^<svg xmlns=/);

  const media = pinsWithMedia(demoHouse);
  assert.ok(media.length > 0 && media.every((p) => p.kind !== "text"));
  assert.equal(mediaPath(media.find((p) => p.id === "p-hany-kitchen")!), "media/p-hany-kitchen.svg");

  const readme = readmeText(demoHouse, plans.map((p) => p.name), ["media/p-aida-kitchen.m4a"], new Date(2026, 11, 11));
  assert.ok(readme.includes("house.json"));
  assert.ok(readme.includes("media/p-aida-kitchen.m4a"));
  assert.ok(readme.includes("كل تسجيل"));
  assert.equal(zipName(demoHouse), "Teta Aida's house.zip");
});

test("two members with the same name get different drawings", () => {
  const house: House = {
    ...demoHouse,
    members: [
      { id: "a", displayName: "Sara", role: "owner" },
      { id: "b", displayName: "sara", role: "contributor" },
    ],
    versions: demoHouse.versions.slice(0, 2).map((v, i) => ({ ...v, memberId: i === 0 ? "a" : "b" })),
  };
  assert.deepEqual(planFiles(house).map((p) => p.name), ["plan-Sara.svg", "plan-sara-2.svg"]);
});

test("the printed version is the visitor's, else the owner's", () => {
  assert.equal(printedVersion(demoHouse, "karim")?.memberId, "karim");
  assert.equal(printedVersion(demoHouse, null)?.memberId, "mona");
  assert.equal(printedVersion({ ...demoHouse, versions: [] }, null), undefined);
});

test("print links and share links", () => {
  assert.equal(printHref({ id: "a b" }, "local", "m1"), "/print?house=a+b&mode=local&member=m1");
  const origin = "https://example.org";
  assert.equal(validShareUrl("https://example.org/join/abc", origin), "https://example.org/join/abc");
  assert.equal(validShareUrl("https://evil.example/join/abc", origin), null);
  assert.equal(validShareUrl("javascript:alert(1)", origin), null);
  assert.equal(validShareUrl("", origin), null);
});


test("memoriesText groups memories by room with author names and timestamps", () => {
  const pins = demoHouse.pins.map((p) => (p.id === "p-aida-kitchen" ? { ...p, kind: "voice" as const } : p));
  const txt = memoriesText({ ...demoHouse, pins });
  assert.ok(txt.includes("Teta Aida's house — Memories"));
  assert.ok(txt.includes("== Kitchen =="));
  assert.ok(txt.includes("- Teta Aida · Voice note · 2026-01-16 10:55 UTC"));
  assert.ok(txt.includes("I ground the cardamom myself"));
  assert.ok(txt.includes("- Mona · Written memory · 2026-01-11 19:02 UTC"));
  assert.ok(txt.includes("The small table against the wall was mine after school."));

  const emptyTxt = memoriesText({ ...demoHouse, pins: [] });
  assert.ok(emptyTxt.includes("No memories have been added yet."));
});

test("mapBounded respects concurrency limit and preserves item order", async () => {
  let active = 0;
  let maxActive = 0;
  const items = [1, 2, 3, 4, 5, 6, 7];
  const out = await mapBounded(items, 3, async (item) => {
    active++;
    maxActive = Math.max(maxActive, active);
    await new Promise((r) => setTimeout(r, (8 - item) * 2));
    active--;
    return item * 10;
  });
  assert.ok(maxActive <= 3 && maxActive > 1);
  assert.deepEqual(out, [10, 20, 30, 40, 50, 60, 70]);
  assert.deepEqual(await mapBounded([], 4, async (x) => x), []);
});

test("allChat reads every page once and chatText names who wrote", async () => {
  const who = demoHouse.members[0];
  const all = Array.from({ length: 250 }, (_, i) => ({
    id: `m${i}`, roomKey: "house", memberId: who.id, text: `line ${i}`,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
  }));
  const got = await allChat(async (after) => all.filter((l) => l.createdAt > after).slice(0, 100));
  assert.deepEqual(got.map((l) => l.id), all.map((l) => l.id));
  assert.ok(chatText(demoHouse, got).startsWith(`2026-01-01 00:00 UTC  ${who.displayName}: line 0\r\n`));
  assert.deepEqual(await allChat(async () => []), []);
});
