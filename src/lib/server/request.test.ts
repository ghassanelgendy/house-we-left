import { test } from "node:test";
import assert from "node:assert/strict";
import { originAllowed, parseAppOrigins, readLimited } from "./request.ts";

function stream(chunks: number[], onCancel?: () => void): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i >= chunks.length) {
        controller.close();
        return;
      }
      controller.enqueue(new Uint8Array(chunks[i] ?? 0).fill(7));
      i += 1;
    },
    cancel() {
      onCancel?.();
    },
  });
}

test("readLimited joins the chunks of a body within the limit", async () => {
  const got = await readLimited(stream([3, 4, 5]), 12);
  assert.equal(got.ok, true);
  assert.equal(got.ok ? got.bytes.length : 0, 12);
  const empty = await readLimited(null, 10);
  assert.equal(empty.ok ? empty.bytes.length : -1, 0);
});

test("readLimited stops at the first byte over the limit and cancels the stream", async () => {
  let cancelled = false;
  const got = await readLimited(stream([8, 8, 8, 8], () => { cancelled = true; }), 12);
  assert.deepEqual(got, { ok: false, reason: "too_large" });
  assert.equal(cancelled, true);
});

test("readLimited reports a broken stream as unreadable", async () => {
  const broken = new ReadableStream<Uint8Array>({ pull(c) { c.error(new Error("reset")); } });
  assert.deepEqual(await readLimited(broken, 10), { ok: false, reason: "unreadable" });
});

test("parseAppOrigins keeps only http(s) origins", () => {
  assert.deepEqual(
    parseAppOrigins(" https://house.example/ , http://localhost:3100,ftp://x, nonsense,"),
    ["https://house.example", "http://localhost:3100"],
  );
  assert.deepEqual(parseAppOrigins(undefined), []);
});

test("originAllowed: APP_ORIGINS entries, or the request's own host", () => {
  const app = ["https://house.example"];
  assert.equal(originAllowed("https://house.example", "internal.cloudfront", app), true);
  assert.equal(originAllowed("http://localhost:3100", "localhost:3100", app), true);
  assert.equal(originAllowed("https://evil.example", "localhost:3100", app), false);
  assert.equal(originAllowed("https://house.example.evil", "localhost:3100", app), false);
  assert.equal(originAllowed(null, "localhost:3100", app), false);
  assert.equal(originAllowed("null", "localhost:3100", app), false);
  assert.equal(originAllowed("https://localhost:3100", null, []), false);
});
