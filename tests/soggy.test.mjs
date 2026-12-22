// T136b: the soggy biscuit raft (src/logic/soggy.js) and the new mover options it rides on (src/logic/movers.js: sog, drift, over / lift).
//   - states idle -> wobble -> sink -> under -> rise -> idle with SOGGY's timings; the count only runs while she stands on it, leaving resets it;
//   - platformAt lowers a soggy raft by its depth; collision.js carries a rider down with it (under killY), and it always comes back up;
//   - drift: one way at a steady speed, under the water at both ends; over / lift: up onto a raft deck while their footprints meet;
//   - without the new options a platform moves exactly as before.
// Run: node --test tests/soggy.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SOGGY, createSoggy, attachSoggies, stepSoggy, onSoggy, resetSoggy, soggyTimes } from "../src/logic/soggy.js";
import { platformAt, platformProgress, overLift } from "../src/logic/movers.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const RAFT = { from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 }, w: 4, h: 0.4, d: 4, period: 6, pause: 0.8, phase: 0, soggy: true };
const DT = 1 / 60;

// Runs the state for `secs` with the feet on (or off) the raft; returns the events with their times.
function run(def, secs, feetOn, t0 = 0) {
  const evs = [];
  for (let t = t0; t < t0 + secs - 1e-9; t += DT) {
    const top = platformAt(def, t);
    const feet = typeof feetOn === "function" ? feetOn(t, top) : feetOn ? { x: top.x, y: top.y, z: top.z } : null;
    const ev = stepSoggy(def.sog, def, DT, feet, top);
    if (ev) evs.push([ev, +(t + DT).toFixed(3)]);
  }
  return evs;
}

test("soggy: SOGGY timings (about 2 s calm, then a 1 s wobble, a 1 s sink, 1.5 s under, a 1 s rise), deep enough to drop a rider under the river", () => {
  assert.ok(SOGGY.calm >= 1.5 && SOGGY.calm <= 2.5, "wobbles about 2 s after she lands");
  assert.ok(SOGGY.wobble >= 0.8, "a clear warning");
  assert.ok(Math.abs(SOGGY.sink - 1) < 0.01 && Math.abs(SOGGY.under - 1.5) < 0.01 && SOGGY.rise > 0);
  assert.ok(SOGGY.depth - cfg.player.height / 2 > 2.4 - 0.6, "sinks well under the caramel: her centre ends under killY (Spoke 1: top -0.6, killY -2.4; main.js tests the feet + half her height)");
  assert.deepEqual(soggyTimes({ soggy: { calm: 3 } }).calm, 3, "a def can override a timing");
  assert.deepEqual(soggyTimes({ soggy: true }), SOGGY);
});

test("soggy: idle while nobody stands on it; then idle -> wobble -> sink -> under -> rise -> idle, every step on time", () => {
  const def = { ...RAFT };
  def.sog = createSoggy(def);
  assert.deepEqual(run(def, 10, false), [], "no one on it: it just floats");
  assert.equal(def.sog.phase, "idle");
  const evs = run(def, 10, true, 10);
  const at = (e) => evs.find((x) => x[0] === e)[1] - 10;
  assert.deepEqual(evs.slice(0, 4).map((e) => e[0]), ["wobble", "sink", "rise", "up"]);
  assert.ok(Math.abs(at("wobble") - SOGGY.calm) < 0.03);
  assert.ok(Math.abs(at("sink") - SOGGY.calm - SOGGY.wobble) < 0.03);
  assert.ok(Math.abs(at("rise") - SOGGY.calm - SOGGY.wobble - SOGGY.sink - SOGGY.under) < 0.03);
  assert.ok(Math.abs(at("up") - SOGGY.calm - SOGGY.wobble - SOGGY.sink - SOGGY.under - SOGGY.rise) < 0.03);
});

test("soggy: hopping off before the wobble resets the count; once it wobbles it sinks even after she leaves", () => {
  const def = { ...RAFT };
  def.sog = createSoggy(def);
  // on for 1.5 s, off for 0.5 s, on again 1.5 s: never 1.8 s in a row
  const feet = (t, top) => ((t % 2) < 1.5 ? { x: top.x, y: top.y, z: top.z } : null);
  assert.deepEqual(run(def, 6, feet), [], "short visits never start the wobble");
  const evs = run(def, SOGGY.calm + 0.2, true, 6); // lands and stays: wobble
  assert.equal(evs[0][0], "wobble");
  const after = run(def, 4, false, 6 + SOGGY.calm + 0.2); // hops off: it still sinks and comes back
  assert.deepEqual(after.map((e) => e[0]), ["sink", "rise"]);
});

test("soggy: the numbers the platform and the drawing read (depth, soak, shake); platformAt lowers the top, then it is back exactly", () => {
  const def = { ...RAFT };
  def.sog = createSoggy(def);
  let deepest = 0, wobbleShake = 0, soakMax = 0, prevDy = 0, smooth = true;
  for (let t = 0; t < 7; t += DT) {
    const top = platformAt(def, t);
    stepSoggy(def.sog, def, DT, { x: top.x, y: top.y, z: top.z }, top);
    const s = def.sog;
    if (Math.abs(s.dy - prevDy) > 0.1) smooth = false; // never jumps (eased), except it never needs to
    prevDy = s.dy;
    deepest = Math.max(deepest, s.dy); soakMax = Math.max(soakMax, s.soak);
    if (s.phase === "wobble") wobbleShake = Math.max(wobbleShake, s.shake);
    assert.ok(Math.abs(platformAt(def, t).y - (RAFT.from.y - s.dy)) < 1e-9, "platformAt follows the depth");
  }
  assert.ok(smooth, "it sinks and rises smoothly (<= 0.1 m a frame)");
  assert.ok(Math.abs(deepest - SOGGY.depth) < 1e-9, "all the way down");
  assert.ok(wobbleShake > 0.02 && soakMax === 1, "shakes and turns soggy-dark while it warns");
  resetSoggy(def.sog);
  assert.equal(platformAt(def, 0).y, 0);
  assert.equal(def.sog.phase, "idle");
});

test("soggy: onSoggy = centre over the footprint at its current top; attachSoggies gives a fresh state to soggy defs only", () => {
  const top = { x: 0, y: 0, z: 0 };
  assert.equal(onSoggy(RAFT, { x: 1.9, y: 0, z: -1.9 }, top), true);
  assert.equal(onSoggy(RAFT, { x: 2.1, y: 0, z: 0 }, top), false, "beside it");
  assert.equal(onSoggy(RAFT, { x: 0, y: 0.5, z: 0 }, top), false, "jumping above it");
  assert.equal(onSoggy({ ...RAFT, yaw: Math.PI / 4 }, { x: 2.5, y: 0, z: 0 }, top), true, "turned: its corner reaches out");
  const plain = { ...RAFT, soggy: undefined }, wet = { ...RAFT };
  const list = attachSoggies([plain, wet, null]);
  assert.deepEqual(list, [wet]);
  assert.equal(plain.sog, undefined);
  assert.equal(wet.sog.phase, "idle");
});

test("soggy: standing on it in the real collision world: she rides it down under killY (a fall: back to the last safe spot); it comes back up", () => {
  const def = { ...RAFT, from: { x: 0, y: -0.6, z: 0 }, to: { x: 0, y: -0.6, z: 0 } };
  const [d] = attachSoggies([def]);
  const world = createWorld({ player: cfg.player, pieces: [], movers: [d] });
  const ctrl = createController(cfg);
  const pos = { x: 0.5, y: -0.6, z: -0.5 }, killY = -2.4;
  let fellAt = null, t = 0;
  for (; t < 12; t += DT) {
    stepSoggy(d.sog, d, DT, fellAt === null ? pos : null, platformAt(d, t));
    world.update(t, pos);
    if (fellAt === null) {
      const out = step(ctrl, { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false }, DT, world.groundedAt(pos));
      world.move(pos, out.vx, out.vy, out.vz, DT);
      if (pos.y + cfg.player.height / 2 < killY) fellAt = t; // main.js: the player's centre under killY
    }
  }
  assert.ok(fellAt !== null, "she went under with it");
  assert.ok(fellAt > SOGGY.calm + SOGGY.wobble && fellAt < SOGGY.calm + SOGGY.wobble + SOGGY.sink + 0.1, `under killY at ${fellAt.toFixed(2)} s`);
  assert.equal(d.sog.phase, "idle", "afloat again");
  assert.ok(Math.abs(platformAt(d, t).y + 0.6) < 1e-9);
});

test("movers: drift = one way at a steady speed, under the water at both ends; over / lift = up onto a raft deck; plain platforms unchanged", () => {
  const log = { from: { x: -10, y: 0, z: 0 }, to: { x: 10, y: 0, z: 0 }, w: 0.7, h: 0.8, d: 2.4, period: 10, pause: 0, phase: 0, drift: { sink: 1.4, edge: 0.1 } };
  assert.equal(platformProgress(log, 2.5), 0.25);
  assert.equal(platformProgress(log, 12.5), 0.25, "loops");
  assert.ok(Math.abs(platformAt(log, 0).y + 1.4) < 1e-9 && Math.abs(platformAt(log, 9.999).y + 1.4) < 1e-3, "under at both ends");
  assert.equal(platformAt(log, 5).y, 0, "afloat in the middle");
  assert.ok(platformAt(log, 0.5).y < 0 && platformAt(log, 0.5).y > -1.4, "rising");
  const raft = { from: { x: 0, y: -0.2, z: 0 }, to: { x: 0, y: -0.2, z: 0 }, w: 3, h: 0.4, d: 4, period: 6, pause: 0.8, phase: 0 };
  const over = { ...log, over: [raft], lift: 0.5 };
  assert.equal(platformAt(over, 5).y, 0.5, "on the deck while they overlap");
  assert.equal(platformAt(over, 2).y, 0, "away from it: afloat");
  assert.ok(overLift(over, { x: 1.85 + 0.3, z: 0 }, 0) > 0 && overLift(over, { x: 1.85 + 0.3, z: 0 }, 0) < 1, "easing up as it comes near");
  // a plain platform: exactly the T28 motion
  const plain = { from: { x: 0, y: 0, z: 0 }, to: { x: 3, y: 0, z: 0 }, w: 2, h: 0.4, d: 2, period: 6, pause: 0.8, phase: 0 };
  for (const [t, k] of [[0, 0], [0.8, 0], [1.9, 0.5], [3, 1], [3.8, 1], [4.9, 0.5]]) assert.ok(Math.abs(platformProgress(plain, t) - k) < 1e-9, `t ${t}`);
  const p = platformAt(plain, 1.9);
  assert.ok(Math.abs(p.x - 1.5) < 1e-9 && p.y === 0 && p.z === 0);
});
