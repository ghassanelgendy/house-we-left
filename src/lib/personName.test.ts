import { test } from "node:test";
import assert from "node:assert/strict";
import { nameFromAccount } from "./personName.ts";

test("the account's own name wins", () => {
  assert.equal(nameFromAccount({ name: "  Sara ", email: "x@y.z" }), "Sara");
});

test("no name: the e-mail's first part, tidied", () => {
  assert.equal(nameFromAccount({ name: null, email: "sara.khalil@example.com" }), "Sara khalil");
  assert.equal(nameFromAccount({ name: "", email: "omar@example.com" }), "Omar");
});

test("nothing to go by is null, never an empty name", () => {
  assert.equal(nameFromAccount(null), null);
  assert.equal(nameFromAccount({ name: " ", email: null }), null);
  assert.equal(nameFromAccount({ name: null, email: "@example.com" }), null);
});

test("a very long name is cut to the 60 characters a house accepts", () => {
  assert.equal(nameFromAccount({ name: "a".repeat(100) })?.length, 60);
});
