import { test } from "node:test";
import assert from "node:assert/strict";
import type { NewPin } from "../plan/types.ts";
import { codeForStatus, createCloudStore, errorReason, removeMember } from "./cloudStore.ts";
import type { CloudStoreError, FetchLike } from "./cloudStore.ts";
import { StoreError } from "./types.ts";

const HOUSE = "11111111-1111-4111-8111-111111111111";
const MEMBER = "22222222-2222-4222-8222-222222222222";

type Call = { url: string; method: string; init: RequestInit };

/** Answers every call with `answer(call)` and records it. */
function fake(answer: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init = {}) => {
    const call = { url, method: init.method ?? "GET", init };
    calls.push(call);
    return answer(call);
  };
  return { calls, fetch };
}

const fail = (status: number, code?: string) =>
  Response.json({ error: "English text from the server.", ...(code ? { code } : {}) }, { status });

const HOUSE_BODY = {
  house: {
    id: HOUSE, title: "Teta's house", locale: "ar", members: [], versions: [], pins: [],
    createdAt: "2026-12-11T10:00:00Z", updatedAt: "2026-12-11T10:00:00Z",
  },
  memberId: MEMBER,
};

test("an error keeps the server's stable code as its reason", async () => {
  const { fetch } = fake(() => fail(403, "link_revoked"));
  const store = createCloudStore({ fetch });
  await assert.rejects(store.getHouse(HOUSE), (e: unknown) => {
    assert.ok(e instanceof StoreError);
    assert.equal(e.code, "forbidden");
    assert.equal((e as CloudStoreError).reason, "link_revoked");
    assert.equal(errorReason(e), "link_revoked");
    return true;
  });
});

test("a response with no code gets the code of its status", async () => {
  const { fetch } = fake(() => new Response("not json", { status: 401 }));
  await assert.rejects(createCloudStore({ fetch }).listHouses(), (e: unknown) => errorReason(e) === "signed_out");
});

test("a network failure and a 5xx are offline, with the reason unavailable", async () => {
  const down = createCloudStore({ fetch: async () => { throw new TypeError("Failed to fetch"); } });
  await assert.rejects(down.listHouses(), (e: unknown) =>
    e instanceof StoreError && e.code === "offline" && errorReason(e) === "unavailable");
  const paused = createCloudStore({ fetch: async () => fail(503, "unavailable") });
  await assert.rejects(paused.listHouses(), (e: unknown) => e instanceof StoreError && e.code === "offline");
});

test("every call carries a timeout, and a call that hangs past it is offline", async () => {
  const hang: FetchLike = (_url, init = {}) => new Promise((_resolve, reject) => {
    assert.ok(init.signal, "a signal is sent");
    // Node does not keep the process alive for AbortSignal.timeout alone.
    const alive = setTimeout(() => reject(new Error("the timeout never fired")), 5000);
    init.signal.addEventListener("abort", () => {
      clearTimeout(alive);
      reject(init.signal?.reason);
    });
  });
  const store = createCloudStore({ fetch: hang, timeoutMs: 20 });
  const started = Date.now();
  await assert.rejects(store.getHouse(HOUSE), (e: unknown) => e instanceof StoreError && e.code === "offline");
  assert.ok(Date.now() - started < 2000);
});

test("currentMemberId: null when signed out or missing, throws when offline", async () => {
  const signedOut = createCloudStore({ fetch: async () => fail(401, "signed_out") });
  assert.equal(await signedOut.currentMemberId(HOUSE), null);
  const missing = createCloudStore({ fetch: async () => fail(404, "not_found") });
  assert.equal(await missing.currentMemberId(HOUSE), null);
  const offline = createCloudStore({ fetch: async () => fail(503, "unavailable") });
  await assert.rejects(offline.currentMemberId(HOUSE), (e: unknown) => e instanceof StoreError && e.code === "offline");
  const removed = createCloudStore({ fetch: async () => fail(403, "removed") });
  await assert.rejects(removed.currentMemberId(HOUSE), (e: unknown) => errorReason(e) === "removed");
});

test("currentMemberId reads the house once and then remembers the member", async () => {
  const { calls, fetch } = fake(() => Response.json(HOUSE_BODY));
  const store = createCloudStore({ fetch });
  assert.equal(await store.currentMemberId(HOUSE), MEMBER);
  assert.equal(await store.currentMemberId(HOUSE), MEMBER);
  assert.equal(calls.length, 1);
});

test("deleting a house that is already gone resolves quietly", async () => {
  const gone = createCloudStore({ fetch: async () => fail(404, "not_found") });
  await gone.deleteHouse(HOUSE);
  const refused = createCloudStore({ fetch: async () => fail(403, "forbidden") });
  await assert.rejects(refused.deleteHouse(HOUSE), (e: unknown) => e instanceof StoreError && e.code === "forbidden");
});

test("addPin sends a file with no type under the pin's media type", async () => {
  const { calls, fetch } = fake(() => Response.json({ pin: { id: "p" } }, { status: 201 }));
  const store = createCloudStore({ fetch, uuid: () => "33333333-3333-4333-8333-333333333333" });
  const pin: NewPin = {
    roomKey: "hall-aaaa", u: 0.5, v: 0.5, memberId: MEMBER, kind: "voice", text: "", consent: true,
    mediaType: "audio/mp4", durationSec: 3,
  };
  await store.addPin(HOUSE, pin, new Blob([new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70])]));
  const body = calls[0]?.init.body;
  assert.ok(body instanceof FormData);
  const file = body.get("file");
  assert.ok(file instanceof Blob);
  assert.equal(file.type, "audio/mp4");
  assert.equal(file.size, 8);
  assert.equal(JSON.parse(String(body.get("pin"))).id, "33333333-3333-4333-8333-333333333333");
});

test("addPin keeps a file's own type", async () => {
  const { calls, fetch } = fake(() => Response.json({ pin: { id: "p" } }, { status: 201 }));
  const store = createCloudStore({ fetch });
  const pin: NewPin = {
    roomKey: "hall-aaaa", u: 0.5, v: 0.5, memberId: MEMBER, kind: "photo", text: "", consent: false, mediaType: "image/png",
  };
  await store.addPin(HOUSE, pin, new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }));
  const file = (calls[0]?.init.body as FormData).get("file") as Blob;
  assert.equal(file.type, "image/jpeg");
});

test("renameHouse sends PATCH with the title", async () => {
  const { calls, fetch } = fake(() => Response.json({ ok: true, title: "Bait Teta" }));
  await createCloudStore({ fetch }).renameHouse(HOUSE, "Bait Teta");
  assert.equal(calls[0]?.method, "PATCH");
  assert.equal(calls[0]?.url, `/api/houses/${HOUSE}`);
  assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), { title: "Bait Teta" });
});

test("removeMember sends DELETE to the member and keeps the reason of a refusal", async () => {
  const ok = fake(() => Response.json({ ok: true }));
  await removeMember(HOUSE, MEMBER, { fetch: ok.fetch });
  assert.equal(ok.calls[0]?.method, "DELETE");
  assert.equal(ok.calls[0]?.url, `/api/houses/${HOUSE}/members/${MEMBER}`);
  assert.ok(ok.calls[0]?.init.signal, "a timeout is set");
  const refused = fake(() => fail(403, "forbidden"));
  await assert.rejects(removeMember(HOUSE, MEMBER, { fetch: refused.fetch }), (e: unknown) => errorReason(e) === "forbidden");
});

test("errorReason fits a plain StoreError and ignores other errors", () => {
  assert.equal(errorReason(new StoreError("offline")), "unavailable");
  assert.equal(errorReason(new StoreError("too_large")), "too_large");
  assert.equal(errorReason(new Error("x")), null);
  assert.equal(codeForStatus(415), "invalid");
});

test("saveVersion sends keepalive only when asked (for a closing tab), and only for a small body", async () => {
  const { calls, fetch } = fake(() => Response.json({ version: { id: "v" } }));
  const store = createCloudStore({ fetch });
  const plan = { rooms: [], openings: [] };
  await store.saveVersion(HOUSE, plan, "manual");
  await store.saveVersion(HOUSE, plan, "manual", { keepalive: true });
  const big = { rooms: [{ key: "x", name: "غرفة".repeat(20_000), kind: "other", x: 0, y: 0, w: 1, h: 1 }], openings: [] };
  await store.saveVersion(HOUSE, big as never, "manual", { keepalive: true });
  assert.deepEqual(calls.map((c) => c.init.keepalive === true), [false, true, false]);
  assert.ok(calls.every((c) => c.method === "PUT" && c.init.signal instanceof AbortSignal));
});

test("addPin sends the pin id it is given, so a retry of the same memory keeps one pin", async () => {
  const { calls, fetch } = fake(() => Response.json({ pin: { id: "given" } }));
  const store = createCloudStore({ fetch, uuid: () => "made-here" });
  const pin: NewPin = { id: "given-id", roomKey: "hall", u: 0.5, v: 0.5, memberId: MEMBER, kind: "text", text: "hi", consent: false };
  await store.addPin(HOUSE, pin);
  await store.addPin(HOUSE, pin);
  assert.deepEqual(calls.map((c) => JSON.parse(String(c.init.body)).id), ["given-id", "given-id"]);
});
