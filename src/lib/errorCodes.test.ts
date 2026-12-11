import { test } from "node:test";
import assert from "node:assert/strict";
import { ERROR_CODES, codeForHttpStatus, isErrorCode } from "./errorCodes.ts";

test("every status maps to a listed code", () => {
  for (const status of [400, 401, 403, 404, 409, 410, 413, 415, 416, 429, 500, 503]) {
    assert.ok(isErrorCode(codeForHttpStatus(status)), String(status));
  }
  assert.equal(codeForHttpStatus(401), "signed_out");
  assert.equal(codeForHttpStatus(415), "bad_type");
  assert.equal(codeForHttpStatus(503), "unavailable");
  assert.equal(new Set(ERROR_CODES).size, ERROR_CODES.length);
  assert.equal(isErrorCode("nope"), false);
});
