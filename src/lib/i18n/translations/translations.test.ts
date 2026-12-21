import { test } from "node:test";
import assert from "node:assert/strict";
import { areas } from "../index.ts";
import { es } from "./es.ts";
import { fr } from "./fr.ts";
import { tr } from "./tr.ts";
import { fa } from "./fa.ts";
import { ur } from "./ur.ts";
import { hi } from "./hi.ts";
import type { Translations } from "./types.ts";

const all: Record<string, Translations> = { es, fr, tr, fa, ur, hi };
const placeholders = (s: string) => (s.match(/\{[a-zA-Z0-9_]+\}/g) ?? []).sort().join(",");

for (const [code, words] of Object.entries(all)) {
  test(`${code}: every English key is translated, none invented, placeholders intact`, () => {
    const problems: string[] = [];
    for (const [area, dict] of Object.entries(areas)) {
      for (const [key, english] of Object.entries(dict.en)) {
        const text = words[area]?.[key];
        if (typeof text !== "string" || text.trim() === "") problems.push(`missing ${area}.${key}`);
        else if (placeholders(text) !== placeholders(english)) problems.push(`placeholders ${area}.${key}`);
      }
    }
    for (const [area, keys] of Object.entries(words)) {
      for (const key of Object.keys(keys)) if (!(key in (areas[area]?.en ?? {}))) problems.push(`extra ${area}.${key}`);
    }
    assert.deepEqual(problems, []);
  });
}

test("Arabic has every English key too", () => {
  const missing: string[] = [];
  for (const [area, dict] of Object.entries(areas)) {
    for (const key of Object.keys(dict.en)) if (!dict.ar[key]) missing.push(`${area}.${key}`);
  }
  assert.deepEqual(missing, []);
});
