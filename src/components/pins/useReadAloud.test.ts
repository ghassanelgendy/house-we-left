import assert from "node:assert/strict";
import { test } from "node:test";
import { speechLang, voiceFor } from "./useReadAloud.ts";

test("the script of the words decides the language, not only the page", () => {
  assert.equal(speechLang("ريحة القهوة", "en"), "ar");
  assert.equal(speechLang("خانه", "fa"), "fa");
  assert.equal(speechLang("The smell of coffee", "ar"), "en");
  assert.equal(speechLang("L'odeur du café", "fr"), "fr");
});

test("a voice is matched on its language, whatever its region", () => {
  const voices = [{ lang: "en-US" }, { lang: "ar_EG" }];
  assert.deepEqual(voiceFor(voices, "ar"), { lang: "ar_EG" });
  assert.equal(voiceFor(voices, "hi"), null);
});
