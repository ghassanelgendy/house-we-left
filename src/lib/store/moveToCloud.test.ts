import { test } from "node:test";
import assert from "node:assert/strict";
import type { House, Pin, Plan } from "../plan/types.ts";
import { codeForStatus, createCloudStore } from "./cloudStore.ts";
import { cloudPinId, moveToCloud, newMoveState, verifyMove } from "./moveToCloud.ts";
import { StoreError } from "./types.ts";

const PLAN: Plan = {
  rooms: [
    { key: "hall-aaaa", name: "Hall", kind: "hall", x: 0, y: 0, w: 4, h: 4 },
    { key: "kitchen-bbbb", name: "مطبخ", kind: "kitchen", x: 4, y: 0, w: 4, h: 4 },
  ],
  openings: [
    { id: "entrance", type: "entrance", a: "hall-aaaa", b: null, wall: "s", offset: 0.5 },
    { id: "door-1", type: "door", a: "hall-aaaa", b: "kitchen-bbbb", wall: "e", offset: 0.5 },
  ],
};

const HOUSE_ID = "11111111-1111-4111-8111-111111111111";
const OWNER_ID = "22222222-2222-4222-8222-222222222222";
const VERSION_ID = "33333333-3333-4333-8333-333333333333";

function pin(n: number, kind: Pin["kind"] = "text"): Pin {
  return {
    id: `44444444-4444-4444-8444-44444444444${n}`,
    roomKey: "hall-aaaa", u: 0.5, v: 0.5, memberId: OWNER_ID, kind,
    text: kind === "text" ? `memory ${n}` : "", consent: kind === "voice",
    createdAt: "2026-12-11T10:00:00Z",
    ...(kind === "text" ? {} : { mediaKey: `${HOUSE_ID}/m${n}`, mediaType: kind === "photo" ? "image/jpeg" : "audio/mp4" }),
    ...(kind === "voice" ? { durationSec: 12 } : {}),
  };
}

function house(pins: Pin[]): House {
  return {
    id: HOUSE_ID, title: "Teta's house", locale: "ar",
    members: [{ id: OWNER_ID, displayName: "Mona", role: "owner" }],
    versions: [{ id: VERSION_ID, memberId: OWNER_ID, source: "wizard", plan: PLAN, updatedAt: "2026-12-11T10:00:00Z" }],
    pins, createdAt: "2026-12-11T10:00:00Z", updatedAt: "2026-12-11T10:00:00Z",
  };
}

type Call = { method: string; url: string; body: unknown };

/**
 * A fake server: records calls, keeps pins by id (insert if absent), and can
 * fail one call. `taken` ids belong to someone else (409); `refuseFiles`
 * answers 415 to every upload with a file.
 */
function fakeServer(opts: { failAt?: number; failStatus?: number; taken?: string[]; refuseFiles?: boolean } = {}) {
  const calls: Call[] = [];
  const pins = new Map<string, unknown>();
  const houses = new Set<string>();
  const taken = new Set(opts.taken ?? []);
  let n = 0;
  const fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const method = init.method ?? "GET";
    let body: unknown = null;
    if (init.body instanceof FormData) {
      body = { pin: JSON.parse(String(init.body.get("pin"))), file: init.body.get("file") };
    } else if (typeof init.body === "string") {
      body = JSON.parse(init.body);
    }
    n += 1;
    if (opts.failAt === n) {
      if (opts.failStatus === 0) throw new TypeError("Failed to fetch");
      return Response.json({ error: "boom" }, { status: opts.failStatus ?? 503 });
    }
    calls.push({ method, url, body });
    if (method === "POST" && url.endsWith("/api/houses")) {
      const id = (body as { id: string }).id;
      if (taken.has(id)) return Response.json({ error: "taken" }, { status: 409 });
      const status = houses.has(id) ? 200 : 201;
      houses.add(id);
      return Response.json({ house: { ...house([]), id }, memberId: OWNER_ID }, { status });
    }
    if (method === "PUT" && url.endsWith("/version")) return Response.json({ version: {} });
    if (method === "POST" && url.endsWith("/pins")) {
      const p = (body as { pin?: { id: string }; id?: string; file?: Blob });
      const id = p.pin?.id ?? p.id ?? "";
      if (taken.has(id)) return Response.json({ error: "taken" }, { status: 409 });
      if (p.file && opts.refuseFiles) return Response.json({ error: "bad type" }, { status: 415 });
      const status = pins.has(id) ? 200 : 201;
      pins.set(id, body);
      return Response.json({ pin: { id } }, { status });
    }
    if (method === "GET" && url.includes("/api/houses/")) {
      const id = decodeURIComponent(url.split("/api/houses/")[1] ?? "");
      if (!houses.has(id)) return Response.json({ error: "missing" }, { status: 404 });
      return Response.json({
        house: { ...house([...pins.keys()].map((pid) => ({ ...pin(0), id: pid }))), id }, memberId: OWNER_ID,
      });
    }
    return Response.json({ error: "no route" }, { status: 404 });
  };
  return { fetch, calls, pins, houses };
}

const media = async (_house: string, key: string) =>
  new Blob([`bytes of ${key}`], { type: key.endsWith("1") ? "image/jpeg" : "audio/mp4" });

test("moveToCloud replays create, version, then each pin, with the local ids", async () => {
  const server = fakeServer();
  const local = house([pin(0), pin(1, "photo"), pin(2, "voice")]);
  const { cloudId, state, notMoved, textOnly } = await moveToCloud(local, { fetch: server.fetch, readMedia: media });
  assert.equal(cloudId, HOUSE_ID);
  assert.deepEqual(server.calls.map((c) => `${c.method} ${c.url}`), [
    "POST /api/houses",
    `PUT /api/houses/${HOUSE_ID}/version`,
    `POST /api/houses/${HOUSE_ID}/pins`,
    `POST /api/houses/${HOUSE_ID}/pins`,
    `POST /api/houses/${HOUSE_ID}/pins`,
  ]);
  const create = server.calls[0].body as Record<string, unknown>;
  assert.equal(create.id, HOUSE_ID);
  assert.equal(create.memberId, OWNER_ID);
  assert.equal(create.versionId, VERSION_ID);
  assert.equal(create.ownerName, "Mona");
  assert.deepEqual(create.plan, PLAN);
  const photo = server.calls[3].body as { pin: Record<string, unknown>; file: Blob };
  assert.equal(photo.pin.id, pin(1).id);
  assert.equal(photo.file.type, "image/jpeg");
  const voice = server.calls[4].body as { pin: Record<string, unknown> };
  assert.equal(voice.pin.durationSec, 12);
  assert.equal(voice.pin.consent, true);
  assert.equal(create.createdAt, local.createdAt);
  assert.equal(photo.pin.createdAt, pin(1).createdAt);
  assert.deepEqual(state, {
    houseId: HOUSE_ID, created: true, versionSaved: true, pinsDone: [pin(0).id, pin(1).id, pin(2).id], cloudId: HOUSE_ID,
  });
  assert.deepEqual(notMoved, []);
  assert.deepEqual(textOnly, []);
  assert.equal(server.pins.size, 3);
});

test("a failed move resumes from its state and does not repeat finished steps", async () => {
  const local = house([pin(0), pin(1, "photo"), pin(2)]);
  // Call 4 is the second pin.
  const server = fakeServer({ failAt: 4 });
  const state = newMoveState(HOUSE_ID);
  await assert.rejects(
    moveToCloud(local, { fetch: server.fetch, readMedia: media }, state),
    (e: unknown) => e instanceof StoreError && e.code === "offline",
  );
  assert.equal(state.created, true);
  assert.equal(state.versionSaved, true);
  assert.deepEqual(state.pinsDone, [pin(0).id]);

  const before = server.calls.length;
  await moveToCloud(local, { fetch: server.fetch, readMedia: media }, state);
  const after = server.calls.slice(before).map((c) => `${c.method} ${c.url}`);
  assert.deepEqual(after, [`POST /api/houses/${HOUSE_ID}/pins`, `POST /api/houses/${HOUSE_ID}/pins`]);
  assert.equal(server.pins.size, 3);
});

test("running the whole move twice is harmless (insert if absent)", async () => {
  const server = fakeServer();
  const local = house([pin(0), pin(1, "photo")]);
  await moveToCloud(local, { fetch: server.fetch, readMedia: media });
  await moveToCloud(local, { fetch: server.fetch, readMedia: media });
  assert.equal(server.pins.size, 2);
});

test("a network failure becomes StoreError offline; 4xx keeps the server's message", async () => {
  const offline = fakeServer({ failAt: 1, failStatus: 0 });
  await assert.rejects(
    moveToCloud(house([]), { fetch: offline.fetch, readMedia: media }),
    (e: unknown) => e instanceof StoreError && e.code === "offline",
  );
  const refused = fakeServer({ failAt: 1, failStatus: 401 });
  await assert.rejects(
    moveToCloud(house([]), { fetch: refused.fetch, readMedia: media }),
    (e: unknown) => e instanceof StoreError && e.code === "forbidden" && e.message === "boom",
  );
});

test("a pin whose file is gone is still moved, as words with a note", async () => {
  const server = fakeServer();
  const local = house([pin(0), { ...pin(1, "photo"), text: "Teta's chair" }, pin(2, "voice")]);
  const { state, textOnly } = await moveToCloud(local, { fetch: server.fetch, readMedia: async () => null });
  assert.equal(server.pins.size, 3);
  assert.deepEqual(state.pinsDone, [pin(0).id, pin(1).id, pin(2).id]);
  assert.deepEqual(textOnly, [pin(1).id, pin(2).id]);
  const photo = server.pins.get(pin(1).id) as Record<string, unknown>;
  assert.equal(photo.kind, "text");
  assert.equal(photo.consent, false);
  assert.match(String(photo.text), /^Teta's chair \(/);
  const voice = server.pins.get(pin(2).id) as Record<string, unknown>;
  // The house is Arabic, so the note is too; an empty caption is just the note.
  assert.match(String(voice.text), /^\(لم يعد تسجيل/);
  assert.equal(voice.durationSec, undefined);
});

test("a file the server refuses (415) is moved as words instead", async () => {
  const server = fakeServer({ refuseFiles: true });
  const local = house([pin(1, "photo")]);
  const { textOnly } = await moveToCloud(local, { fetch: server.fetch, readMedia: media });
  assert.deepEqual(textOnly, [pin(1).id]);
  assert.equal((server.pins.get(pin(1).id) as Record<string, unknown>).kind, "text");
});

test("a house id someone else holds (409) is replaced by a new id, and pins follow it", async () => {
  const server = fakeServer({ taken: [HOUSE_ID] });
  const local = house([pin(0)]);
  const fresh = ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "cccccccc-cccc-4ccc-8ccc-cccccccccccc"];
  const uuid = () => fresh.shift() ?? "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const { cloudId, state } = await moveToCloud(local, { fetch: server.fetch, readMedia: media, uuid });
  assert.equal(cloudId, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.equal(state.cloudId, cloudId);
  const create = server.calls.filter((c) => c.url === "/api/houses").map((c) => c.body as Record<string, unknown>);
  assert.equal(create.length, 2);
  assert.deepEqual([create[1].id, create[1].memberId, create[1].versionId], [
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  ]);
  assert.ok(server.calls.some((c) => c.url === `/api/houses/${cloudId}/pins`));
  assert.deepEqual(await verifyMove(cloudId, [pin(0).id], { fetch: server.fetch }), { readBack: true, missing: [] });
});

test("a pin id someone else holds (409) gets a new id, kept in the state for retries", async () => {
  const server = fakeServer({ taken: [pin(0).id] });
  const local = house([pin(0), pin(1)]);
  const { state } = await moveToCloud(local, {
    fetch: server.fetch, readMedia: media, uuid: () => "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  });
  assert.equal(cloudPinId(state, pin(0).id), "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee");
  assert.equal(cloudPinId(state, pin(1).id), pin(1).id);
  assert.ok(server.pins.has("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"));
  const expected = local.pins.map((p) => cloudPinId(state, p.id));
  assert.deepEqual((await verifyMove(HOUSE_ID, expected, { fetch: server.fetch })).missing, []);
});

test("pins by another member are reported as not moved", async () => {
  const server = fakeServer();
  const other = { ...pin(1), memberId: "55555555-5555-4555-8555-555555555555" };
  const local = house([pin(0), other]);
  local.members.push({ id: other.memberId, displayName: "Sami", role: "contributor" });
  const { notMoved } = await moveToCloud(local, { fetch: server.fetch, readMedia: media });
  assert.deepEqual(notMoved, [other.id]);
  assert.equal(server.pins.size, 1);
});

test("verifyMove compares pin ids, not counts", async () => {
  const server = fakeServer();
  const local = house([pin(0), pin(1, "photo")]);
  const ids = local.pins.map((p) => p.id);
  assert.deepEqual(await verifyMove(HOUSE_ID, ids, { fetch: server.fetch }), { readBack: false, missing: ids });
  await moveToCloud(local, { fetch: server.fetch, readMedia: media });
  assert.deepEqual(await verifyMove(HOUSE_ID, ids, { fetch: server.fetch }), { readBack: true, missing: [] });
  // The same number of pins, but not the same pins.
  const stranger = "66666666-6666-4666-8666-666666666666";
  assert.deepEqual(await verifyMove(HOUSE_ID, [ids[0], stranger], { fetch: server.fetch }), { readBack: true, missing: [stranger] });
});

test("a state for another house is refused", async () => {
  const server = fakeServer();
  await assert.rejects(
    moveToCloud(house([]), { fetch: server.fetch, readMedia: media }, newMoveState("other")),
    (e: unknown) => e instanceof StoreError && e.code === "invalid",
  );
  assert.equal(server.calls.length, 0);
});

test("codeForStatus maps HTTP errors to store errors", () => {
  assert.equal(codeForStatus(401), "forbidden");
  assert.equal(codeForStatus(403), "forbidden");
  assert.equal(codeForStatus(404), "not_found");
  assert.equal(codeForStatus(413), "too_large");
  assert.equal(codeForStatus(400), "invalid");
  assert.equal(codeForStatus(500), "offline");
  assert.equal(codeForStatus(503), "offline");
});

test("the cloud store maps a missing house to null and remembers the member", async () => {
  const server = fakeServer();
  const store = createCloudStore({ fetch: server.fetch, uuid: () => HOUSE_ID });
  assert.equal(await store.getHouse(HOUSE_ID), null);
  await store.createHouse({ title: "T", locale: "en", ownerName: "Mona", plan: PLAN, source: "manual" });
  assert.equal(await store.currentMemberId(HOUSE_ID), OWNER_ID);
  assert.equal(await store.mediaUrl(HOUSE_ID, `${HOUSE_ID}/abc`), `/api/media/${HOUSE_ID}/abc`);
  await assert.rejects(store.mediaUrl(HOUSE_ID, "other/abc"), (e: unknown) => e instanceof StoreError);
  await assert.rejects(
    store.addPin(HOUSE_ID, { ...pin(1, "photo") }, new Blob([new Uint8Array(4 * 1024 * 1024 + 1)])),
    (e: unknown) => e instanceof StoreError && e.code === "too_large",
  );
});

test("a file that cannot be read right now (not confirmed gone) stops the move instead of sending words", async () => {
  const server = fakeServer();
  const local = house([pin(0), pin(1, "photo"), pin(2)]);
  const state = newMoveState(HOUSE_ID);
  const offline = async () => { throw new StoreError("offline", "IndexedDB is blocked by another tab."); };
  await assert.rejects(
    moveToCloud(local, { fetch: server.fetch, readMedia: offline }, state),
    (e: unknown) => e instanceof StoreError && e.code === "offline",
  );
  // Only the text pin before it went; the photo was not sent as words.
  assert.deepEqual(state.pinsDone, [pin(0).id]);
  assert.equal(server.pins.has(pin(1).id), false);
  assert.equal(state.fileMissing, undefined);

  // Any other error (not a StoreError) also stops it, as offline.
  await assert.rejects(
    moveToCloud(local, { fetch: server.fetch, readMedia: async () => { throw new TypeError("boom"); } }, state),
    (e: unknown) => e instanceof StoreError && e.code === "offline",
  );
  assert.deepEqual(state.pinsDone, [pin(0).id]);

  // Once storage is back, the retry carries on and sends the real file.
  const { textOnly, fileRefused } = await moveToCloud(local, { fetch: server.fetch, readMedia: media }, state);
  assert.deepEqual(textOnly, []);
  assert.deepEqual(fileRefused, []);
  assert.ok((server.pins.get(pin(1).id) as { file?: Blob }).file instanceof Blob);
});

test("a confirmed-missing file goes as words, and a resumed move still reports it", async () => {
  const server = fakeServer({ failAt: 4 });
  const local = house([pin(1, "photo"), pin(2)]);
  const state = newMoveState(HOUSE_ID);
  // Calls: create, version, photo (as words), then the text pin fails.
  await assert.rejects(moveToCloud(local, { fetch: server.fetch, readMedia: async () => null }, state));
  assert.deepEqual(state.fileMissing, [pin(1).id]);
  const { textOnly, fileRefused } = await moveToCloud(local, { fetch: server.fetch, readMedia: async () => null }, state);
  assert.deepEqual(textOnly, [pin(1).id]);
  assert.deepEqual(fileRefused, []);
});

test("a file the server refused is reported in fileRefused, so the local copy is kept, also on a resumed run", async () => {
  const server = fakeServer({ refuseFiles: true });
  const local = house([pin(1, "photo")]);
  const state = newMoveState(HOUSE_ID);
  const first = await moveToCloud(local, { fetch: server.fetch, readMedia: media }, state);
  assert.deepEqual(first.fileRefused, [pin(1).id]);
  const second = await moveToCloud(local, { fetch: server.fetch, readMedia: media }, state);
  assert.deepEqual(second.fileRefused, [pin(1).id]);
});

test("every move request carries a timeout signal, and a request that hangs fails the move as offline", async () => {
  const signals: (AbortSignal | null | undefined)[] = [];
  const server = fakeServer();
  const watching = async (url: string, init: RequestInit = {}) => {
    signals.push(init.signal);
    return server.fetch(url, init);
  };
  await moveToCloud(house([pin(0), pin(1, "photo")]), { fetch: watching, readMedia: media });
  assert.ok(signals.length >= 4);
  assert.ok(signals.every((s) => s instanceof AbortSignal));

  // A server that never answers: the move gives up after the timeout.
  const hanging = (_url: string, init: RequestInit = {}) => new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });
  const state = newMoveState(HOUSE_ID);
  // Node does not hold the process open for a timeout signal's own timer.
  const keepAlive = setTimeout(() => undefined, 1000);
  await assert.rejects(
    moveToCloud(house([pin(0)]), { fetch: hanging, readMedia: media, timeoutMs: 20 }, state),
    (e: unknown) => e instanceof StoreError && e.code === "offline",
  );
  clearTimeout(keepAlive);
  assert.equal(state.created, false);
});
