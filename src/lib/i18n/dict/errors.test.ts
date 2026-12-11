import { test } from "node:test";
import assert from "node:assert/strict";
import { ERROR_CODES } from "../../errorCodes.ts";
import { errorText } from "../index.ts";
import { errors } from "./errors.ts";

test("every API error code has an English and an Arabic sentence", () => {
  for (const code of [...ERROR_CODES, "generic"]) {
    assert.ok(errors.en[code], `en.${code}`);
    assert.ok(errors.ar[code], `ar.${code}`);
  }
});

test("an unknown code gets the general sentence, never the code itself", () => {
  assert.equal(errorText("ar", "something_new"), errors.ar.generic);
  assert.equal(errorText("en", null), errors.en.generic);
  assert.equal(errorText("ar", "link_revoked"), errors.ar.link_revoked);
});
