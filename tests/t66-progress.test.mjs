// T66: the saved checkpoint in src/logic/progress.js (Continue) and unlockAll.
// Run: node --test tests/t66-progress.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_KEY, createProgress, completeStage, recordGems, bestGems, unlockAll,
  loadCheckpoint, saveCheckpoint, clearCheckpoint, isUnlocked,
} from "../src/logic/progress.js";

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  const log = [];
  return {
    map, log,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { log.push([k, v]); map.set(k, String(v)); },
  };
}
const throwingStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); } };
const saved = (s) => JSON.parse(s.map.get(STORAGE_KEY));

test("fresh save: no checkpoint", () => {
  assert.equal(loadCheckpoint(createProgress(fakeStorage())), null);
});

test("save then load gives { stage, index }, and a new session reads it back", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  assert.equal(saveCheckpoint(p, "forest", 2), true);
  assert.deepEqual(loadCheckpoint(p), { stage: "forest", index: 2 });
  assert.deepEqual(saved(s), { unlocked: ["forest"], checkpoint: { stage: "forest", index: 2 } });
  assert.deepEqual(loadCheckpoint(createProgress(s)), { stage: "forest", index: 2 });
});

test("only the latest checkpoint is kept", () => {
  const p = createProgress(fakeStorage());
  saveCheckpoint(p, "forest", 4);
  saveCheckpoint(p, "snow", 1);
  assert.deepEqual(loadCheckpoint(p), { stage: "snow", index: 1 });
});

test("saving the same checkpoint again does not write again", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  saveCheckpoint(p, "forest", 0);
  saveCheckpoint(p, "forest", 0);
  assert.equal(s.log.length, 1);
});

test("bad stage or index is ignored", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  for (const [st, i] of [["bogus", 1], ["forest", -1], ["forest", 1.5], ["forest", "2"], ["forest", NaN], [undefined, 0], ["m2a-test", 0]]) {
    assert.equal(saveCheckpoint(p, st, i), false, `${st} ${i}`);
  }
  assert.equal(loadCheckpoint(p), null);
  assert.equal(s.log.length, 0);
});

test("the old save shape (no checkpoint) still loads", () => {
  const s = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest", "snow"], cleared: ["forest"], gems: { forest: 3 } }) });
  const p = createProgress(s);
  assert.deepEqual(p.unlocked, ["forest", "snow"]);
  assert.equal(bestGems(p, "forest"), 3);
  assert.equal(loadCheckpoint(p), null);
});

test("a broken saved checkpoint gives no checkpoint and keeps the rest", () => {
  for (const bad of [null, 5, "x", [1], {}, { stage: "forest" }, { stage: "forest", index: -2 }, { stage: "nope", index: 1 }, { stage: "forest", index: "1" }]) {
    const s = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest", "snow"], checkpoint: bad }) });
    const p = createProgress(s);
    assert.equal(loadCheckpoint(p), null, JSON.stringify(bad));
    assert.deepEqual(p.unlocked, ["forest", "snow"]);
  }
});

test("corrupt storage text gives no checkpoint and never throws", () => {
  const p = createProgress(fakeStorage({ [STORAGE_KEY]: "{checkpoint:" }));
  assert.equal(loadCheckpoint(p), null);
});

test("throwing or missing storage: save keeps it in memory and never throws", () => {
  for (const st of [throwingStorage, undefined, null]) {
    const p = createProgress(st);
    assert.doesNotThrow(() => saveCheckpoint(p, "forest", 3));
    assert.deepEqual(loadCheckpoint(p), { stage: "forest", index: 3 });
    assert.doesNotThrow(() => clearCheckpoint(p, "forest"));
    assert.equal(loadCheckpoint(p), null);
  }
});

test("Start / stage pick: clearing for that stage removes it from the save", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  saveCheckpoint(p, "forest", 2);
  clearCheckpoint(p, "forest");
  assert.equal(loadCheckpoint(p), null);
  assert.deepEqual(saved(s), { unlocked: ["forest"] });
  assert.equal(loadCheckpoint(createProgress(s)), null);
});

test("clearing for another stage keeps the checkpoint", () => {
  const p = createProgress(fakeStorage());
  saveCheckpoint(p, "forest", 2);
  clearCheckpoint(p, "snow");
  assert.deepEqual(loadCheckpoint(p), { stage: "forest", index: 2 });
});

test("goal reached (completeStage + clear) clears it and keeps unlocks and gems", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  saveCheckpoint(p, "forest", 5);
  completeStage(p, "forest");
  recordGems(p, "forest", 4);
  clearCheckpoint(p, "forest");
  assert.deepEqual(saved(s), { unlocked: ["forest", "snow"], cleared: ["forest"], gems: { forest: 4 } });
});

test("best gems never goes down after a Continue run with fewer gems", () => {
  const p = createProgress(fakeStorage());
  recordGems(p, "forest", 30);
  assert.equal(recordGems(p, "forest", 12), 30);
  assert.equal(bestGems(p, "forest"), 30);
});

test("completeStage and gems keep the saved checkpoint", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  saveCheckpoint(p, "forest", 1);
  recordGems(p, "forest", 2);
  assert.deepEqual(saved(s).checkpoint, { stage: "forest", index: 1 });
});

test("unlockAll unlocks every stage and saves it", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  unlockAll(p);
  for (const id of ["forest", "snow", "candy"]) assert.equal(isUnlocked(p, id), true);
  assert.deepEqual(saved(s).unlocked, ["forest", "snow", "candy"]);
});
