// closestOnRail interpolates point.y along a sloped segment (T05 criterion 4, Tester finding F3 in team/02_design.md).
// Run: node --test tests/rail-slope.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { closestOnRail } from "../src/logic/rail.js";

const EPS = 1e-9;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

// Straight slope: rises 2 m over 10 m of horizontal run along +z.
const UP = [[0, 0, 0], [0, 2, 10]];

test("slope: point.y is halfway up at the midpoint of the segment", () => {
  const r = closestOnRail(UP, { x: 0, y: 0, z: 5 });
  assert.ok(near(r.point.y, 1, EPS), `y=${r.point.y}`);
  assert.ok(near(r.point.z, 5, EPS));
});

test("slope: point.y follows the rail at a quarter and three quarters of the run", () => {
  assert.ok(near(closestOnRail(UP, { x: 0, y: 0, z: 2.5 }).point.y, 0.5, EPS));
  assert.ok(near(closestOnRail(UP, { x: 0, y: 0, z: 7.5 }).point.y, 1.5, EPS));
});

test("slope: point.y ignores the player's own y (it comes from the rail, not the player)", () => {
  const low = closestOnRail(UP, { x: 0, y: -100, z: 5 });
  const high = closestOnRail(UP, { x: 0, y: 100, z: 5 });
  assert.ok(near(low.point.y, 1, EPS) && near(high.point.y, 1, EPS), `${low.point.y} ${high.point.y}`);
});

test("slope: a point beside the slope gets the y of its projection, not of the nearest end", () => {
  const r = closestOnRail(UP, { x: 3, y: 0, z: 5 });
  assert.ok(near(r.point.y, 1, EPS), `y=${r.point.y}`);
});

test("slope: points past either end clamp to the end's y", () => {
  assert.ok(near(closestOnRail(UP, { x: 0, y: 0, z: -4 }).point.y, 0, EPS), "before start");
  assert.ok(near(closestOnRail(UP, { x: 0, y: 0, z: 14 }).point.y, 2, EPS), "past end");
});

test("slope: diagonal run (dx=3, dz=4, rise 4) interpolates by horizontal arc length", () => {
  // Horizontal length 5; the rail point at (1.5, _, 2) is arc length 2.5 = half way, so y = 2.
  const diag = [[0, 0, 0], [3, 4, 4]];
  const r = closestOnRail(diag, { x: 1.5, y: 0, z: 2 });
  assert.ok(near(r.t, 2.5, 1e-6), `t=${r.t}`);
  assert.ok(near(r.point.y, 2, 1e-6), `y=${r.point.y}`);
  assert.ok(near(r.point.x, 1.5, 1e-6) && near(r.point.z, 2, 1e-6));
});

test("slope: y is continuous across a joint from a slope onto a flat leg", () => {
  // Up 4 m over 10 m, then flat 10 m along +x from the top.
  const rail = [[0, 0, 0], [0, 4, 10], [10, 4, 10]];
  assert.ok(near(closestOnRail(rail, { x: 0, y: 0, z: 9.999 }).point.y, 4, 1e-2), "just before the joint");
  assert.ok(near(closestOnRail(rail, { x: 0.001, y: 0, z: 10.001 }).point.y, 4, 1e-2), "just after the joint");
  assert.ok(near(closestOnRail(rail, { x: 5, y: 0, z: 10.2 }).point.y, 4, EPS), "flat leg");
});

test("slope: flat rail still gives y = 0 (no regression for the existing flat rails)", () => {
  const flat = [[0, 0, 0], [0, 0, 20]];
  assert.equal(closestOnRail(flat, { x: 0, y: 3, z: 7 }).point.y, 0);
});

test("slope: the tangent stays horizontal on a sloped segment", () => {
  const r = closestOnRail(UP, { x: 0, y: 0, z: 5 });
  assert.equal(r.tangent.y, 0);
  assert.ok(near(Math.hypot(r.tangent.x, r.tangent.z), 1, 1e-9));
});
