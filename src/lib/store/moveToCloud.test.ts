import { test } from "node:test";
import assert from "node:assert/strict";
import type { House, Pin, Plan } from "../plan/types.ts";
import { codeForStatus, createCloudStore } from "./cloudStore.ts";
import { movablePinCount, moveToCloud, newMoveState, verifyMove } from "./moveToCloud.ts";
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

/** A fake server: records calls, keeps pins by id (insert if absent), and can fail one call. */
function fakeServer(opts: { failAt?: number; failStatus?: number } = {}) {
  const calls: Call[] = [];
  const pins = new Map<string, unknown>();
  let created = false;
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
      const status = created ? 200 : 201;
      created = true;
      return Response.json({ house: house([]), memberId: OWNER_ID }, { status });
    }
    if (method === "PUT" && url.endsWith("/version")) return Response.json({ version: {} });
    if (method === "POST" && url.endsWith("/pins")) {
      const p = (body as { pin?: { id: string }; id?: string });
      const id = p.pin?.id ?? p.id ?? "";
      const status = pins.has(id) ? 200 : 201;
      pins.set(id, body);
      return Response.json({ pin: { id } }, { status });
    }
    if (method === "GET" && url.includes("/api/houses/")) {
      if (!created) return Response.json({ error: "missing" }, { status: 404 });
      return Response.json({
        house: { ...house([...pins.keys()].map((id) => ({ ...pin(0), id }))) }, memberId: OWNER_ID,
      });
    }
    return Response.json({ error: "no route" }, { status: 404 });
  };
  return { fetch, calls, pins };
}

const media = async (_house: string, key: string) =>
  new Blob([`bytes of ${key}`], { type: key.endsWith("1") ? "image/jpeg" : "audio/mp4" });

test("moveToCloud replays create, version, then each pin, with the local ids", async () => {
  const server = fakeServer();
  const local = house([pin(0), pin(1, "photo"), pin(2, "voice")]);
  const { cloudId, state } = await moveToCloud(local, { fetch: server.fetch, readMedia: media });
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
  assert.deepEqual(state, { houseId: HOUSE_ID, created: true, versionSaved: true, pinsDone: [pin(0).id, pin(1).id, pin(2).id] });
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

test("a pin whose file is gone from this browser is skipped, not fatal", async () => {
  const server = fakeServer();
  const local = house([pin(0), pin(1, "photo")]);
  const { state } = await moveToCloud(local, { fetch: server.fetch, readMedia: async () => null });
  assert.equal(server.pins.size, 1);
  assert.equal(state.pinsDone.length, 2);
  assert.equal(movablePinCount(local, () => false), 1);
});

test("verifyMove reads the house back and compares the pin count", async () => {
  const server = fakeServer();
  const local = house([pin(0), pin(1, "photo")]);
  assert.equal(await verifyMove(HOUSE_ID, 2, { fetch: server.fetch }), false);
  await moveToCloud(local, { fetch: server.fetch, readMedia: media });
  assert.equal(await verifyMove(HOUSE_ID, movablePinCount(local), { fetch: server.fetch }), true);
  assert.equal(await verifyMove(HOUSE_ID, 3, { fetch: server.fetch }), false);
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
