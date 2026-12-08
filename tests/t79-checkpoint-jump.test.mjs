import { test } from "node:test";
import assert from "node:assert/strict";
import { createGemState, gemsBeforeDistance, gemsBeforeCheckpoint } from "../src/logic/gems.js";

const rail = [[0, 0, 0], [100, 0, 0], [100, 0, 100]]; // 100 m east, then 100 m north (z)
const defs = [
  { x: 10, y: 0, z: 2 },   // t=10
  { x: 60, y: 0, z: -3 },  // t=60
  { x: 98, y: 0, z: 40 },  // t=140
  { x: 100, y: 0, z: 90 }, // t=190
];

test("gems before a rail distance", () => {
  assert.deepEqual(gemsBeforeDistance(defs, rail, 5), []);
  assert.deepEqual(gemsBeforeDistance(defs, rail, 61), [0, 1]);
  assert.deepEqual(gemsBeforeDistance(defs, rail, 1000), [0, 1, 2, 3]);
});

test("gems before a checkpoint (strictly before, off-path gems use their closest rail point)", () => {
  assert.deepEqual(gemsBeforeCheckpoint(defs, rail, { x: 100, z: 50 }), [0, 1, 2]);
  assert.deepEqual(gemsBeforeCheckpoint(defs, rail, { x: 60, z: 0 }), [0]); // gem 1 is at the same distance: not before
  assert.deepEqual(gemsBeforeCheckpoint(defs, rail, null), []);
  assert.deepEqual(gemsBeforeCheckpoint(defs, [], { x: 1, z: 1 }), []);
});

test("gem state can start with gems collected", () => {
  const st = createGemState(defs, [0, 1, 1, 99]);
  assert.equal(st.found, 2);
  assert.equal(st.collected[0], true);
  assert.equal(st.collected[2], false);
  assert.equal(createGemState(defs).found, 0);
});
