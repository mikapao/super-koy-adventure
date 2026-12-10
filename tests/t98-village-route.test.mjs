// T98: Snow Mountain plays the village until the quest flag + snow.json exist.
// Run: node --test tests/t98-village-route.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_KEY, createProgress, completeStage, setSnowMapUnlocked, snowMapReady, resolveStageId, saveCheckpoint,
} from "../src/logic/progress.js";

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
}

test("snow routes to the village by default", () => {
  const p = createProgress(fakeStorage());
  assert.equal(p.snowMapUnlocked, false);
  assert.equal(resolveStageId(p, "snow", false), "village");
  assert.equal(resolveStageId(p, "snow", true), "village"); // file but no flag
});

test("flag without snow.json still routes to the village", () => {
  const p = createProgress(fakeStorage());
  setSnowMapUnlocked(p, true);
  assert.equal(snowMapReady(p, false), false);
  assert.equal(resolveStageId(p, "snow", false), "village");
});

test("flag and snow.json route to the real map", () => {
  const p = createProgress(fakeStorage());
  setSnowMapUnlocked(p, true);
  assert.equal(snowMapReady(p, true), true);
  assert.equal(resolveStageId(p, "snow", true), "snow");
});

test("other stages and village are unchanged", () => {
  const p = createProgress(fakeStorage());
  for (const id of ["forest", "candy", "village"]) assert.equal(resolveStageId(p, id, true), id);
});

test("flag saves and loads; absent from a normal save", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  completeStage(p, "forest");
  assert.equal("snowMapUnlocked" in JSON.parse(s.map.get(STORAGE_KEY)), false);
  setSnowMapUnlocked(p, true);
  assert.equal(JSON.parse(s.map.get(STORAGE_KEY)).snowMapUnlocked, true);
  assert.equal(createProgress(s).snowMapUnlocked, true);
});

test("old saves load with the flag false; bad values are ignored", () => {
  assert.equal(createProgress(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest", "snow"] }) })).snowMapUnlocked, false);
  for (const bad of ["yes", 1, {}, null, [true]]) {
    const p = createProgress(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], snowMapUnlocked: bad }) }));
    assert.equal(p.snowMapUnlocked, false);
  }
});

test("the village never becomes a checkpoint stage", () => {
  const p = createProgress(fakeStorage());
  assert.equal(saveCheckpoint(p, "village", 0), false);
});
