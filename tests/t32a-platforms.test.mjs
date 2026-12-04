// T32a checks for moving platforms after the guard was removed (owner decision 2026-12-03/04):
//   - a 45-degree yawed platform is solid only along its rotated axes and can be ridden;
//   - stepping off mid-gap falls, and the last safe point is static ground before the gap (main.js rule);
//   - a landing LAND_PAD (0.25 m) past a platform edge still lands, while groundHeight() shows the true surface;
//   - the natural-path movingPlatform at a non-quarter-turn yaw emits `yaw` and a PW x P platform.
// Pure logic only (src/world/collision.js, src/logic/*, src/world/setpieces/*). Run: node --test tests/t32a-platforms.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { movingPlatform } from "../src/world/setpieces/moving.js";
import { movingPlatform as naturalMovingPlatform } from "../src/world/setpieces/natural.js";
import { createController, step } from "../src/logic/controller.js";
import { createSafeGround, noteGrounded, safePoint } from "../src/logic/safeGround.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const DT = 1 / 120;
const YAW45 = Math.PI / 4;

// A 3 x 3 platform (w along local x, d along local z) that does not move (from = to).
const turnedDef = (yaw, at = { x: 0, y: 0, z: 0 }) => ({
  from: { ...at }, to: { ...at }, w: 3, h: 0.4, d: 3, period: 6, pause: 0.8, phase: 0, yaw,
});

test("t32a: a 45-degree yawed platform is solid only along its rotated axes", () => {
  const w = createWorld({ player: cfg.player, pieces: [], movers: [turnedDef(YAW45)] });
  // Rotated footprint reaches 1.5 * sqrt(2) = 2.12 m along world x and z, but not diagonally past its corners.
  assert.equal(w.onMover({ x: 2.05, y: 0, z: 0 }), true, "2.05 m out along world x (rotated axis reaches 2.12 m)");
  assert.equal(w.onMover({ x: 0, y: 0, z: 2.05 }), true, "2.05 m out along world z");
  assert.equal(w.onMover({ x: 2.2, y: 0, z: 0 }), false, "2.2 m out along world x is past the rotated edge");
  assert.equal(w.onMover({ x: 1.5, y: 0, z: 1.5 }), false, "world corner (1.5, 1.5) is outside the rotated box");
  assert.equal(w.groundHeight(1.5, 1.5, 0), -Infinity, "public groundHeight: no ground at the axis-aligned corner");
  assert.equal(w.groundHeight(2.0, 0, 0), 0, "public groundHeight: ground along the rotated axis");
});

test("t32a: a 45-degree yawed platform can be ridden (carried along its slide)", () => {
  // Slides +z from z=0 to z=3 (travel 3 m, 2.2 s of sliding after the 0.8 s pause).
  const def = { ...turnedDef(YAW45), to: { x: 0, y: 0, z: 3 } };
  const w = createWorld({ player: cfg.player, pieces: [], movers: [def] });
  const pos = { x: 0, y: 0, z: 0 };
  let res = null;
  for (let t = 0; t <= 3.0 + 1e-9; t += DT) res = w.update(t, pos);
  assert.equal(res.onMoving, true, "still standing on the yawed platform at the end");
  assert.ok(Math.abs(pos.z - 3) < 1e-6, `carried to z=${pos.z}`);
  assert.equal(pos.y, 0, "height unchanged while carried");
});

// Walks with the real controller (gravity, jump rules), one fixed DT step at a time, in the bots' order.
function stepWith(w, pos, ctrl, t, input) {
  w.update(t, pos);
  const out = step(ctrl, input, DT, w.groundedAt(pos));
  w.move(pos, out.vx, out.vy, out.vz, DT);
  return out;
}

test("t32a: stepping off mid-gap falls; the last safe point is static ground before the gap", () => {
  // Same layout as movers-collision.test.mjs: lead floor z 0..3, platform z 3..6 at the start, tail floor z 9..12.
  const piece = movingPlatform({}, { x: 0, y: 0, z: 0, yaw: 0 });
  const w = createWorld({ player: cfg.player, pieces: piece.pieces, movers: piece.movers });
  const ctrl = createController(cfg);
  const sg = createSafeGround();
  const pos = { x: 0, y: 0, z: 1 };
  const still = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false };
  const walk = (mx, mz) => ({ ...still, moveX: mx, moveY: mz });
  let t = 0;
  // main.js rule: after each step, while grounded and vy <= 0, remember safe ground (noteGrounded decides).
  const tick = (input) => {
    const out = stepWith(w, pos, ctrl, t, input);
    if (out.vy <= 0 && w.groundedAt(pos)) noteGrounded(sg, pos, w.distanceToEdge(pos), w.onMover(pos), t);
    t += DT;
  };
  // Walk +z from the lead floor onto the platform (it is still in its first pause), then stop on it.
  while (pos.z < 3.5 && t < 5) tick(walk(0, 4));
  assert.equal(w.onMover(pos), true, `on the platform at z=${pos.z.toFixed(2)}`);
  while (t < 1.5) tick(still); // the platform slides +z and carries her
  assert.equal(w.onMover(pos), true, "still on the platform after the slide started");
  const zAtStep = pos.z;
  assert.ok(zAtStep > 3 && zAtStep < 9, `stepping off over the gap (z=${zAtStep.toFixed(2)})`);
  // Step off the open side (+x) mid-gap.
  for (let i = 0; i < 2 * 120 && pos.y >= -1; i++) tick(walk(4, 0));
  assert.ok(pos.y < -1, `fell into the gap (y=${pos.y.toFixed(2)})`);
  const safe = safePoint(sg);
  assert.ok(safe, "a safe point was stored");
  assert.ok(safe.z >= 1 && safe.z <= 2.4 + 1e-6, `safe point is on the lead floor, >= 0.6 m from its far edge (z=${safe.z})`);
  assert.equal(safe.y, 0, "safe point is at floor height");
  assert.equal(w.onMover(safe), false, "safe point is static ground, not a platform");
});

test("t32a: a landing 0.25 m past a platform edge still lands; groundHeight() shows the true surface", () => {
  // Static platform: top at y=0, x -1.5..1.5, z 3..6. Edge at x=1.5. Body radius 0.35.
  const w = createWorld({ player: cfg.player, pieces: [], movers: [turnedDef(0, { x: 0, y: 0, z: 4.5 })] });
  // The true surface stops at edge + radius (x = 1.85); the landing tolerance adds LAND_PAD (0.25) on top.
  assert.equal(w.groundHeight(1.95, 4.5, 0.05), -Infinity, "public groundHeight: no surface at x=1.95 (true surface)");
  assert.equal(w.groundHeight(1.75, 4.5, 0.05), 0, "public groundHeight: surface at x=1.75 (inside the radius)");

  // Drop straight down from 0.5 m above the top at the given x; returns the feet afterwards.
  const drop = (x) => {
    const pos = { x, y: 0.5, z: 4.5 };
    for (let i = 0; i < 240; i++) {
      w.move(pos, 0, -4, 0, DT);
      if (pos.y <= 0 && w.groundedAt(pos)) break; // landed
      if (pos.y < -2) break; // fell through
    }
    return pos;
  };
  const near = drop(1.95);
  assert.equal(near.y, 0, `landed on the platform top (y=${near.y.toFixed(3)})`);
  assert.equal(w.groundedAt(near), true, "grounded at x=1.95 (0.45 m past the edge)");
  const edge = drop(2.05); // edge + radius + LAND_PAD - 0.05
  assert.equal(edge.y, 0, `still lands at x=2.05 (y=${edge.y.toFixed(3)})`);
  const far = drop(2.2); // past edge + radius + LAND_PAD
  assert.ok(far.y < -1, `falls at x=2.2 (y=${far.y.toFixed(2)})`);
});

test("t32a: natural movingPlatform at a non-quarter-turn yaw emits yaw and a PW x P platform", () => {
  const q = naturalMovingPlatform({ platform: 4, platformWidth: 2.5 }, { x: 0, y: 0, z: 0, yaw: YAW45 });
  const m = q.movers[0];
  assert.ok(Math.abs(m.yaw - YAW45) < 1e-6, `yaw emitted (${m.yaw})`);
  assert.equal(m.w, 2.5, "w = platformWidth (across the path, local x)");
  assert.equal(m.d, 4, "d = platform (along the path, local z)");

  const flat = naturalMovingPlatform({ platform: 4, platformWidth: 2.5 }, { x: 0, y: 0, z: 0, yaw: 0 }).movers[0];
  assert.equal("yaw" in flat, false, "yaw 0 (quarter turn) emits no yaw");
  assert.equal(flat.w, 2.5, "yaw 0: w = platformWidth");
  assert.equal(flat.d, 4, "yaw 0: d = platform");

  const quarter = naturalMovingPlatform({ platform: 4, platformWidth: 2.5 }, { x: 0, y: 0, z: 0, yaw: Math.PI / 2 }).movers[0];
  assert.equal("yaw" in quarter, false, "quarter turn emits no yaw");
  assert.equal(quarter.w, 4, "quarter turn along x: w = platform");
  assert.equal(quarter.d, 2.5, "quarter turn along x: d = platformWidth");
});
