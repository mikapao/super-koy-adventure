// Pure gem logic in src/logic/gems.js (T27). No Babylon, no DOM.
// Feet are { x, y, z } with y = the floor top under Mikoy's feet. A gem spot at y = 0 has its centre at 0.8 m.
// Run: node --test tests/gems.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GEM, createGemState, collectGems, gemsNear, gemMotion, gemMessage, gemTotal, gemsFound,
} from "../src/logic/gems.js";

// One gem on the floor at (10, 0, 5). Its centre is at y = 0.8.
const oneGem = () => createGemState([{ x: 10, y: 0, z: 5 }]);
const feetAt = (x, y, z) => ({ x, y, z });

test("constants: lift 0.8 m, radius 0.7 m, height 1.8 m", () => {
  assert.equal(GEM.lift, 0.8);
  assert.equal(GEM.radius, 0.7);
  assert.equal(GEM.height, 1.8);
});

test("createGemState: one entry per def, none collected, found 0", () => {
  const s = createGemState([{ x: 1, z: 2 }, { x: 3, y: 1, z: 4 }, { x: 5, z: 6 }]);
  assert.equal(gemTotal(s), 3);
  assert.equal(gemsFound(s), 0);
  assert.deepEqual(s.collected, [false, false, false]);
});

test("createGemState: non-array defs (undefined, null, object, string) give zero gems and no throw", () => {
  for (const defs of [undefined, null, {}, "gem"]) {
    let s;
    assert.doesNotThrow(() => { s = createGemState(defs); }, `defs=${String(defs)}`);
    assert.equal(gemTotal(s), 0);
    assert.deepEqual(collectGems(s, feetAt(0, 0, 0)), []);
    assert.deepEqual(gemsNear(s, 0, 0, 100), []);
  }
});

test("zero-gem state: collect, near and counts all work on an empty list", () => {
  const s = createGemState([]);
  assert.equal(gemTotal(s), 0);
  assert.equal(gemsFound(s), 0);
  assert.deepEqual(collectGems(s, feetAt(0, 0, 0)), []);
  assert.deepEqual(gemsNear(s, 0, 0, 80), []);
});

// ---- collectGems: horizontal reach ----

test("collectGems: standing right on the gem column (feet y 0) collects it", () => {
  const s = oneGem();
  assert.deepEqual(collectGems(s, feetAt(10, 0, 5)), [0]);
  assert.equal(gemsFound(s), 1);
});

test("collectGems: 0.99 m away horizontally collects", () => {
  const s = oneGem();
  assert.deepEqual(collectGems(s, feetAt(9.01, 0, 5)), [0]);
});

test("collectGems: exactly 1.0 m away horizontally collects (inclusive reach)", () => {
  const s = oneGem();
  assert.deepEqual(collectGems(s, feetAt(9, 0, 5)), [0]);
  assert.deepEqual(collectGems(oneGem(), feetAt(11, 0, 5)), [0], "other side");
  assert.deepEqual(collectGems(oneGem(), feetAt(10, 0, 4)), [0], "along z");
});

test("collectGems: 1.05 m away horizontally does not collect and changes nothing", () => {
  const s = oneGem();
  assert.deepEqual(collectGems(s, feetAt(8.95, 0, 5)), []);
  assert.equal(gemsFound(s), 0);
  assert.deepEqual(s.collected, [false]);
});

test("collectGems: reach is measured in x and z together (dx 1.0, dz 0.5 is 1.12 m: no)", () => {
  const s = oneGem();
  assert.deepEqual(collectGems(s, feetAt(9, 0, 5.5)), []);
});

test("collectGems: diagonal 0.7/0.7 (about 0.99 m) collects, 0.8/0.8 (about 1.13 m) does not", () => {
  assert.deepEqual(collectGems(oneGem(), feetAt(9.3, 0, 4.3)), [0]);
  assert.deepEqual(collectGems(oneGem(), feetAt(9.2, 0, 4.2)), []);
});

// ---- collectGems: vertical window (gem centre within [feet - 0.4, feet + 1.8]) ----
// For the gem at floor 0 the centre is 0.8, so feet.y must be in (-1.0, 1.2).

test("collectGems: vertical window, feet y -0.9 and 1.1 collect", () => {
  assert.deepEqual(collectGems(oneGem(), feetAt(10, -0.9, 5)), [0], "feet below floor top");
  assert.deepEqual(collectGems(oneGem(), feetAt(10, 1.1, 5)), [0], "feet just under the gem");
});

test("collectGems: vertical window, feet y -1.1 and 1.3 do not collect", () => {
  assert.deepEqual(collectGems(oneGem(), feetAt(10, -1.1, 5)), []);
  assert.deepEqual(collectGems(oneGem(), feetAt(10, 1.3, 5)), []);
});

test("collectGems: a gem on a raised floor (y 3) needs feet near y 3", () => {
  const raised = () => createGemState([{ x: 10, y: 3, z: 5 }]);
  assert.deepEqual(collectGems(raised(), feetAt(10, 3, 5)), [0]);
  assert.deepEqual(collectGems(raised(), feetAt(10, 0, 5)), [], "feet on the low floor");
});

test("collectGems: missing y in a def counts as floor 0", () => {
  const s = createGemState([{ x: 10, z: 5 }]);
  assert.deepEqual(collectGems(s, feetAt(10, 0, 5)), [0]);
});

// ---- collectGems: no double collect and run-long memory ----

test("collectGems: a gem is collected once; a second touch returns nothing and the count stays 1", () => {
  const s = oneGem();
  assert.deepEqual(collectGems(s, feetAt(10, 0, 5)), [0]);
  assert.deepEqual(collectGems(s, feetAt(10, 0, 5)), []);
  assert.deepEqual(collectGems(s, feetAt(10, 0, 5)), []);
  assert.equal(gemsFound(s), 1);
});

test("collectGems: a collected gem stays collected when Mikoy walks away and comes back (same state)", () => {
  const s = oneGem();
  collectGems(s, feetAt(10, 0, 5));
  collectGems(s, feetAt(200, 0, 200));
  assert.deepEqual(collectGems(s, feetAt(10, 0, 5)), []);
  assert.equal(gemsFound(s), 1);
});

test("collectGems: two gems in reach at once are both returned, in index order", () => {
  const s = createGemState([{ x: 10, z: 5 }, { x: 10.2, z: 5 }, { x: 80, z: 5 }]);
  assert.deepEqual(collectGems(s, feetAt(10.1, 0, 5)), [0, 1]);
  assert.equal(gemsFound(s), 2);
  assert.deepEqual(s.collected, [true, true, false]);
});

test("collectGems: only the gem in reach is taken, the far one stays", () => {
  const s = createGemState([{ x: 10, z: 5 }, { x: 60, z: 5 }]);
  assert.deepEqual(collectGems(s, feetAt(10, 0, 5)), [0]);
  assert.deepEqual(s.collected, [true, false]);
  assert.equal(gemsFound(s), 1);
});

test("collectGems: a gem that is a pickup only when feet are in range does not change when it is not", () => {
  const s = oneGem();
  for (let i = 0; i < 5; i++) assert.deepEqual(collectGems(s, feetAt(0, 0, 0)), []);
  assert.equal(gemsFound(s), 0);
});

// ---- gemsNear: which gems to draw ----

test("gemsNear: empty state gives an empty list", () => {
  assert.deepEqual(gemsNear(createGemState([]), 0, 0, 80), []);
});

test("gemsNear: includes gems within range and leaves out the ones beyond it", () => {
  const s = createGemState([{ x: 0, z: 0 }, { x: 50, z: 0 }, { x: 150, z: 0 }]);
  assert.deepEqual(gemsNear(s, 0, 0, 80), [0, 1]);
});

test("gemsNear: range is inclusive at exactly 80 m and excludes 80.01 m", () => {
  const s = createGemState([{ x: 80, z: 0 }, { x: 80.01, z: 0 }]);
  assert.deepEqual(gemsNear(s, 0, 0, 80), [0]);
});

test("gemsNear: uses straight x/z distance, not height", () => {
  const s = createGemState([{ x: 0, y: 500, z: 0 }]);
  assert.deepEqual(gemsNear(s, 0, 0, 1), [0]);
});

test("gemsNear: excludes collected gems", () => {
  const s = createGemState([{ x: 0, z: 0 }, { x: 5, z: 0 }]);
  collectGems(s, feetAt(0, 0, 0));
  assert.deepEqual(gemsNear(s, 0, 0, 80), [1]);
});

test("gemsNear: range 0 keeps only a gem at the exact point", () => {
  const s = createGemState([{ x: 0, z: 0 }, { x: 0.1, z: 0 }]);
  assert.deepEqual(gemsNear(s, 0, 0, 0), [0]);
});

// ---- gemMotion: bob and spin ----

test("gemMotion: at t 0 and index 0 the bob is 0 and the spin is 0", () => {
  const m = gemMotion(0, 0);
  assert.equal(m.bob, 0);
  assert.equal(m.spin, 0);
});

test("gemMotion: bob stays within +/-0.12 m and every value is finite, for several gems over 60 s", () => {
  for (let index = 0; index < 6; index++) {
    for (let t = 0; t <= 60; t += 0.05) {
      const m = gemMotion(t, index);
      assert.ok(Number.isFinite(m.bob) && Number.isFinite(m.spin), `t=${t} index=${index}`);
      assert.ok(Math.abs(m.bob) <= 0.12 + 1e-12, `bob ${m.bob} at t=${t} index=${index}`);
    }
  }
});

test("gemMotion: the bob really moves (peak |bob| is close to 0.12 m over one period)", () => {
  let peak = 0;
  for (let t = 0; t <= 4; t += 0.01) peak = Math.max(peak, Math.abs(gemMotion(t, 0).bob));
  assert.ok(peak > 0.11, `peak ${peak}`);
});

test("gemMotion: spin grows with time for the same gem", () => {
  assert.ok(gemMotion(2, 0).spin > gemMotion(1, 0).spin);
  assert.ok(gemMotion(1, 3).spin > gemMotion(0, 3).spin);
});

test("gemMotion: neighbouring gems are out of step (different bob and spin at the same time)", () => {
  assert.notEqual(gemMotion(1.0, 0).bob, gemMotion(1.0, 1).bob);
  assert.notEqual(gemMotion(1.0, 0).spin, gemMotion(1.0, 1).spin);
});

test("gemMotion: same inputs always give the same output (pure)", () => {
  assert.deepEqual(gemMotion(3.7, 2), gemMotion(3.7, 2));
});

test("gemMotion: returns only bob and spin", () => {
  assert.deepEqual(Object.keys(gemMotion(1, 1)).sort(), ["bob", "spin"]);
});

// ---- gemMessage: text ----

test("gemMessage: normal counts read 'You found N of M gems!'", () => {
  assert.equal(gemMessage(1, 3), "You found 1 of 3 gems!");
  assert.equal(gemMessage(3, 3), "You found 3 of 3 gems!");
  assert.equal(gemMessage(0, 3), "You found 0 of 3 gems!");
});

test("gemMessage: for a 0-gem stage it returns the text 'You found 0 of 0 gems!' (the clear screen hides that line itself, see stageClear.js)", () => {
  assert.equal(gemMessage(0, 0), "You found 0 of 0 gems!");
});
