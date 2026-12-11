// Gem counts in src/logic/progress.js (T27): recordGems, bestGems and the saved shape.
// Storage is a fake { getItem, setItem } object. The real localStorage is not touched.
// The unlock tests stay in progress.test.mjs (unchanged).
// Run: node --test tests/progress-gems.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_KEY, createProgress, completeStage, recordGems, bestGems,
} from "../src/logic/progress.js";

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  const log = [];
  return {
    map,
    log,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { log.push([k, v]); map.set(k, String(v)); },
  };
}

const throwingStorage = {
  getItem() { throw new Error("blocked"); },
  setItem() { throw new Error("quota exceeded"); },
};

const saved = (s) => JSON.parse(s.map.get(STORAGE_KEY));

test("fresh save: no gem counts, bestGems is 0 for every stage and for unknown ids", () => {
  const p = createProgress(fakeStorage());
  assert.deepEqual(p.gems, {});
  assert.equal(bestGems(p, "forest"), 0);
  assert.equal(bestGems(p, "snow"), 0);
  assert.equal(bestGems(p, "candy"), 0);
  assert.equal(bestGems(p, "bogus"), 0);
});

test("recordGems stores a first count and returns it", () => {
  const p = createProgress(fakeStorage());
  assert.equal(recordGems(p, "forest", 2), 2);
  assert.equal(bestGems(p, "forest"), 2);
});

test("recordGems keeps the best: a lower count does not replace it, a higher one does", () => {
  const p = createProgress(fakeStorage());
  recordGems(p, "forest", 2);
  assert.equal(recordGems(p, "forest", 1), 2, "lower count returns the kept best");
  assert.equal(bestGems(p, "forest"), 2);
  assert.equal(recordGems(p, "forest", 3), 3, "higher count replaces");
  assert.equal(bestGems(p, "forest"), 3);
});

test("recordGems: an equal count does not write to storage again", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  recordGems(p, "forest", 2);
  assert.equal(s.log.length, 1);
  assert.equal(recordGems(p, "forest", 2), 2);
  assert.equal(s.log.length, 1, "no second write for an equal count");
});

test("recordGems: a lower count does not write to storage", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  recordGems(p, "snow", 3);
  recordGems(p, "snow", 1);
  assert.equal(s.log.length, 1);
  assert.equal(bestGems(p, "snow"), 3);
});

test("recordGems: each stage keeps its own best", () => {
  const p = createProgress(fakeStorage());
  recordGems(p, "forest", 3);
  recordGems(p, "snow", 1);
  recordGems(p, "candy", 0);
  assert.equal(bestGems(p, "forest"), 3);
  assert.equal(bestGems(p, "snow"), 1);
  assert.equal(bestGems(p, "candy"), 0);
});

test("recordGems: a count of 0 on a fresh stage is kept as 0 and does not write", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  assert.equal(recordGems(p, "forest", 0), 0);
  assert.equal(s.log.length, 0);
  assert.deepEqual(p.gems, {});
});

test("recordGems saves under STORAGE_KEY with the gems map", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  recordGems(p, "forest", 2);
  assert.equal(s.log.length, 1);
  assert.equal(s.log[0][0], STORAGE_KEY);
  assert.deepEqual(saved(s), { unlocked: ["forest"], gems: { forest: 2 } });
});

test("recordGems does not change the unlocked list", () => {
  const p = createProgress(fakeStorage());
  recordGems(p, "forest", 3);
  assert.deepEqual(p.unlocked, ["forest"]);
});

test("recordGems on a locked stage (candy) is recorded as given (observed current behaviour)", () => {
  const p = createProgress(fakeStorage());
  assert.equal(recordGems(p, "candy", 1), 1);
  assert.equal(bestGems(p, "candy"), 1);
});

// ---- unknown ids and bad counts are ignored ----

test("recordGems ignores unknown or empty stage ids: returns 0, stores nothing, no write", () => {
  for (const id of ["bogus", "", undefined, null, "FOREST"]) {
    const s = fakeStorage();
    const p = createProgress(s);
    let got;
    assert.doesNotThrow(() => { got = recordGems(p, id, 3); }, `id=${String(id)}`);
    assert.equal(got, 0, `id=${String(id)}`);
    assert.deepEqual(p.gems, {}, `id=${String(id)}`);
    assert.equal(s.log.length, 0, `id=${String(id)}`);
  }
});

test("recordGems with Object.prototype names ('__proto__', 'constructor') returns 0, as for any unknown id", () => {
  // Expected 0. bestGems reads p.gems[id] with no own-key check, so these names may return an inherited value.
  for (const id of ["__proto__", "constructor", "toString"]) {
    const s = fakeStorage();
    const p = createProgress(s);
    const got = recordGems(p, id, 3);
    assert.equal(got, 0, `id=${id} returned ${String(got)}`);
    assert.equal(s.log.length, 0, `id=${id}`);
  }
});

test("recordGems ignores bad counts: returns the current best, stores nothing, no write", () => {
  for (const bad of [-1, 1.5, NaN, Infinity, -Infinity, "2", null, undefined]) {
    const s = fakeStorage();
    const p = createProgress(s);
    recordGems(p, "forest", 2);
    const writesBefore = s.log.length;
    let got;
    assert.doesNotThrow(() => { got = recordGems(p, "forest", bad); }, `count=${String(bad)}`);
    assert.equal(got, 2, `count=${String(bad)}`);
    assert.equal(bestGems(p, "forest"), 2, `count=${String(bad)}`);
    assert.equal(s.log.length, writesBefore, `count=${String(bad)}`);
  }
});

test("recordGems: a bad count on a fresh stage returns 0 and leaves p.gems empty", () => {
  const p = createProgress(fakeStorage());
  assert.equal(recordGems(p, "snow", -5), 0);
  assert.deepEqual(p.gems, {});
});

// ---- restoring and old saves ----

test("old save with only unlocked (no gems key) loads fine: gems empty, best 0", () => {
  const s = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest", "snow"], cleared: ["forest"] }) });
  let p;
  assert.doesNotThrow(() => { p = createProgress(s); });
  assert.deepEqual(p.unlocked, ["forest", "snow"]);
  assert.deepEqual(p.gems, {});
  assert.equal(bestGems(p, "forest"), 0);
});

test("saved gems are restored per stage", () => {
  const s = fakeStorage({
    [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest", "snow"], gems: { forest: 3, snow: 1 } }),
  });
  const p = createProgress(s);
  assert.equal(bestGems(p, "forest"), 3);
  assert.equal(bestGems(p, "snow"), 1);
  assert.equal(bestGems(p, "candy"), 0);
  assert.deepEqual(p.unlocked, ["forest", "snow"]);
});

test("restore ignores bad gem data: wrong types, negatives, fractions and unknown ids", () => {
  const badGems = [
    { forest: "3", snow: -1, candy: 1.5 },
    { bogus: 4, forest: null },
    null,
    [2],
    "3",
    5,
  ];
  for (const gems of badGems) {
    const s = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], gems }) });
    let p;
    assert.doesNotThrow(() => { p = createProgress(s); }, `gems=${JSON.stringify(gems)}`);
    assert.deepEqual(p.gems, {}, `gems=${JSON.stringify(gems)}`);
    assert.deepEqual(p.unlocked, ["forest"], `gems=${JSON.stringify(gems)}`);
  }
});

test("restore keeps a valid count and drops the bad ones next to it", () => {
  const s = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ gems: { forest: 2, snow: "x", candy: -3 } }) });
  const p = createProgress(s);
  assert.deepEqual(p.gems, { forest: 2 });
});

test("corrupt save with gems never throws and starts with no gems", () => {
  const s = fakeStorage({ [STORAGE_KEY]: "{gems:" });
  let p;
  assert.doesNotThrow(() => { p = createProgress(s); });
  assert.deepEqual(p.gems, {});
});

// ---- saved shape ----

test("saved shape stays { unlocked, cleared } until a gem count exists", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  completeStage(p, "forest");
  const data = saved(s);
  assert.deepEqual(data, { unlocked: ["forest", "snow"], cleared: ["forest"] });
  assert.equal("gems" in data, false);
});

test("a rejected gem count (bad id or count) does not add a gems key to the save", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  recordGems(p, "bogus", 3);
  recordGems(p, "forest", -1);
  completeStage(p, "forest");
  assert.deepEqual(saved(s), { unlocked: ["forest", "snow"], cleared: ["forest"] });
});

test("once a gem count exists, completeStage saves gems alongside unlocked", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  recordGems(p, "forest", 2);
  completeStage(p, "forest");
  assert.deepEqual(saved(s), { unlocked: ["forest", "snow"], cleared: ["forest"], gems: { forest: 2 } });
});

test("round trip: gems and unlocks written by one session are read back by the next", () => {
  const s = fakeStorage();
  const first = createProgress(s);
  recordGems(first, "forest", 3);
  completeStage(first, "forest");
  recordGems(first, "snow", 1);

  const reloaded = createProgress(s);
  assert.deepEqual(reloaded.unlocked, ["forest", "snow"]);
  assert.equal(bestGems(reloaded, "forest"), 3);
  assert.equal(bestGems(reloaded, "snow"), 1);
});

test("reload keeps the best: a lower count after reload does not overwrite the saved best", () => {
  const s = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], gems: { forest: 3 } }) });
  const p = createProgress(s);
  assert.equal(recordGems(p, "forest", 1), 3);
  assert.deepEqual(saved(s), { unlocked: ["forest"], gems: { forest: 3 } }, "storage untouched");
  assert.equal(s.log.length, 0);
});

// ---- storage failure and missing parts ----

test("throwing storage: recordGems does not throw and keeps the count in memory", () => {
  const p = createProgress(throwingStorage);
  let got;
  assert.doesNotThrow(() => { got = recordGems(p, "forest", 2); });
  assert.equal(got, 2);
  assert.equal(bestGems(p, "forest"), 2);
});

test("missing storage (undefined): recordGems works in memory", () => {
  const p = createProgress(undefined);
  assert.equal(recordGems(p, "snow", 2), 2);
  assert.equal(bestGems(p, "snow"), 2);
});

test("progress object without a gems map: recordGems creates one, bestGems reads 0 first", () => {
  const p = createProgress(fakeStorage());
  delete p.gems;
  assert.equal(bestGems(p, "forest"), 0);
  assert.equal(recordGems(p, "forest", 1), 1);
  assert.deepEqual(p.gems, { forest: 1 });
});
