// T28 pure motion checks: src/logic/movers.js (platform slide, rolling log phases, hold, hit, touch) and the
// set pieces that make the defs (src/world/setpieces/moving.js). No Babylon, no DOM.
// The expected numbers are written out by hand from the design: pause 0.8 s, period 4-6 s, slide 1.5 m/s max,
// roll warn 1.5 s, roll speed <= 3 m/s, hold 3 m, touch = feet below 1.7 x log radius.
// Run: node --test tests/movers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MOVER, ROLL, platformAt, platformProgress, platformSpeed, travelTime,
  createRoller, stepRoller, hitRoller, rollerTouches,
} from "../src/logic/movers.js";
import { movingPlatform, rollingLane } from "../src/world/setpieces/moving.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const ORIGIN = { x: 0, y: 0, z: 0, yaw: 0 };
const DT = 1 / 120;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, want ${b} (tol ${tol})`);

// Hand-written platform: from z=4.5 to z=7.5 (3 m slide), period 6, pause 0.8 -> slide time 2.2 s.
const PDEF = { from: { x: 0, y: 0, z: 4.5 }, to: { x: 0, y: 0, z: 7.5 }, w: 3, h: 0.4, d: 3, period: 6, pause: 0.8, phase: 0 };

test("movers: constants match the design (pause 0.8, period 4-6, 1.5 m/s, warn 1.5 s, roll <= 3 m/s, hold 3 m)", () => {
  assert.equal(MOVER.pause, 0.8);
  assert.equal(MOVER.minPeriod, 4);
  assert.equal(MOVER.maxPeriod, 6);
  assert.equal(MOVER.maxSpeed, 1.5);
  assert.equal(ROLL.warn, 1.5);
  assert.equal(ROLL.maxSpeed, 3);
  assert.equal(ROLL.hold, 3);
});

// ---- moving platform motion ----

test("platform: progress is 0 during the first 0.8 s pause at the start", () => {
  for (const t of [0, 0.2, 0.5, 0.79]) {
    assert.equal(platformProgress(PDEF, t), 0, `progress at t=${t}`);
    assert.deepEqual(platformAt(PDEF, t), { x: 0, y: 0, z: 4.5 }, `position at t=${t}`);
  }
});

test("platform: slides linearly from 0.8 s to 3.0 s (progress = (t - 0.8) / 2.2)", () => {
  assert.equal(travelTime(PDEF), 2.2);
  for (let i = 0; i <= 22; i++) {
    const t = 0.8 + i * 0.1;
    const want = Math.min(1, i * 0.1 / 2.2);
    near(platformProgress(PDEF, t), want, 1e-9, `progress at t=${t.toFixed(2)}`);
    near(platformAt(PDEF, t).z, 4.5 + 3 * want, 1e-9, `z at t=${t.toFixed(2)}`);
  }
  near(platformAt(PDEF, 1.9).z, 6.0, 1e-9, "midpoint of the slide is z=6");
});

test("platform: waits 0.8 s at the far end, then slides back linearly to the start", () => {
  for (const t of [3.0, 3.3, 3.79]) assert.equal(platformProgress(PDEF, t), 1, `far-end pause at t=${t}`);
  for (let j = 0; j <= 22; j++) {
    const t = 3.8 + j * 0.1;
    const want = Math.max(0, 1 - j * 0.1 / 2.2);
    near(platformProgress(PDEF, t), want, 1e-9, `return at t=${t.toFixed(2)}`);
  }
  assert.equal(platformProgress(PDEF, 6.0), 0, "back at the start when one period has passed");
});

test("platform: the motion repeats every period (t, t + period, t - period, t + 2 periods)", () => {
  for (let t = 0; t < 6; t += 0.05) {
    const p = platformProgress(PDEF, t);
    near(platformProgress(PDEF, t + 6), p, 1e-9, `t+period at ${t.toFixed(2)}`);
    near(platformProgress(PDEF, t - 6), p, 1e-9, `t-period at ${t.toFixed(2)}`);
    near(platformProgress(PDEF, t + 12), p, 1e-9, `t+2 periods at ${t.toFixed(2)}`);
  }
});

test("platform: phase shifts the cycle (phase 2 at t=0 equals phase 0 at t=2)", () => {
  const shifted = { ...PDEF, phase: 2 };
  for (const t of [0, 0.4, 1.1, 2.7]) {
    near(platformProgress(shifted, t), platformProgress(PDEF, t + 2), 1e-9, `phase at t=${t}`);
  }
});

test("platform: speed is 1.36 m/s for the default platform and never above 1.5 m/s", () => {
  near(platformSpeed(PDEF), 3 / 2.2, 1e-9, "hand-made platform speed");
  assert.ok(platformSpeed(PDEF) <= MOVER.maxSpeed);
});

test("platform: movingPlatform sweep keeps period in 4-6 s and slide speed <= 1.5 m/s", () => {
  const periods = [-1, 0, 3, 4, 4.5, 5, 5.5, 6, 7, 20];
  const travels = [0, 0.5, 1, 2.5, 3, 5, 10, 50];
  const phases = [0, 1.7];
  let n = 0;
  for (const period of periods) for (const travel of travels) for (const phase of phases) {
    const out = movingPlatform({ period, travel, phase }, ORIGIN);
    const def = out.movers[0];
    n++;
    assert.ok(def.period >= MOVER.minPeriod && def.period <= MOVER.maxPeriod, `period ${def.period} for request ${period}`);
    assert.equal(def.pause, MOVER.pause, "pause");
    const v = platformSpeed(def);
    assert.ok(v <= MOVER.maxSpeed + 1e-6, `speed ${v} for period ${period}, travel ${travel}`);
    assert.ok(v > 0, "platform moves");
    assert.equal(platformProgress(def, -def.phase), 0, "at its start when the cycle clock is at 0 (phase-adjusted)");
  }
  console.log(`# movers: movingPlatform sweep checked ${n} parameter sets`);
});

test("platform: movingPlatform default is a 3 m slide over a 6 s period at about 1.36 m/s", () => {
  const def = movingPlatform({}, ORIGIN).movers[0];
  assert.equal(def.period, 6);
  assert.equal(def.from.z, 4.5);
  assert.equal(def.to.z, 7.5);
  near(platformSpeed(def), 3 / 2.2, 1e-6, "default speed");
});

// ---- rolling log ----

const LANE = rollingLane({ length: 16 }, ORIGIN).rollers[0];

// Steps a roller until its phase equals `phase` (at most `maxS` s). Returns the roller.
function advanceUntil(r, def, phase, feet = null, maxS = 60) {
  for (let i = 0; i < maxS / DT; i++) {
    if (r.phase === phase) return r;
    stepRoller(r, def, DT, feet);
  }
  throw new Error(`roller never reached phase "${phase}"`);
}
function stepFor(r, def, seconds, feet = null) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) stepRoller(r, def, DT, feet);
  return r;
}

test("rolling lane: phases run warn 1.5 s -> roll -> pop -> rest 2 s -> warn again", () => {
  const def = LANE;
  const r = createRoller(def);
  const seq = [];
  let last = null;
  for (let i = 0; i < 30 / DT; i++) {
    stepRoller(r, def, DT, null);
    if (r.phase !== last) { seq.push({ phase: r.phase, start: (i + 1) * DT }); last = r.phase; }
  }
  assert.deepEqual(seq.slice(0, 5).map((s) => s.phase), ["warn", "roll", "pop", "rest", "warn"]);
  const dur = (i) => seq[i + 1].start - seq[i].start;
  near(dur(0), ROLL.warn, 2 * DT, "warn lasts 1.5 s");
  near(dur(1), (def.from.z - def.to.z) / def.speed, 2 * DT, "roll lasts length / speed (14.2 m at 2 m/s)");
  near(dur(2), ROLL.pop, 2 * DT, "pop lasts 0.35 s");
  near(dur(3), def.rest, 2 * DT, "rest lasts the lane's rest (2 s)");
});

test("rolling lane: the log is shown and alive while shaking, then rolls from the far end toward the start", () => {
  const def = LANE;
  const r = createRoller(def);
  stepFor(r, def, 0.5);
  assert.equal(r.phase, "warn");
  assert.equal(r.alive, true, "alive while shaking (can be shot)");
  assert.equal(r.z, def.from.z, "shakes at the far end");
  advanceUntil(r, def, "roll");
  assert.equal(r.alive, true);
  // 3.55 s into the roll at 2 m/s = 7.1 m, halfway along the 14.2 m lane.
  stepFor(r, def, 3.55 - DT);
  near(r.z, 7.7, 0.1, "halfway down the lane");
  assert.ok(r.z < def.from.z && r.z > def.to.z, "moving toward the start");
});

test("rolling lane: no new log is released while Mikoy stands within 3 m of the spawn spot", () => {
  const def = LANE;
  const r = createRoller(def);
  const close = { x: 1, y: 0, z: def.from.z };    // 1 m from where logs appear
  stepFor(r, def, 20, close);
  assert.equal(r.phase, "rest", "rest is held (no warning starts) while Mikoy is near");
  assert.equal(r.alive, false);
});

test("rolling lane: a warning already shaking is held too, and resumes when Mikoy walks away", () => {
  const def = LANE;
  const r = createRoller(def);
  stepFor(r, def, 0.2);                            // now warning
  assert.equal(r.phase, "warn");
  stepFor(r, def, 6, { x: 0, y: 0, z: def.from.z - 2 }); // 2 m from the spot
  assert.equal(r.phase, "warn", "still shaking, not rolling, while Mikoy is near");
  stepFor(r, def, 1, { x: 0, y: 0, z: 0 });        // walked away to the start of the lane
  assert.equal(r.phase, "roll", "rolls once Mikoy is clear");
});

test("rolling lane: the hold is not applied 3.5 m away or when Mikoy is 2.5 m above the spot", () => {
  const far = createRoller(LANE);
  stepFor(far, LANE, 3, { x: 0, y: 0, z: LANE.from.z - 3.5 });
  assert.equal(far.phase, "roll", "3.5 m away does not hold");
  const high = createRoller(LANE);
  stepFor(high, LANE, 3, { x: 0, y: 2.5, z: LANE.from.z });
  assert.equal(high.phase, "roll", "2.5 m above the spot does not hold");
});

test("rolling lane: a shot defeats a live log once, then it is ignored", () => {
  const def = LANE;
  const r = advanceUntil(createRoller(def), def, "roll");
  assert.equal(hitRoller(r), "defeated");
  assert.equal(r.phase, "pop");
  assert.equal(r.alive, false);
  assert.equal(r.popped, "shot");
  assert.equal(hitRoller(r), "ignored", "second shot on the same log");
});

test("rolling lane: a shot on a shaking log defeats it; a shot on a resting or popped log is ignored", () => {
  const def = LANE;
  const warn = advanceUntil(createRoller(def), def, "warn");
  assert.equal(hitRoller(warn), "defeated", "shaking log can be shot");
  const rest = createRoller(def);
  stepFor(rest, def, 0.1, { x: 0, y: 0, z: def.from.z });
  assert.equal(rest.phase, "rest");
  assert.equal(hitRoller(rest), "ignored", "resting (no log) cannot be shot");
});

test("rolling lane: after a shot the next log comes around again (not stuck popped)", () => {
  const def = LANE;
  const r = advanceUntil(createRoller(def), def, "roll");
  hitRoller(r);
  stepFor(r, def, ROLL.pop + def.rest + 0.5);
  assert.equal(r.phase, "warn");
  assert.equal(r.alive, true);
});

test("rolling lane: rollerTouches is true only for a rolling log whose body reaches the feet", () => {
  const def = LANE;
  const r = advanceUntil(createRoller(def), def, "roll");
  stepFor(r, def, 3.55 - 0.02);          // log centre at about z=7.7, x=0
  const feetOn = { x: 0, y: 0, z: r.z };
  assert.equal(rollerTouches(r, def, feetOn, cfg.player), true, "feet on the log's line");
  assert.equal(rollerTouches(r, def, { x: 0, y: 0, z: r.z + 0.4 }, cfg.player), true, "feet 0.4 m along still touches");
  assert.equal(rollerTouches(r, def, { x: 0, y: 0, z: r.z + 0.8 }, cfg.player), false, "feet 0.8 m along clears");
  assert.equal(rollerTouches(r, def, { x: 2.0, y: 0, z: r.z }, cfg.player), true, "near the lane edge still touches");
  assert.equal(rollerTouches(r, def, { x: 2.8, y: 0, z: r.z }, cfg.player), false, "beyond the lane width clears");
  assert.equal(rollerTouches(r, def, { x: 0, y: 0.5, z: r.z }, cfg.player), true, "feet 0.5 m up still touches (low jump)");
  assert.equal(rollerTouches(r, def, { x: 0, y: 0.9, z: r.z }, cfg.player), false, "feet 0.9 m up clears the log");
});

test("rolling lane: rollerTouches is false while the log is shaking, resting or popped", () => {
  const def = LANE;
  const warn = advanceUntil(createRoller(def), def, "warn");
  assert.equal(rollerTouches(warn, def, { x: 0, y: 0, z: warn.z }, cfg.player), false, "shaking log");
  const r = advanceUntil(createRoller(def), def, "roll");
  hitRoller(r);
  assert.equal(rollerTouches(r, def, { x: 0, y: 0, z: r.z }, cfg.player), false, "popped log");
});

test("rolling lane sweep: speed clamped to 1-3 m/s, lane 10-40 m, log starts 1.2 m before the end", () => {
  for (const speed of [-2, 0, 0.5, 1, 2, 3, 3.5, 9]) {
    const d = rollingLane({ speed }, ORIGIN).rollers[0];
    assert.ok(d.speed >= ROLL.minSpeed && d.speed <= ROLL.maxSpeed, `speed ${d.speed} for request ${speed}`);
  }
  for (const length of [-5, 0, 10, 16, 40, 60]) {
    const out = rollingLane({ length }, ORIGIN);
    const L = Math.min(40, Math.max(10, length));
    const d = out.rollers[0];
    near(d.from.z, L - 1.2, 1e-6, `log starts 1.2 m before the end for length ${length}`);
    near(d.to.z, 0.6, 1e-6, "log pops 0.6 m in from the start");
    assert.ok(d.rest >= 1 && d.rest <= 10, `rest ${d.rest}`);
  }
});
