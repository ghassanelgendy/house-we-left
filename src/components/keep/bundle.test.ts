import { test } from "node:test";
import assert from "node:assert/strict";
import { demoHouse } from "../../demo/house.ts";
import type { House } from "../../lib/plan/types.ts";
import {
  mediaExtension, mediaPath, pinsWithMedia, planFiles, printHref, printedVersion, readmeText, safeFileName, validShareUrl, zipName,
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
