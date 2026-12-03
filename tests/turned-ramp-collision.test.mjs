// T23 collision for ramps that do not run along x (src/world/collision.js, ramps in any x/z direction).
// Ramp-only worlds, so only the ramp is walkable. Expected values are worked out by hand: a ramp
// from (0,0,0) to (0,2,10) is 10 m long with a 2 m rise, so the surface is y = 0.2 * z for z in 0..10.
// The collision is checked along +z, -z and -x. The x ramp is covered by the existing collision tests.
// Run: node --test tests/turned-ramp-collision.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const R = cfg.player.radius;
const TOL = 1e-6;
const HIGH = 5; // feet well above the ramp: a surface is found, nothing is excluded for being above the feet

// A 4 m wide ramp from the origin up to (x, 2, z) with run 10 m, along the given direction.
const RAMPS = {
  "+z": { from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 2, z: 10 } },
  "-z": { from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 2, z: -10 } },
  "-x": { from: { x: 0, y: 0, z: 0 }, to: { x: -10, y: 2, z: 0 } },
};
const worldFor = (ramp) => createWorld({ player: cfg.player, pieces: [{ type: "ramp", from: ramp.from, to: ramp.to, w: 4, h: 1 }] });

// Point on the centre line `s` metres along the ramp (0..10), and the matching surface height.
function alongRamp(name, s) {
  const dir = { "+z": { x: 0, z: 1 }, "-z": { x: 0, z: -1 }, "-x": { x: -1, z: 0 } }[name];
  return { x: dir.x * s, z: dir.z * s, y: 0.2 * s };
}

// ---- groundHeight ----

for (const name of Object.keys(RAMPS)) {
  test(`ramp ${name}: groundHeight on the centre line follows the slope (y = 0.2 per metre)`, () => {
    const w = worldFor(RAMPS[name]);
    for (const s of [1, 2.5, 5, 7.5, 9.5]) {
      const p = alongRamp(name, s);
      const g = w.groundHeight(p.x, p.z, HIGH);
      assert.ok(Math.abs(g - p.y) < TOL, `${name} s=${s}: groundHeight ${g}, expected ${p.y}`);
    }
  });

  test(`ramp ${name}: groundHeight is -Infinity beyond the low and high ends`, () => {
    const w = worldFor(RAMPS[name]);
    for (const s of [-0.5, 0, 10, 10.5]) {
      const p = alongRamp(name, s);
      assert.equal(w.groundHeight(p.x, p.z, HIGH), -Infinity, `${name} s=${s}`);
    }
  });

  test(`ramp ${name}: groundHeight stops at the ramp's half width plus the player radius`, () => {
    const w = worldFor(RAMPS[name]);
    const p = alongRamp(name, 5);
    // Sideways offset: +z ramp moves along x, -z along x, -x ramp along z. Half width 2 m + radius.
    const side = name === "-x" ? { dx: 0, dz: 1 } : { dx: 1, dz: 0 };
    const inside = 2 + R - 0.05, outside = 2 + R + 0.05;
    const gIn = w.groundHeight(p.x + side.dx * inside, p.z + side.dz * inside, HIGH);
    const gOut = w.groundHeight(p.x + side.dx * outside, p.z + side.dz * outside, HIGH);
    assert.ok(Math.abs(gIn - p.y) < TOL, `inside the reach: ${gIn}`);
    assert.equal(gOut, -Infinity, "just outside the reach");
  });
}

test("ramp +z: the surface is y = 0.2 * z at z = 5 and y = 1 at the middle", () => {
  const w = worldFor(RAMPS["+z"]);
  assert.ok(Math.abs(w.groundHeight(0, 5, HIGH) - 1) < TOL);
  assert.ok(Math.abs(w.groundHeight(0, 2, HIGH) - 0.4) < TOL);
});

test("ramp -z: the surface is y = 1 at z = -5 (heading -z)", () => {
  const w = worldFor(RAMPS["-z"]);
  assert.ok(Math.abs(w.groundHeight(0, -5, HIGH) - 1) < TOL);
  assert.ok(Math.abs(w.groundHeight(0, -2, HIGH) - 0.4) < TOL);
  assert.equal(w.groundHeight(0, 2, HIGH), -Infinity, "nothing on the +z side");
});

test("ramp -x: the surface is y = 1 at x = -5 (heading -x)", () => {
  const w = worldFor(RAMPS["-x"]);
  assert.ok(Math.abs(w.groundHeight(-5, 0, HIGH) - 1) < TOL);
  assert.ok(Math.abs(w.groundHeight(-2, 0, HIGH) - 0.4) < TOL);
  assert.equal(w.groundHeight(2, 0, HIGH), -Infinity, "nothing on the +x side");
});

test("ramp: a feet height below the surface does not count", () => {
  const w = worldFor(RAMPS["+z"]);
  // Feet at y = 0 at z = 5: the ramp top there is y = 1, more than the 0.15 m ledge above the feet.
  assert.equal(w.groundHeight(0, 5, 0), -Infinity);
});

// ---- distanceToEdge ----

test("distanceToEdge +z: centre of the ramp is 2 m from its long sides; 0.5 m from one side at x = 1.5", () => {
  const w = worldFor(RAMPS["+z"]);
  assert.ok(Math.abs(w.distanceToEdge({ x: 0, y: 1, z: 5 }) - 2) < TOL);
  assert.ok(Math.abs(w.distanceToEdge({ x: 1.5, y: 1, z: 5 }) - 0.5) < TOL);
  assert.ok(Math.abs(w.distanceToEdge({ x: -1.5, y: 1, z: 5 }) - 0.5) < TOL);
});

test("distanceToEdge -z: the same numbers on the way down (heading -z)", () => {
  const w = worldFor(RAMPS["-z"]);
  assert.ok(Math.abs(w.distanceToEdge({ x: 0, y: 1, z: -5 }) - 2) < TOL);
  assert.ok(Math.abs(w.distanceToEdge({ x: -1.5, y: 1, z: -5 }) - 0.5) < TOL);
});

test("distanceToEdge -x: centre is 2 m from the long sides, 0.5 m at z = 1.5", () => {
  const w = worldFor(RAMPS["-x"]);
  assert.ok(Math.abs(w.distanceToEdge({ x: -5, y: 1, z: 0 }) - 2) < TOL);
  assert.ok(Math.abs(w.distanceToEdge({ x: -5, y: 1, z: 1.5 }) - 0.5) < TOL);
});

test("distanceToEdge: ramp ends do not count (distance 0 at the low and high ends)", () => {
  for (const name of Object.keys(RAMPS)) {
    const w = worldFor(RAMPS[name]);
    for (const s of [0, 10]) {
      const p = alongRamp(name, s);
      assert.equal(w.distanceToEdge({ x: p.x, y: p.y, z: p.z }), 0, `${name} end s=${s}`);
    }
  }
});

test("distanceToEdge: a point more than 0.3 m above or below the surface does not use the ramp", () => {
  const w = worldFor(RAMPS["+z"]);
  assert.equal(w.distanceToEdge({ x: 0, y: 2.5, z: 5 }), 0, "well above");
  assert.equal(w.distanceToEdge({ x: 0, y: -1, z: 5 }), 0, "well below");
});

// ---- walking on the turned ramps ----

for (const name of Object.keys(RAMPS)) {
  test(`walk ${name}: walking up the ramp stays grounded and follows the slope`, () => {
    const w = worldFor(RAMPS[name]);
    const dir = { "+z": { x: 0, z: 1 }, "-z": { x: 0, z: -1 }, "-x": { x: -1, z: 0 } }[name];
    const start = alongRamp(name, 0.5);
    const pos = { x: start.x, y: start.y, z: start.z };
    const FIXED = 1 / 120;
    let notGrounded = 0, worst = 0, steps = 0;
    for (let n = 0; n < 60; n++) { // 0.5 s at 4 m/s: about 2 m up the ramp
      const m = w.move(pos, dir.x * 4, 0, dir.z * 4, FIXED);
      if (!m.grounded) notGrounded++;
      const s = Math.hypot(pos.x, pos.z);
      const expected = 0.2 * s;
      worst = Math.max(worst, Math.abs(pos.y - expected));
      steps++;
    }
    assert.equal(notGrounded, 0, `frames not grounded`);
    assert.ok(worst < 0.02, `worst height error ${worst}`);
    assert.ok(Math.hypot(pos.x, pos.z) > 2, `walked ${Math.hypot(pos.x, pos.z)} m`);
    assert.equal(steps, 60);
  });
}
