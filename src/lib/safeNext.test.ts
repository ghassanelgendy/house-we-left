import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_NEXT, safeNext } from "./safeNext.ts";

const ORIGIN = "https://house.example";

test("paths on this site are kept, with their query and hash", () => {
  assert.equal(safeNext("/houses", ORIGIN), "/houses");
  assert.equal(safeNext("/h/abc?tab=walk#room", ORIGIN), "/h/abc?tab=walk#room");
  assert.equal(safeNext("/join/xyz", ORIGIN), "/join/xyz");
  assert.equal(safeNext("/a/../b", ORIGIN), "/b");
  assert.equal(safeNext("/%D8%A8%D9%8A%D8%AA", ORIGIN), "/%D8%A8%D9%8A%D8%AA");
});

test("missing or relative values go to the default", () => {
  assert.equal(safeNext(undefined, ORIGIN), DEFAULT_NEXT);
  assert.equal(safeNext(null, ORIGIN), DEFAULT_NEXT);
  assert.equal(safeNext("", ORIGIN), DEFAULT_NEXT);
  assert.equal(safeNext("houses", ORIGIN), DEFAULT_NEXT);
  assert.equal(DEFAULT_NEXT, "/houses");
});

test("other hosts are refused, however they are written", () => {
  for (const next of [
    "//evil.example",
    "///evil.example",
    "https://other.example/houses",
    "http://house.example.evil.example/",
    "javascript:alert(1)",
    "/\\evil.example",
    "/\\/evil.example",
    "\\\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "/\u0000/evil.example",
    "/%09/evil.example",
    "/%0a/evil.example",
    "/%0D/evil.example",
    "/%5C/evil.example",
    "/%5c%5cevil.example",
    "/%2F/evil.example",
    "/%2f%2fevil.example",
    "/.//evil.example",
    "/%2e//evil.example",
    "/%E0%A4%A", // not valid percent-encoding
  ]) {
    assert.equal(safeNext(next, ORIGIN), DEFAULT_NEXT, JSON.stringify(next));
  }
});
