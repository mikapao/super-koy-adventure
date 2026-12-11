// Unlocked-stage logic and storage adapter in src/logic/progress.js (T07, contract in team/02_design.md).
// Storage is a fake { getItem, setItem } object. The real localStorage is not touched.
// Run: node --test tests/progress.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STAGE_ORDER, STORAGE_KEY, nextStage, createProgress, isUnlocked, completeStage,
} from "../src/logic/progress.js";

// Map-backed fake with the localStorage shape. `log` records every setItem call.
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

// Storage whose methods always throw (blocked or full).
const throwingStorage = {
  getItem() { throw new Error("blocked"); },
  setItem() { throw new Error("quota exceeded"); },
};

test("constants: stage order is forest, snow, candy; storage key is fixed", () => {
  assert.deepEqual(STAGE_ORDER, ["forest", "snow", "candy"]);
  assert.equal(STORAGE_KEY, "superKoyAdventure.progress");
});

test("nextStage: forest -> snow, snow -> candy, candy -> null", () => {
  assert.equal(nextStage("forest"), "snow");
  assert.equal(nextStage("snow"), "candy");
  assert.equal(nextStage("candy"), null);
});

test("nextStage: unknown, empty or non-string ids give null", () => {
  assert.equal(nextStage("bogus"), null);
  assert.equal(nextStage(""), null);
  assert.equal(nextStage(undefined), null);
  assert.equal(nextStage(null), null);
});

test("default unlocks with no storage: only forest", () => {
  const p = createProgress(undefined);
  assert.deepEqual(p.unlocked, ["forest"]);
  assert.equal(isUnlocked(p, "forest"), true);
  assert.equal(isUnlocked(p, "snow"), false);
  assert.equal(isUnlocked(p, "candy"), false);
});

test("default unlocks with empty storage (nothing saved yet): only forest", () => {
  const p = createProgress(fakeStorage());
  assert.deepEqual(p.unlocked, ["forest"]);
});

test("createProgress does not write to storage on its own", () => {
  const s = fakeStorage();
  createProgress(s);
  assert.equal(s.log.length, 0);
});

test("completeStage(forest) returns 'snow' and unlocks it", () => {
  const p = createProgress(fakeStorage());
  assert.equal(completeStage(p, "forest"), "snow");
  assert.equal(isUnlocked(p, "snow"), true);
  assert.equal(isUnlocked(p, "candy"), false);
});

test("completeStage order: forest -> snow -> candy, candy unlocked last", () => {
  const p = createProgress(fakeStorage());
  assert.equal(completeStage(p, "forest"), "snow");
  assert.equal(completeStage(p, "snow"), "candy");
  assert.deepEqual(p.unlocked, ["forest", "snow", "candy"]);
});

test("completing candy returns null and unlocks nothing new", () => {
  const p = createProgress(fakeStorage());
  completeStage(p, "forest");
  completeStage(p, "snow");
  assert.equal(completeStage(p, "candy"), null);
  assert.deepEqual(p.unlocked, ["forest", "snow", "candy"]);
});

test("completing the same stage twice: second call returns null, no duplicate unlock", () => {
  const p = createProgress(fakeStorage());
  assert.equal(completeStage(p, "forest"), "snow");
  assert.equal(completeStage(p, "forest"), null);
  assert.deepEqual(p.unlocked, ["forest", "snow"]);
});

test("completeStage with an unknown id returns null and changes nothing", () => {
  const p = createProgress(fakeStorage());
  assert.equal(completeStage(p, "bogus"), null);
  assert.deepEqual(p.unlocked, ["forest"]);
});

test("completeStage(candy) on a fresh save does not unlock snow", () => {
  const p = createProgress(fakeStorage());
  assert.equal(completeStage(p, "candy"), null);
  assert.equal(isUnlocked(p, "snow"), false);
});

test("completeStage saves under STORAGE_KEY as JSON with the unlocked list", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  completeStage(p, "forest");
  assert.equal(s.log.length, 1);
  assert.equal(s.log[0][0], STORAGE_KEY);
  assert.deepEqual(JSON.parse(s.map.get(STORAGE_KEY)), { unlocked: ["forest", "snow"], cleared: ["forest"] });
});

test("persistence: progress saved by one createProgress is restored by the next", () => {
  const s = fakeStorage();
  const first = createProgress(s);
  completeStage(first, "forest");
  completeStage(first, "snow");

  const reloaded = createProgress(s);
  assert.deepEqual(reloaded.unlocked, ["forest", "snow", "candy"]);
  assert.equal(isUnlocked(reloaded, "candy"), true);
});

test("restore only forest + snow when only forest was completed", () => {
  const s = fakeStorage();
  completeStage(createProgress(s), "forest");
  const reloaded = createProgress(s);
  assert.deepEqual(reloaded.unlocked, ["forest", "snow"]);
  assert.equal(isUnlocked(reloaded, "candy"), false);
});

test("restore ignores unknown ids and duplicates in saved data", () => {
  const s = fakeStorage({
    [STORAGE_KEY]: JSON.stringify({ unlocked: ["snow", "bogus", "snow", "forest", 42] }),
  });
  const p = createProgress(s);
  assert.deepEqual(p.unlocked, ["forest", "snow"]);
});

test("restore with an 'unlocked' that is not an array: only forest", () => {
  const s = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: "snow" }) });
  assert.deepEqual(createProgress(s).unlocked, ["forest"]);
});

test("restore with JSON that is not an object (null, [], number, string): only forest", () => {
  for (const raw of ["null", "[]", "7", '"snow"']) {
    const s = fakeStorage({ [STORAGE_KEY]: raw });
    assert.deepEqual(createProgress(s).unlocked, ["forest"], `raw=${raw}`);
  }
});

test("corrupt JSON in storage never throws: starts with only forest", () => {
  const s = fakeStorage({ [STORAGE_KEY]: "{not json" });
  let p;
  assert.doesNotThrow(() => { p = createProgress(s); });
  assert.deepEqual(p.unlocked, ["forest"]);
});

test("empty-string value in storage: starts with only forest", () => {
  const s = fakeStorage({ [STORAGE_KEY]: "" });
  assert.deepEqual(createProgress(s).unlocked, ["forest"]);
});

test("storage returning undefined from getItem: starts with only forest", () => {
  const s = { getItem() { return undefined; }, setItem() {} };
  assert.deepEqual(createProgress(s).unlocked, ["forest"]);
});

test("storage object without getItem at all: no throw, only forest", () => {
  let p;
  assert.doesNotThrow(() => { p = createProgress({}); });
  assert.deepEqual(p.unlocked, ["forest"]);
});

test("throwing getItem never throws: starts with only forest", () => {
  let p;
  assert.doesNotThrow(() => { p = createProgress(throwingStorage); });
  assert.deepEqual(p.unlocked, ["forest"]);
});

test("throwing setItem never throws: completeStage still returns and unlocks in memory", () => {
  const p = createProgress(throwingStorage);
  let next;
  assert.doesNotThrow(() => { next = completeStage(p, "forest"); });
  assert.equal(next, "snow");
  assert.equal(isUnlocked(p, "snow"), true);
});

test("missing storage (undefined): completeStage works in memory and does not throw", () => {
  const p = createProgress(undefined);
  assert.doesNotThrow(() => completeStage(p, "forest"));
  assert.deepEqual(p.unlocked, ["forest", "snow"]);
});

test("null storage: createProgress and completeStage do not throw", () => {
  const p = createProgress(null);
  assert.deepEqual(p.unlocked, ["forest"]);
  assert.doesNotThrow(() => completeStage(p, "forest"));
  assert.equal(isUnlocked(p, "snow"), true);
});

test("saves with a throwing setItem do not wipe the unlocks already in memory", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  completeStage(p, "forest");
  p.storage = throwingStorage; // storage fails after the first save
  completeStage(p, "snow");
  assert.deepEqual(p.unlocked, ["forest", "snow", "candy"]);
});
