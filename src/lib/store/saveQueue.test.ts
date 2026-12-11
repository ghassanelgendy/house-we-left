import { test } from "node:test";
import assert from "node:assert/strict";
import { createSaveQueue } from "./saveQueue.ts";
import type { QueueStatus } from "./saveQueue.ts";

/** A write that waits until the test lets it finish (or fail). */
function controlledWrites() {
  const log: { value: number; keepalive: boolean; done: (ok?: boolean) => void }[] = [];
  let inFlight = 0;
  let most = 0;
  const write = (value: number, opts: { keepalive: boolean }) => new Promise<void>((resolve, reject) => {
    inFlight += 1;
    most = Math.max(most, inFlight);
    log.push({
      value, keepalive: opts.keepalive,
      done: (ok = true) => {
        inFlight -= 1;
        if (ok) resolve();
        else reject(new Error("offline"));
      },
    });
  });
  return { log, write, most: () => most };
}

const tick = () => new Promise((r) => setImmediate(r));

test("one write at a time: a value set while writing waits, then the newest is written", async () => {
  const w = controlledWrites();
  const statuses: QueueStatus[] = [];
  const q = createSaveQueue<number>({ write: w.write, onStatus: (s) => statuses.push(s) });
  q.set(1);
  const first = q.flush();
  await tick();
  assert.equal(w.log.length, 1);
  q.set(2);
  q.set(3);
  const second = q.flush();
  await tick();
  // Still only the first write: nothing overlaps.
  assert.equal(w.log.length, 1);
  assert.equal(q.status(), "saving");
  w.log[0].done();
  await tick();
  assert.deepEqual(w.log.map((l) => l.value), [1, 3]);
  assert.equal(q.status(), "saving");
  w.log[1].done();
  await Promise.all([first, second]);
  assert.equal(q.status(), "saved");
  assert.equal(q.busy(), false);
  assert.equal(w.most(), 1);
  assert.equal(statuses.at(-1), "saved");
});

test("'Saved' only after the newest value is written, never after an older one", async () => {
  const w = controlledWrites();
  const q = createSaveQueue<number>({ write: w.write });
  q.set(1);
  void q.flush();
  await tick();
  q.set(2);
  w.log[0].done();
  await tick();
  // The older write finished, but 2 is on its way: not saved yet.
  assert.notEqual(q.status(), "saved");
  w.log[1].done();
  await tick();
  assert.equal(q.status(), "saved");
});

test("a failed write keeps its value for the next flush, unless a newer one arrived", async () => {
  const w = controlledWrites();
  const errors: unknown[] = [];
  const q = createSaveQueue<number>({ write: w.write, onStatus: (s, e) => { if (s === "error") errors.push(e); } });
  q.set(1);
  const run = q.flush();
  await tick();
  w.log[0].done(false);
  await run;
  assert.equal(q.status(), "error");
  assert.equal(errors.length, 1);
  assert.equal(q.busy(), true);
  const retry = q.flush();
  await tick();
  assert.deepEqual(w.log.map((l) => l.value), [1, 1]);
  w.log[1].done();
  await retry;
  assert.equal(q.status(), "saved");

  q.set(5);
  const again = q.flush();
  await tick();
  q.set(6);
  w.log[2].done(false);
  await again;
  const last = q.flush();
  await tick();
  assert.equal(w.log[3].value, 6);
  w.log[3].done();
  await last;
  assert.equal(q.status(), "saved");
});

test("keepalive goes with the next write; urgent sends the newest at once beside one in flight", async () => {
  const w = controlledWrites();
  const q = createSaveQueue<number>({ write: w.write });
  q.set(1);
  void q.flush({ keepalive: true });
  await tick();
  assert.equal(w.log[0].keepalive, true);
  q.set(2);
  void q.flush({ keepalive: true, urgent: true });
  assert.deepEqual(w.log.map((l) => [l.value, l.keepalive]), [[1, true], [2, true]]);
  w.log[1].done();
  w.log[0].done();
  await tick();
  await tick();
  // 2 was already sent, so nothing is written again.
  assert.equal(w.log.length, 2);
  assert.equal(q.busy(), false);
  assert.equal(q.status(), "saved");
});

test("a flush with nothing waiting does nothing; a value set right after a run ends is still written", async () => {
  const w = controlledWrites();
  const q = createSaveQueue<number>({ write: w.write });
  await q.flush();
  assert.equal(q.writes(), 0);
  q.set(1);
  const run = q.flush();
  await tick();
  w.log[0].done();
  await run;
  q.set(2);
  const next = q.flush();
  await tick();
  assert.equal(w.log.length, 2);
  w.log[1].done();
  await next;
  assert.equal(q.status(), "saved");
});
