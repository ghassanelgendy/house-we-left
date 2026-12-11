import { test } from "node:test";
import assert from "node:assert/strict";
import type { NewPin, Plan } from "../plan/types.ts";
import { createIndexedDbBlobStore, createMemoryBlobStore } from "./blobs.ts";
import type { BlobStore } from "./blobs.ts";
import { getStore } from "./index.ts";
import { INDEX_KEY, createLocalStore, houseKey, listUnreadable } from "./localStore.ts";
import type { LocalStorageLike } from "./localStore.ts";
import { MAX_MEDIA_BYTES, StoreError } from "./types.ts";
import type { HouseStore, StoreErrorCode } from "./types.ts";

/** First bytes of real files: the store checks them against the type, as the server does. */
const PNG_HEAD = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_HEAD = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const WEBM_HEAD = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);
const MP4_HEAD = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]);
function sized(head: Uint8Array, size: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size);
  bytes.set(head);
  return bytes;
}

interface MemoryStorage extends LocalStorageLike {
  data: Map<string, string>;
  /** When set, a write that would take the total past this many characters fails. */
  quota: number | null;
}

function memoryStorage(): MemoryStorage {
  const data = new Map<string, string>();
  const self: MemoryStorage = {
    data,
    quota: null,
    getItem: (key) => data.get(key) ?? null,
    setItem(key, value) {
      let total = value.length;
      for (const [k, v] of data) if (k !== key) total += v.length;
      if (self.quota !== null && total > self.quota) {
        const error = new Error("The quota has been exceeded.");
        error.name = "QuotaExceededError";
        throw error;
      }
      data.set(key, value);
    },
    removeItem: (key) => void data.delete(key),
  };
  return self;
}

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

interface Kit {
  storage: MemoryStorage;
  blobs: BlobStore;
  store: HouseStore;
  /** A second store over the same storage, as after a page reload. */
  reload(): HouseStore;
  urls: Blob[];
}

function kit(): Kit {
  const storage = memoryStorage();
  const blobs = createMemoryBlobStore();
  const urls: Blob[] = [];
  let n = 0;
  let tick = 0;
  const make = () => createLocalStore({
    storage,
    blobs,
    uuid: () => `id-${++n}`,
    now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)),
    objectUrl: (blob) => `blob:test/${urls.push(blob)}`,
  });
  return { storage, blobs, store: make(), reload: make, urls };
}

async function newHouse(store: HouseStore, title = "Teta's house") {
  return store.createHouse({ title, locale: "ar", ownerName: "Karim", plan: PLAN, source: "wizard" });
}

function textPin(memberId: string, over: Partial<NewPin> = {}): NewPin {
  return {
    roomKey: "kitchen-bbbb", u: 0.25, v: 0.75, memberId, kind: "text",
    text: "The smell of molokhia", consent: false, ...over,
  };
}

async function rejects(p: Promise<unknown>, code: StoreErrorCode, message?: RegExp): Promise<void> {
  await assert.rejects(p, (e: unknown) => {
    assert.ok(e instanceof StoreError, `expected a StoreError, got ${String(e)}`);
    assert.equal(e.code, code);
    if (message) assert.match(e.message, message);
    return true;
  });
}

test("the store is local and writable", () => {
  const { store } = kit();
  assert.equal(store.mode, "local");
  assert.equal(store.readOnly, false);
});

test("createHouse makes one owner and their first version", async () => {
  const { store, storage } = kit();
  const house = await newHouse(store, "  Teta's house  ");
  assert.equal(house.title, "Teta's house");
  assert.equal(house.locale, "ar");
  assert.deepEqual(house.members, [{ id: house.members[0].id, displayName: "Karim", role: "owner" }]);
  assert.equal(house.versions.length, 1);
  assert.equal(house.versions[0].memberId, house.members[0].id);
  assert.equal(house.versions[0].source, "wizard");
  assert.deepEqual(house.versions[0].plan, PLAN);
  assert.notEqual(house.versions[0].plan, PLAN);
  assert.deepEqual(house.pins, []);
  assert.equal(house.createdAt, "2026-01-01T00:00:00.000Z");
  assert.equal(new Set([house.id, house.members[0].id, house.versions[0].id]).size, 3);
  assert.equal(await store.currentMemberId(house.id), house.members[0].id);

  assert.deepEqual(JSON.parse(storage.data.get(INDEX_KEY)!), [house.id]);
  assert.deepEqual(JSON.parse(storage.data.get(houseKey(house.id))!), { v: 1, house });
  assert.equal(houseKey("x"), "hwl.house.x");
  assert.equal(INDEX_KEY, "hwl.houses");
});

test("the default ids are UUIDs", async () => {
  const store = createLocalStore({ storage: memoryStorage(), blobs: createMemoryBlobStore() });
  const house = await newHouse(store);
  assert.match(house.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("createHouse refuses a plan that is not valid, with the validator's first message", async () => {
  const { store, storage } = kit();
  const overlapping: Plan = {
    rooms: [PLAN.rooms[0], { ...PLAN.rooms[1], x: 2 }],
    openings: [PLAN.openings[0]],
  };
  await rejects(newHouse(store).then(() => store.createHouse({
    title: "x", locale: "en", ownerName: "y", plan: overlapping, source: "manual",
  })), "invalid", /overlap/);
  assert.equal(JSON.parse(storage.data.get(INDEX_KEY)!).length, 1);
});

test("round trip: create, save a version, add a text pin and a voice pin, reload", async () => {
  const { store, reload, blobs, urls } = kit();
  const created = await newHouse(store);
  const memberId = created.members[0].id;

  const edited: Plan = structuredClone(PLAN);
  edited.rooms[1].w = 6;
  const version = await store.saveVersion(created.id, edited, "manual");
  assert.equal(version.id, created.versions[0].id);
  assert.equal(version.memberId, memberId);
  assert.equal(version.source, "manual");
  assert.deepEqual(version.plan, edited);

  const text = await store.addPin(created.id, textPin(memberId));
  assert.equal(text.kind, "text");
  assert.equal(text.mediaKey, undefined);

  const recording = new Blob([WEBM_HEAD, "la la la"], { type: "audio/webm" });
  const voice = await store.addPin(
    created.id,
    textPin(memberId, { kind: "voice", text: "Teta singing", consent: true, durationSec: 12 }),
    recording,
  );
  assert.ok(voice.mediaKey?.startsWith(`${created.id}/`));
  assert.equal(voice.mediaType, "audio/webm");
  assert.equal(voice.durationSec, 12);
  assert.deepEqual(await blobs.keys(`${created.id}/`), [voice.mediaKey]);

  const fresh = reload();
  const before = await store.getHouse(created.id);
  const after = await fresh.getHouse(created.id);
  assert.ok(after);
  assert.deepEqual(after, before);
  assert.equal(after.versions.length, 1);
  assert.deepEqual(after.versions[0], version);
  assert.deepEqual(after.pins, [text, voice]);
  assert.ok(after.updatedAt > after.createdAt);
  assert.equal(await fresh.currentMemberId(created.id), memberId);

  const url = await fresh.mediaUrl(created.id, voice.mediaKey!);
  assert.equal(url, "blob:test/1");
  assert.ok((await urls[0].text()).endsWith("la la la"));
  // Asking again gives the same URL instead of a second copy.
  assert.equal(await fresh.mediaUrl(created.id, voice.mediaKey!), url);

  assert.deepEqual(await fresh.listHouses(), [{
    id: created.id, title: "Teta's house", roomCount: 2, memberCount: 1, updatedAt: after.updatedAt,
  }]);
});

test("listHouses shows the house changed last first", async () => {
  const { store } = kit();
  const a = await newHouse(store, "A");
  const b = await newHouse(store, "B");
  assert.deepEqual((await store.listHouses()).map((h) => h.title), ["B", "A"]);
  await store.renameHouse(a.id, `  ${"x".repeat(80)}  `);
  const listed = await store.listHouses();
  assert.deepEqual(listed.map((h) => h.id), [a.id, b.id]);
  assert.equal(listed[0].title, "x".repeat(80));
});

test("a house that does not exist: null to read, not_found to change", async () => {
  const { store } = kit();
  assert.equal(await store.getHouse("nope"), null);
  assert.equal(await store.currentMemberId("nope"), null);
  assert.deepEqual(await store.listHouses(), []);
  await rejects(store.renameHouse("nope", "x"), "not_found");
  await rejects(store.saveVersion("nope", PLAN, "manual"), "not_found");
  await rejects(store.addPin("nope", textPin("m")), "not_found");
  await rejects(store.deletePin("nope", "p"), "not_found");
  await rejects(store.mediaUrl("nope", "nope/1"), "not_found");
  await store.deleteHouse("nope");
});

test("saveVersion refuses a plan that is not valid and keeps the old one", async () => {
  const { store } = kit();
  const house = await newHouse(store);
  const noEntrance: Plan = { rooms: PLAN.rooms, openings: [] };
  await rejects(store.saveVersion(house.id, noEntrance, "manual"), "invalid", /exactly one entrance/);
  assert.deepEqual((await store.getHouse(house.id))?.versions[0].plan, PLAN);
});

test("addPin checks position, text, author and that kind and media fit", async () => {
  const { store, blobs } = kit();
  const house = await newHouse(store);
  const me = house.members[0].id;
  const sound = new Blob([WEBM_HEAD, "x"], { type: "audio/webm" });
  const picture = new Blob([JPEG_HEAD, "x"], { type: "image/jpeg" });
  const add = (over: Partial<NewPin>, media?: Blob) => store.addPin(house.id, textPin(me, over), media);

  await rejects(add({ u: 1.2 }), "invalid");
  await rejects(add({ v: -0.1 }), "invalid");
  await rejects(add({ u: Number.NaN }), "invalid");
  await rejects(add({ roomKey: "" }), "invalid");
  await rejects(add({ memberId: "stranger" }), "invalid");
  await rejects(add({ text: "x".repeat(1001) }), "invalid");
  await rejects(add({ text: "   " }), "invalid");
  await rejects(add({}, picture), "invalid");
  await rejects(add({ kind: "photo" }), "invalid");
  await rejects(add({ kind: "photo" }, sound), "invalid");
  await rejects(add({ kind: "voice", consent: true }), "invalid");
  await rejects(add({ kind: "voice", consent: true }, picture), "invalid");
  await rejects(add({ kind: "voice", consent: false }, sound), "invalid", /agreement/);
  await rejects(add({ kind: "voice", consent: true, durationSec: 301 }, sound), "invalid");
  await rejects(add({ kind: "voice", consent: true, durationSec: -1 }, sound), "invalid");
  assert.deepEqual((await store.getHouse(house.id))?.pins, []);
  assert.deepEqual(await blobs.keys(""), []);

  // The limits themselves are allowed.
  await add({ u: 0, v: 1, text: "x".repeat(1000) });
  const photo = await add({ kind: "photo", text: "" }, picture);
  assert.equal(photo.mediaType, "image/jpeg");
  assert.equal(photo.durationSec, undefined);
  // A blob with no type of its own takes the type the caller states.
  const untyped = await add({ kind: "voice", consent: true, mediaType: "audio/mp4" }, new Blob([MP4_HEAD]));
  assert.equal(untyped.mediaType, "audio/mp4");
});

test("addPin keeps only the types and contents the server accepts", async () => {
  const { store, blobs } = kit();
  const house = await newHouse(store);
  const me = house.members[0].id;
  const add = (over: Partial<NewPin>, media?: Blob) => store.addPin(house.id, textPin(me, over), media);
  const xhtml = '<html xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></html>';
  await rejects(add({ kind: "voice", consent: true }, new Blob([xhtml], { type: "audio/x+xml" })), "invalid");
  await rejects(add({ kind: "photo" }, new Blob([xhtml], { type: "image/svg+xml" })), "invalid");
  // The right type with the wrong contents: a JPEG labelled audio/mp4.
  await rejects(add({ kind: "voice", consent: true }, new Blob([JPEG_HEAD, "x"], { type: "audio/mp4" })), "invalid");
  assert.deepEqual(await blobs.keys(""), []);
});

test("addPin refuses media over the size limit", async () => {
  const { store, blobs } = kit();
  const house = await newHouse(store);
  const me = house.members[0].id;
  const big = new Blob([sized(PNG_HEAD, MAX_MEDIA_BYTES + 1)], { type: "image/png" });
  await rejects(store.addPin(house.id, textPin(me, { kind: "photo" }), big), "too_large");
  const fits = new Blob([sized(PNG_HEAD, MAX_MEDIA_BYTES)], { type: "image/png" });
  await store.addPin(house.id, textPin(me, { kind: "photo" }), fits);
  assert.equal((await blobs.keys(`${house.id}/`)).length, 1);
});

test("deletePin removes the pin and its blob", async () => {
  const { store, blobs } = kit();
  const house = await newHouse(store);
  const me = house.members[0].id;
  const keep = await store.addPin(house.id, textPin(me));
  const photo = await store.addPin(
    house.id, textPin(me, { kind: "photo" }), new Blob([PNG_HEAD, "x"], { type: "image/png" }),
  );
  await store.mediaUrl(house.id, photo.mediaKey!);
  await store.deletePin(house.id, photo.id);
  assert.deepEqual((await store.getHouse(house.id))?.pins, [keep]);
  assert.deepEqual(await blobs.keys(""), []);
  await rejects(store.mediaUrl(house.id, photo.mediaKey!), "not_found");
  await rejects(store.deletePin(house.id, photo.id), "not_found");
});

test("mediaUrl never serves another house's media", async () => {
  const { store } = kit();
  const a = await newHouse(store, "A");
  const b = await newHouse(store, "B");
  const pin = await store.addPin(
    a.id, textPin(a.members[0].id, { kind: "photo" }), new Blob([PNG_HEAD, "x"], { type: "image/png" }),
  );
  await rejects(store.mediaUrl(b.id, pin.mediaKey!), "not_found");
  await rejects(store.mediaUrl(a.id, `${a.id}/unknown`), "not_found");
  assert.match(await store.mediaUrl(a.id, pin.mediaKey!), /^blob:test\//);
});

test("deleteHouse removes the record, the index entry and every blob of that house only", async () => {
  const { store, storage, blobs } = kit();
  const a = await newHouse(store, "A");
  const b = await newHouse(store, "B");
  const png = () => new Blob([PNG_HEAD, "x"], { type: "image/png" });
  await store.addPin(a.id, textPin(a.members[0].id, { kind: "photo" }), png());
  await store.addPin(a.id, textPin(a.members[0].id, { kind: "photo" }), png());
  const kept = await store.addPin(b.id, textPin(b.members[0].id, { kind: "photo" }), png());

  await store.deleteHouse(a.id);
  assert.equal(storage.data.has(houseKey(a.id)), false);
  assert.deepEqual(JSON.parse(storage.data.get(INDEX_KEY)!), [b.id]);
  assert.deepEqual(await blobs.keys(""), [kept.mediaKey]);
  assert.equal(await store.getHouse(a.id), null);
  assert.deepEqual((await store.listHouses()).map((h) => h.id), [b.id]);
});

test("a corrupt record: getHouse throws invalid, the list skips it, listUnreadable names it, deleteHouse removes it", async () => {
  const { store, storage, blobs } = kit();
  const good = await newHouse(store, "Good");
  const ids: string[] = [];
  const damage: ((raw: string) => string)[] = [
    () => "{not json",
    () => JSON.stringify({ v: 2, house: {} }),
    () => "null",
    (raw) => raw.replace('"members":[{', '"members":[{"oops":1},{'),
    (raw) => raw.replace('"x":4', '"x":2'),
    (raw) => raw.replace('"pins":[]', '"pins":[{"id":"p","roomKey":"k","u":3,"v":0}]'),
    (raw) => raw.replace('"versions":[', '"versions":7,"old":['),
    (raw) => raw.replace(/"id":"id-\d+","title"/, '"id":"someone-else","title"'),
  ];
  for (const change of damage) {
    const house = await newHouse(store, "Bad");
    const raw = storage.data.get(houseKey(house.id))!;
    const changed = change(raw);
    assert.notEqual(changed, raw);
    storage.data.set(houseKey(house.id), changed);
    ids.push(house.id);
  }
  // In the list but with no record at all.
  storage.data.set(INDEX_KEY, JSON.stringify([...JSON.parse(storage.data.get(INDEX_KEY)!), "ghost"]));
  await blobs.put(`${ids[0]}/left-over`, new Blob(["x"]));

  for (const id of ids) {
    await rejects(store.getHouse(id), "invalid");
    await rejects(store.saveVersion(id, PLAN, "manual"), "invalid");
  }
  assert.equal(await store.getHouse("ghost"), null);
  assert.deepEqual((await store.listHouses()).map((h) => h.id), [good.id]);
  assert.deepEqual(listUnreadable(storage), [...ids, "ghost"]);

  for (const id of [...ids, "ghost"]) await store.deleteHouse(id);
  assert.deepEqual(listUnreadable(storage), []);
  assert.deepEqual(JSON.parse(storage.data.get(INDEX_KEY)!), [good.id]);
  assert.deepEqual(await blobs.keys(""), []);
  assert.deepEqual(await store.getHouse(good.id), good);
});

test("a damaged house list reads as empty instead of throwing", async () => {
  const { store, storage } = kit();
  await newHouse(store);
  for (const raw of ["{oops", '{"a":1}', "7"]) {
    storage.data.set(INDEX_KEY, raw);
    assert.deepEqual(await store.listHouses(), []);
    assert.deepEqual(listUnreadable(storage), []);
  }
});

test("a full storage surfaces as too_large and leaves things as they were", async () => {
  const { store, storage, blobs } = kit();
  const house = await newHouse(store);
  const me = house.members[0].id;
  const before = new Map(storage.data);
  storage.quota = [...storage.data.values()].reduce((n, v) => n + v.length, 0) + 20;

  await rejects(store.addPin(house.id, textPin(me, { text: "x".repeat(500) })), "too_large");
  await rejects(
    store.addPin(house.id, textPin(me, { kind: "photo", text: "y".repeat(500) }), new Blob([PNG_HEAD, "x"], { type: "image/png" })),
    "too_large",
  );
  await rejects(newHouse(store, "Second"), "too_large");
  assert.deepEqual(storage.data, before);
  // The photo that could not be recorded is not left behind.
  assert.deepEqual(await blobs.keys(""), []);

  storage.quota = null;
  await store.addPin(house.id, textPin(me));
  assert.equal((await store.getHouse(house.id))?.pins.length, 1);
});

test("createHouse does not leave a record behind when only the list cannot be written", async () => {
  const { store, storage } = kit();
  const setItem = storage.setItem;
  storage.setItem = (key, value) => {
    if (key === INDEX_KEY) {
      const error = new Error("full");
      error.name = "QuotaExceededError";
      throw error;
    }
    setItem(key, value);
  };
  await rejects(newHouse(store), "too_large");
  assert.equal(storage.data.size, 0);
});

test("storage that cannot be used at all surfaces as offline", async () => {
  const blocked: LocalStorageLike = {
    getItem() {
      throw new Error("SecurityError");
    },
    setItem() {
      throw new Error("SecurityError");
    },
    removeItem() {
      throw new Error("SecurityError");
    },
  };
  const store = createLocalStore({ storage: blocked, blobs: createMemoryBlobStore() });
  await rejects(store.listHouses(), "offline");
  await rejects(store.getHouse("x"), "offline");
  await rejects(newHouse(store), "offline");
});

test("memory blob store: put, get, keys by prefix, delete", async () => {
  const blobs = createMemoryBlobStore();
  await blobs.put("a/1", new Blob(["one"]));
  await blobs.put("a/2", new Blob(["two"]));
  await blobs.put("ab/1", new Blob(["three"]));
  assert.equal(await (await blobs.get("a/2"))?.text(), "two");
  assert.equal(await blobs.get("a/3"), null);
  assert.deepEqual((await blobs.keys("a/")).sort(), ["a/1", "a/2"]);
  await blobs.delete("a/1");
  await blobs.delete("a/1");
  assert.deepEqual(await blobs.keys("a/"), ["a/2"]);
});

test("the IndexedDB blob store rejects with offline where there is no IndexedDB", async () => {
  const blobs = createIndexedDbBlobStore("hwl-test");
  await rejects(blobs.put("k", new Blob(["x"])), "offline");
  await rejects(blobs.get("k"), "offline");
  await rejects(blobs.delete("k"), "offline");
  await rejects(blobs.keys(""), "offline");
});

test("getStore: local is offline on the server, demo still works, cloud is not there yet", () => {
  const code = (mode: "local" | "cloud") => {
    try {
      getStore(mode);
    } catch (e) {
      return e instanceof StoreError ? e.code : "not a StoreError";
    }
    return "no error";
  };
  assert.equal(code("local"), "offline");
  assert.equal(code("cloud"), "invalid");
  assert.equal(getStore("demo").mode, "demo");
  assert.equal(getStore("demo"), getStore("demo"));
});

test("titles and names follow the server's rules: trimmed, inner spaces collapsed, 1 to the limit", async () => {
  const { store } = kit();
  const house = await store.createHouse({
    title: "  Teta's \t  house ", locale: "en", ownerName: " Mona   Saleh ", plan: PLAN, source: "wizard",
  });
  assert.equal(house.title, "Teta's house");
  assert.equal(house.members[0]?.displayName, "Mona Saleh");
  await store.renameHouse(house.id, "  بيت   تيتا ");
  assert.equal((await store.getHouse(house.id))?.title, "بيت تيتا");

  const invalid = (e: unknown) => e instanceof StoreError && e.code === "invalid";
  await assert.rejects(store.renameHouse(house.id, "   "), invalid);
  await assert.rejects(store.renameHouse(house.id, "x".repeat(81)), invalid);
  // Counted in characters, not in UTF-16 units: 80 emoji-free astral letters fit.
  await store.renameHouse(house.id, "𝔸".repeat(80));
  await assert.rejects(
    store.createHouse({ title: "", locale: "en", ownerName: "Mona", plan: PLAN, source: "wizard" }), invalid,
  );
  await assert.rejects(
    store.createHouse({ title: "A", locale: "en", ownerName: "y".repeat(61), plan: PLAN, source: "wizard" }), invalid,
  );
  assert.equal((await store.getHouse(house.id))?.title, "𝔸".repeat(80));
});

test("an empty file is refused, as on the server", async () => {
  const { store } = kit();
  const house = await newHouse(store);
  const memberId = house.members[0]?.id ?? "";
  const pin: NewPin = {
    roomKey: "hall-aaaa", u: 0.5, v: 0.5, memberId, kind: "photo", text: "", consent: false, mediaType: "image/png",
  };
  await assert.rejects(
    store.addPin(house.id, pin, new Blob([], { type: "image/png" })),
    (e: unknown) => e instanceof StoreError && e.code === "invalid",
  );
  assert.equal((await store.getHouse(house.id))?.pins.length, 0);
});

test("addPin with a given id keeps that id, and the same id again returns the kept pin", async () => {
  const { store, blobs } = kit();
  const house = await newHouse(store);
  const me = house.members[0].id;
  const id = "77777777-7777-4777-8777-777777777777";
  const png = () => new Blob([PNG_HEAD, "x"], { type: "image/png" });
  const first = await store.addPin(house.id, textPin(me, { kind: "photo", id }), png());
  assert.equal(first.id, id);
  const again = await store.addPin(house.id, textPin(me, { kind: "photo", id }), png());
  assert.deepEqual(again, first);
  const after = await store.getHouse(house.id);
  assert.equal(after?.pins.length, 1);
  assert.deepEqual(await blobs.keys(`${house.id}/`), [first.mediaKey]);
});

test("addPin writes onto a fresh copy: a rename made while the file was stored is kept", async () => {
  const storage = memoryStorage();
  const inner = createMemoryBlobStore();
  const box: { store?: HouseStore } = {};
  let houseId = "";
  // The rename lands while the blob is being stored (between addPin's read and its write).
  const blobs: BlobStore = {
    ...inner,
    async put(key, blob) {
      await inner.put(key, blob);
      await box.store?.renameHouse(houseId, "Renamed meanwhile");
    },
  };
  const store = createLocalStore({ storage, blobs });
  box.store = store;
  const house = await newHouse(store);
  houseId = house.id;
  await store.addPin(house.id, textPin(house.members[0].id, { kind: "photo" }), new Blob([PNG_HEAD, "x"], { type: "image/png" }));
  const after = await store.getHouse(house.id);
  assert.equal(after?.title, "Renamed meanwhile");
  assert.equal(after?.pins.length, 1);
});

test("deleteHouse leaves the house in place when the file store cannot list its files", async () => {
  const { storage, blobs: inner } = kit();
  const blobs: BlobStore = { ...inner, keys: async () => { throw new StoreError("offline", "blocked"); } };
  const store = createLocalStore({ storage, blobs });
  const house = await newHouse(store);
  await rejects(store.deleteHouse(house.id), "offline");
  assert.ok(await store.getHouse(house.id));
  assert.deepEqual((await store.listHouses()).map((h) => h.id), [house.id]);
});
