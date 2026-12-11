import { test } from "node:test";
import assert from "node:assert/strict";
import { dirOf, translate } from "./index.ts";

test("unknown keys come back unchanged", () => {
  assert.equal(translate("en", "common.__missing__"), "common.__missing__");
  assert.equal(translate("ar", "nope"), "nope");
});

test("direction follows the language", () => {
  assert.equal(dirOf("ar"), "rtl");
  assert.equal(dirOf("en"), "ltr");
});
