// Logic tests for src/logic/safeGround.js (T21). Pure functions, no Babylon or DOM.
// Run: node --test tests/safe-ground.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createSafeGround, noteGrounded, safePoint, resetSafeGround, MIN_EDGE, SAMPLE_EVERY,
} from "../src/logic/safeGround.js";

const A = { x: 1, y: 0, z: 2 };
const B = { x: 5, y: 0, z: 6 };

test("constants: edge 0.6 m, sample every 0.25 s", () => {
  assert.equal(MIN_EDGE, 0.6);
  assert.equal(SAMPLE_EVERY, 0.25);
});

test("safePoint is null until a valid sample is stored", () => {
  const sg = createSafeGround();
  assert.equal(safePoint(sg), null);
});

test("edge closer than 0.6 m is ignored (0.59 m, 0.1 m, 0 m)", () => {
  const sg = createSafeGround();
  assert.equal(noteGrounded(sg, A, 0.59, false, 0), false);
  assert.equal(noteGrounded(sg, A, 0.1, false, 1), false);
  assert.equal(noteGrounded(sg, A, 0, false, 2), false);
  assert.equal(safePoint(sg), null);
});

test("edge exactly 0.6 m is accepted (boundary is >=)", () => {
  const sg = createSafeGround();
  assert.equal(noteGrounded(sg, A, 0.6, false, 0), true);
  assert.deepEqual(safePoint(sg), A);
});

test("NaN distance to edge is ignored", () => {
  const sg = createSafeGround();
  assert.equal(noteGrounded(sg, A, NaN, false, 0), false);
  assert.equal(safePoint(sg), null);
});

test("a rejected sample does not start the 0.25 s timer", () => {
  const sg = createSafeGround();
  noteGrounded(sg, A, 0.2, false, 0);            // rejected: too close to an edge
  assert.equal(noteGrounded(sg, B, 1, false, 0.1), true); // accepted at 0.1 s, not blocked by the rejected one
  assert.deepEqual(safePoint(sg), B);
});

test("onMoving true is ignored even with a safe edge distance", () => {
  const sg = createSafeGround();
  assert.equal(noteGrounded(sg, A, 2, true, 0), false);
  assert.equal(safePoint(sg), null);
});

test("moving-platform rejection does not block a later ground sample", () => {
  const sg = createSafeGround();
  noteGrounded(sg, A, 2, true, 0);
  assert.equal(noteGrounded(sg, B, 2, false, 0), true);
  assert.deepEqual(safePoint(sg), B);
});

test("samples less than 0.25 s apart are ignored", () => {
  const sg = createSafeGround();
  assert.equal(noteGrounded(sg, A, 2, false, 0), true);
  assert.equal(noteGrounded(sg, B, 2, false, 0.2), false);
  assert.equal(noteGrounded(sg, B, 2, false, 0.249), false);
  assert.deepEqual(safePoint(sg), A);
});

test("a sample exactly 0.25 s after the last one is accepted", () => {
  const sg = createSafeGround();
  noteGrounded(sg, A, 2, false, 0);
  assert.equal(noteGrounded(sg, B, 2, false, 0.25), true);
  assert.deepEqual(safePoint(sg), B);
});

test("latest valid sample wins", () => {
  const sg = createSafeGround();
  noteGrounded(sg, A, 2, false, 0);
  noteGrounded(sg, B, 2, false, 0.5);
  noteGrounded(sg, { x: 9, y: 0, z: 9 }, 2, false, 1.0);
  assert.deepEqual(safePoint(sg), { x: 9, y: 0, z: 9 });
});

test("safePoint stores a copy: changing the input or the returned point does not change the stored one", () => {
  const sg = createSafeGround();
  const p = { x: 1, y: 0, z: 2 };
  noteGrounded(sg, p, 2, false, 0);
  p.x = 100;
  const out = safePoint(sg);
  assert.equal(out.x, 1);
  out.z = 100;
  assert.equal(safePoint(sg).z, 2);
});

test("safePoint keeps only x, y, z (extra fields on pos are not stored)", () => {
  const sg = createSafeGround();
  noteGrounded(sg, { x: 1, y: 0, z: 2, vx: 3 }, 2, false, 0);
  assert.deepEqual(Object.keys(safePoint(sg)).sort(), ["x", "y", "z"]);
});

test("resetSafeGround clears the point and the timer", () => {
  const sg = createSafeGround();
  noteGrounded(sg, A, 2, false, 10);
  assert.ok(safePoint(sg));
  assert.equal(resetSafeGround(sg), sg);
  assert.equal(safePoint(sg), null);
  // The timer is cleared too: a sample at time 0.1 (before the old 10 s) is accepted.
  assert.equal(noteGrounded(sg, B, 2, false, 0.1), true);
  assert.deepEqual(safePoint(sg), B);
});
