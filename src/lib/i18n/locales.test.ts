import { test } from "node:test";
import assert from "node:assert/strict";
import { LOCALES, dirOf, intlTag, isLocale, isRtl, listSeparator, localeName, localeOf } from "./locales.ts";
import { translate } from "./index.ts";
import { readFileSync, readdirSync } from "node:fs";

test("only known language codes are accepted; anything else becomes English", () => {
  for (const l of LOCALES) assert.equal(isLocale(l.code), true);
  assert.equal(isLocale("de"), false);
  assert.equal(localeOf("de"), "en");
  assert.equal(localeOf(undefined), "en");
  assert.equal(localeOf("fa"), "fa");
});

test("right-to-left languages are Arabic, Persian and Urdu", () => {
  assert.deepEqual(LOCALES.filter((l) => isRtl(l.code)).map((l) => l.code), ["ar", "fa", "ur"]);
  assert.equal(dirOf("hi"), "ltr");
  assert.equal(dirOf("ur"), "rtl");
});

test("each language has a native name, a date tag and a list separator", () => {
  for (const l of LOCALES) {
    assert.ok(localeName(l.code).length > 0);
    assert.doesNotThrow(() => new Intl.DateTimeFormat(intlTag(l.code)).format(new Date()));
  }
  assert.equal(listSeparator("fr"), ", ");
  assert.equal(listSeparator("fa"), "، ");
});

test("every language answers, and a missing language falls back to English", () => {
  for (const l of LOCALES) assert.notEqual(translate(l.code, "common.language"), "common.language");
  assert.equal(translate("en", "common.language"), "Language");
});

test("the database check accepts exactly the languages in the registry", () => {
  const dir = new URL("../../../migrations/", import.meta.url);
  const latest = readdirSync(dir).filter((f) => f.includes("locale")).sort().at(-1);
  assert.ok(latest, "a locale migration exists");
  const sql = readFileSync(new URL(latest, dir), "utf8");
  const listed = [...sql.matchAll(/'([a-z]{2})'/g)].map((m) => m[1]).sort();
  assert.deepEqual(listed, LOCALES.map((l) => l.code).sort());
});
