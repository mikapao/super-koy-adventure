import test from "node:test";
import assert from "node:assert/strict";
import { createProgress, loadCheckpoint, saveCheckpoint, STORAGE_KEY } from "../src/logic/progress.js";

function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  const log = [];
  return { map, log, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { log.push(k); map.set(k, v); } };
}
const raw = (cp) => fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], checkpoint: cp }) });

test("round trip with gems", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  assert.equal(saveCheckpoint(p, "forest", 1, [3, 4, 7], 70), true);
  const want = { stage: "forest", index: 1, gems: [3, 4, 7], gemTotal: 70 };
  assert.deepEqual(loadCheckpoint(p), want);
  assert.deepEqual(loadCheckpoint(createProgress(s)), want);
  assert.deepEqual(JSON.parse(s.map.get(STORAGE_KEY)).checkpoint, want);
});

test("old save shape loads with no gems", () => {
  const p = createProgress(raw({ stage: "forest", index: 2 }));
  assert.deepEqual(loadCheckpoint(p), { stage: "forest", index: 2 });
});

test("bad gem data is ignored, checkpoint kept, never throws", () => {
  const bads = [[1, 1], [-1], [70], [1.5], ["2"], "x", {}, [], null, [NaN]];
  for (const g of bads) {
    const p = createProgress(raw({ stage: "forest", index: 2, gems: g, gemTotal: 70 }));
    assert.deepEqual(loadCheckpoint(p), { stage: "forest", index: 2 }, JSON.stringify(g));
  }
  for (const t of [undefined, "70", 0, -3, 1.5]) {
    const p = createProgress(raw({ stage: "forest", index: 2, gems: [1], gemTotal: t }));
    assert.deepEqual(loadCheckpoint(p), { stage: "forest", index: 2 });
  }
});

test("unsorted saved gems load sorted", () => {
  const p = createProgress(raw({ stage: "forest", index: 0, gems: [5, 2], gemTotal: 10 }));
  assert.deepEqual(loadCheckpoint(p).gems, [2, 5]);
});

test("gemTotal is kept so main can ignore a mismatch", () => {
  const p = createProgress(raw({ stage: "forest", index: 0, gems: [5], gemTotal: 60 }));
  assert.equal(loadCheckpoint(p).gemTotal, 60);
});

test("same checkpoint: more gems writes, same or fewer does not", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  saveCheckpoint(p, "forest", 1, [1, 2], 70);
  assert.equal(s.log.length, 1);
  saveCheckpoint(p, "forest", 1, [1, 2], 70);
  assert.equal(s.log.length, 1);
  saveCheckpoint(p, "forest", 1, [1, 2, 9], 70);
  assert.equal(s.log.length, 2);
  assert.deepEqual(loadCheckpoint(p).gems, [1, 2, 9]);
  saveCheckpoint(p, "forest", 1, [], 70);
  assert.equal(s.log.length, 2);
});

test("a new checkpoint always writes", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  saveCheckpoint(p, "forest", 1, [1, 2], 70);
  saveCheckpoint(p, "forest", 2, [], 70);
  assert.equal(s.log.length, 2);
  assert.deepEqual(loadCheckpoint(p), { stage: "forest", index: 2 });
});
