// T66: ?dev settings (src/logic/devopts.js): defaults, parsing, storage, reset, ?cp= and the end-zone point.
// Run: node --test tests/t66-devopts.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEV_KEY, defaultDevOpts, isDevUrl, parseDevOpts, loadDevOpts, saveDevOpts, clearSaves, parseCpParam, endZonePoint,
} from "../src/logic/devopts.js";

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
}

test("DEV_KEY is the agreed key", () => assert.equal(DEV_KEY, "superKoyAdventure.dev"));

test("defaults are all off", () => assert.deepEqual(defaultDevOpts(), { skipStory: false, invincible: false, fps: false }));

test("isDevUrl: only with ?dev", () => {
  assert.equal(isDevUrl("?dev"), true);
  assert.equal(isDevUrl("?stage=forest&dev=1"), true);
  assert.equal(isDevUrl(""), false);
  assert.equal(isDevUrl("?stage=forest&stats"), false);
  assert.equal(isDevUrl(undefined), false);
});

test("parse: good values, partial values, bad types, bad text", () => {
  assert.deepEqual(parseDevOpts('{"skipStory":true,"invincible":true,"fps":true}'), { skipStory: true, invincible: true, fps: true });
  assert.deepEqual(parseDevOpts('{"invincible":true}'), { skipStory: false, invincible: true, fps: false });
  assert.deepEqual(parseDevOpts('{"skipStory":"yes","fps":1}'), defaultDevOpts());
  for (const bad of [null, undefined, "", "{oops", "[1]", "5", "null", '"x"']) assert.deepEqual(parseDevOpts(bad), defaultDevOpts(), String(bad));
});

test("load / save round trip, and a bad stored value gives the defaults", () => {
  const s = fakeStorage();
  assert.deepEqual(loadDevOpts(s), defaultDevOpts());
  saveDevOpts(s, { skipStory: true, invincible: false, fps: true });
  assert.deepEqual(JSON.parse(s.map.get(DEV_KEY)), { skipStory: true, invincible: false, fps: true });
  assert.deepEqual(loadDevOpts(s), { skipStory: true, invincible: false, fps: true });
  s.setItem(DEV_KEY, "garbage");
  assert.deepEqual(loadDevOpts(s), defaultDevOpts());
});

test("broken or missing storage never throws", () => {
  const bad = { getItem() { throw new Error("x"); }, setItem() { throw new Error("x"); } };
  for (const st of [bad, null, undefined]) {
    assert.deepEqual(loadDevOpts(st), defaultDevOpts());
    assert.doesNotThrow(() => saveDevOpts(st, defaultDevOpts()));
  }
  assert.doesNotThrow(() => clearSaves(bad));
  assert.doesNotThrow(() => clearSaves(null));
});

test("clearSaves removes game keys only", () => {
  const s = fakeStorage({ "superKoyAdventure.progress": "1", "superKoyAdventure.dev": "2", "ska.graphics": "low", "ska.muted": "1", other: "keep" });
  assert.equal(clearSaves(s), 4);
  assert.deepEqual([...s.map.keys()], ["other"]);
});

test("?cp= values", () => {
  assert.equal(parseCpParam("3"), 2);
  assert.equal(parseCpParam("1"), 0);
  assert.equal(parseCpParam("end"), "end");
  for (const bad of [null, undefined, "", "0", "-1", "x", "1.5", "2a"]) assert.equal(parseCpParam(bad), null, String(bad));
});

test("endZonePoint: 12 m back along the rail from the goal, with the rail direction", () => {
  const rail = [[0, 0, 0], [50, 0, 0], [50, 5, 40]]; // 50 m along x, then 40 m along z (rising)
  const goal = { x: 50, y: 5, z: 40 };
  const e = endZonePoint(rail, goal, 12);
  assert.ok(Math.abs(e.x - 50) < 1e-6 && Math.abs(e.z - 28) < 1e-6, JSON.stringify(e));
  assert.ok(Math.abs(e.y - 3.5) < 1e-6, JSON.stringify(e)); // 28 of 40 m up the rise (5 m) = 3.5
  assert.equal(e.tx, 0);
  assert.equal(e.tz, 1);
});

test("endZonePoint: goal off the rail uses its closest rail point; crosses segments; clamps to the start", () => {
  const rail = [[0, 0, 0], [10, 0, 0], [10, 0, 10]];
  const e = endZonePoint(rail, { x: 11, y: 0, z: 10 }, 15); // goal at arc 20, 15 back = arc 5
  assert.ok(Math.abs(e.x - 5) < 1e-6 && Math.abs(e.z) < 1e-6, JSON.stringify(e));
  const s = endZonePoint(rail, { x: 10, y: 0, z: 10 }, 99);
  assert.deepEqual([s.x, s.y, s.z], [0, 0, 0]);
});

test("endZonePoint: degenerate rails do not throw", () => {
  assert.doesNotThrow(() => endZonePoint([], { x: 0, y: 0, z: 0 }));
  assert.doesNotThrow(() => endZonePoint([[1, 2, 3]], { x: 0, y: 0, z: 0 }));
  assert.deepEqual(endZonePoint([[1, 2, 3]], { x: 0, y: 0, z: 0 }).y, 2);
});
