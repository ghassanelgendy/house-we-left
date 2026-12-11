import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO_HOUSE_ID, demoHouse, demoMedia } from "../../demo/house.ts";
import { createDemoStore } from "./demoStore.ts";
import { getStore } from "./index.ts";
import { StoreError } from "./types.ts";

function rejectsWith(code: string) {
  return (err: unknown) => err instanceof StoreError && err.code === code;
}

test("the demo store is read-only and has no current member", async () => {
  const store = createDemoStore();
  assert.equal(store.mode, "demo");
  assert.equal(store.readOnly, true);
  assert.equal(await store.currentMemberId(DEMO_HOUSE_ID), null);
});

test("listHouses returns one summary of the demo house", async () => {
  const list = await createDemoStore().listHouses();
  assert.equal(list.length, 1);
  assert.deepEqual(list[0], {
    id: DEMO_HOUSE_ID,
    title: "Teta Aida's house",
    roomCount: 8,
    memberCount: 5,
    updatedAt: demoHouse.updatedAt,
  });
});

test("getHouse serves a deep copy and null for other ids", async () => {
  const store = createDemoStore();
  const house = await store.getHouse(DEMO_HOUSE_ID);
  assert.ok(house);
  assert.deepEqual(house, demoHouse);
  assert.notEqual(house, demoHouse);
  house.title = "changed";
  house.versions[0]!.plan.rooms[0]!.x = 99;
  house.pins.pop();
  const again = await store.getHouse(DEMO_HOUSE_ID);
  assert.deepEqual(again, demoHouse);
  assert.equal(demoHouse.title, "Teta Aida's house");
  assert.equal(await store.getHouse("someone-else"), null);
});

test("mediaUrl resolves ready media and refuses pending or unknown keys", async () => {
  const store = createDemoStore();
  for (const [key, { status }] of Object.entries(demoMedia)) {
    if (status === "ready") {
      assert.equal(await store.mediaUrl(DEMO_HOUSE_ID, key), `/demo/${key}`);
    } else {
      await assert.rejects(store.mediaUrl(DEMO_HOUSE_ID, key), rejectsWith("not_found"));
    }
  }
  await assert.rejects(store.mediaUrl(DEMO_HOUSE_ID, "photos/nope.svg"), rejectsWith("not_found"));
  await assert.rejects(store.mediaUrl(DEMO_HOUSE_ID, "toString"), rejectsWith("not_found"));
  await assert.rejects(
    store.mediaUrl("someone-else", "photos/coffee-pot.svg"), rejectsWith("not_found"),
  );
});

test("every write is refused as read_only", async () => {
  const store = createDemoStore();
  const plan = demoHouse.versions[0]!.plan;
  const pin = {
    roomKey: "kitchen-teta", u: 0.5, v: 0.5, memberId: "mona",
    kind: "text" as const, text: "x", consent: false,
  };
  const writes: (() => Promise<unknown>)[] = [
    () => store.createHouse({ title: "t", locale: "en", ownerName: "o", plan, source: "manual" }),
    () => store.renameHouse(DEMO_HOUSE_ID, "t"),
    () => store.saveVersion(DEMO_HOUSE_ID, plan, "manual"),
    () => store.addPin(DEMO_HOUSE_ID, pin),
    () => store.deletePin(DEMO_HOUSE_ID, "p-mona-kitchen"),
    () => store.deleteHouse(DEMO_HOUSE_ID),
  ];
  for (const write of writes) await assert.rejects(write(), rejectsWith("read_only"));
  assert.deepEqual(await store.getHouse(DEMO_HOUSE_ID), demoHouse);
});

test("getStore caches the demo store and refuses local on the server and cloud for now", () => {
  assert.equal(getStore("demo"), getStore("demo"));
  assert.equal(getStore("demo").mode, "demo");
  assert.throws(() => getStore("local"), rejectsWith("offline"));
  assert.throws(() => getStore("cloud"), rejectsWith("invalid"));
});
