// Logic tests for createWorld(...).distanceToEdge in src/world/collision.js (T21). No Babylon or DOM.
// Distance is measured in x/z from the centre of the player, for the piece(s) under the feet.
// Run: node --test tests/collision-distance.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../src/world/collision.js";

const player = { radius: 0.35, height: 1.2 };
const EPS = 1e-9;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: got ${a}, expected ${b}`);

// A 6 m x 6 m floor block, top at y = 0, centred on the origin.
const floor = { type: "box", x: 0, y: -0.5, z: 0, w: 6, h: 1, d: 6 };

test("box centre is half the width away from the edge (6 m block gives 3)", () => {
  const w = createWorld({ player, pieces: [floor] });
  near(w.distanceToEdge({ x: 0, y: 0, z: 0 }), 3, "centre of 6 m block");
});

test("centre distance is the smaller half-size (2 m by 4 m block gives 1)", () => {
  const w = createWorld({ player, pieces: [{ type: "box", x: 0, y: -0.5, z: 0, w: 2, h: 1, d: 4 }] });
  near(w.distanceToEdge({ x: 0, y: 0, z: 0 }), 1, "centre of 2x4 block");
});

test("near the +x edge returns the gap (2.8 m in gives 0.2 m)", () => {
  const w = createWorld({ player, pieces: [floor] });
  near(w.distanceToEdge({ x: 2.8, y: 0, z: 0 }), 0.2, "near +x edge");
});

test("near the -z edge returns the gap (-2.9 m gives 0.1 m)", () => {
  const w = createWorld({ player, pieces: [floor] });
  near(w.distanceToEdge({ x: 0, y: 0, z: -2.9 }), 0.1, "near -z edge");
});

test("on the edge itself gives 0", () => {
  const w = createWorld({ player, pieces: [floor] });
  near(w.distanceToEdge({ x: 3, y: 0, z: 0 }), 0, "on +x edge");
});

test("off any piece gives 0 (far away on the x side, and beyond the z side)", () => {
  const w = createWorld({ player, pieces: [floor] });
  assert.equal(w.distanceToEdge({ x: 10, y: 0, z: 0 }), 0);
  assert.equal(w.distanceToEdge({ x: 0, y: 0, z: -4 }), 0);
});

test("no pieces at all gives 0", () => {
  const w = createWorld({ player, pieces: [] });
  assert.equal(w.distanceToEdge({ x: 0, y: 0, z: 0 }), 0);
});

test("feet 0.25 m above the top still count (within 0.3 m); 0.5 m above do not", () => {
  const w = createWorld({ player, pieces: [floor] });
  near(w.distanceToEdge({ x: 0, y: 0.25, z: 0 }), 3, "0.25 m above");
  assert.equal(w.distanceToEdge({ x: 0, y: 0.5, z: 0 }), 0, "0.5 m above");
});

test("a piece below the feet by more than 0.3 m is ignored", () => {
  const w = createWorld({ player, pieces: [floor] });
  assert.equal(w.distanceToEdge({ x: 0, y: -0.5, z: 0 }), 0);
});

test("a wall (top 0.8 m above the floor) does not count when standing on the floor", () => {
  const wall = { type: "box", x: 0, y: 0.4, z: 0, w: 0.3, h: 0.8, d: 6, wall: true };
  const w = createWorld({ player, pieces: [wall] });
  assert.equal(w.distanceToEdge({ x: 0, y: 0, z: 0 }), 0);
});

test("higher piece next to a lower one is ignored when feet are on the lower one", () => {
  const high = { type: "box", x: 6, y: 1, z: 0, w: 6, h: 2, d: 6 }; // top at y = 2
  const w = createWorld({ player, pieces: [floor, high] });
  near(w.distanceToEdge({ x: 2.8, y: 0, z: 0 }), 0.2, "low piece edge, high piece ignored");
});

test("abutting pieces at the same height count the shared seam as an edge (conservative)", () => {
  const left = { type: "box", x: 0, y: -0.5, z: 0, w: 6, h: 1, d: 6 };   // x -3..3
  const right = { type: "box", x: 6, y: -0.5, z: 0, w: 6, h: 1, d: 6 };  // x 3..9
  const w = createWorld({ player, pieces: [left, right] });
  near(w.distanceToEdge({ x: 2.8, y: 0, z: 0 }), 0.2, "just left of the seam");
  near(w.distanceToEdge({ x: 6, y: 0, z: 0 }), 3, "centre of the right piece");
});

test("overlapping pieces at the same height: the best (largest) distance wins", () => {
  const a = { type: "box", x: 0, y: -0.5, z: 0, w: 6, h: 1, d: 6 };  // x -3..3
  const b = { type: "box", x: 2, y: -0.5, z: 0, w: 6, h: 1, d: 6 };  // x -1..5
  const w = createWorld({ player, pieces: [a, b] });
  near(w.distanceToEdge({ x: 0, y: 0, z: 0 }), 3, "centre, best of both");
});

// Ramp from (0, 0, 0) up to (10, 4, 0), 4 m wide (z -2..2). Its surface is y = 0.4 * x.
const ramp = { type: "ramp", from: { x: 0, y: 0, z: 0 }, to: { x: 10, y: 4, z: 0 }, w: 4, h: 1 };

test("ramp: centre of the slope is 2 m from either long side", () => {
  const w = createWorld({ player, pieces: [ramp] });
  near(w.distanceToEdge({ x: 5, y: 2, z: 0 }), 2, "ramp centre");
});

test("ramp: near a long side returns the gap to that side", () => {
  const w = createWorld({ player, pieces: [ramp] });
  near(w.distanceToEdge({ x: 5, y: 2, z: 1.9 }), 0.1, "near +z side");
  near(w.distanceToEdge({ x: 5, y: 2, z: -1.5 }), 0.5, "0.5 m from -z side");
});

test("ramp: only the long sides count, the low and high ends do not", () => {
  const w = createWorld({ player, pieces: [ramp] });
  near(w.distanceToEdge({ x: 0.5, y: 0.2, z: 0 }), 2, "near the low end");
  near(w.distanceToEdge({ x: 9.9, y: 3.96, z: 0 }), 2, "near the high end");
});

test("ramp: feet not on the slope surface (more than 0.3 m off) gives 0", () => {
  const w = createWorld({ player, pieces: [ramp] });
  assert.equal(w.distanceToEdge({ x: 5, y: 0, z: 0 }), 0, "feet at floor level, slope is at 2");
});

test("ramp: outside its x range gives 0", () => {
  const w = createWorld({ player, pieces: [ramp] });
  assert.equal(w.distanceToEdge({ x: -1, y: 0, z: 0 }), 0);
  assert.equal(w.distanceToEdge({ x: 11, y: 4, z: 0 }), 0);
});

test("ramp: works the same when the ramp runs from high to low", () => {
  const down = { type: "ramp", from: { x: 10, y: 4, z: 0 }, to: { x: 0, y: 0, z: 0 }, w: 4, h: 1 };
  const w = createWorld({ player, pieces: [down] });
  near(w.distanceToEdge({ x: 5, y: 2, z: 0 }), 2, "ramp centre, reversed");
  near(w.distanceToEdge({ x: 5, y: 2, z: -1.8 }), 0.2, "near a side, reversed");
});

test("distanceToEdge does not move the position it is given", () => {
  const w = createWorld({ player, pieces: [floor] });
  const pos = { x: 1, y: 0, z: 1 };
  w.distanceToEdge(pos);
  assert.deepEqual(pos, { x: 1, y: 0, z: 1 });
});
