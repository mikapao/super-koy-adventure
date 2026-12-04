// T34 walk and sprint bots on the three v2 demo stages (public/stages/sections-demo.json, m2b-demo.json,
// m2a-test.json, all `"version": 2`). Each bot takes the stage from spawn to goal with the real controller
// (src/logic/controller.js), fixed-step loop (src/core/loop.js) and collision (src/world/collision.js), in the same
// order as physicsStep() in src/main.js. Surfaces come from world.groundHeight(x, z, feet) (ribbons, discs, stair
// blocks, boxes and moving platforms), so a fall is a real fall.
//
// Bot rules (the same for every stage):
//   - steer 1.2 m ahead along the assembled rail (no detours, gems and enemies are not simulated);
//   - jump when the ground ahead drops, or rises by more than 0.12 m, and hold jump for each jump;
//   - waiting for a moving platform: on static ground, when the ground 0.4 m ahead is a gap and a platform is within
//     6 m of the point 1.5 m ahead, stand still until it docks, then walk on. Without this a walking bot jumps too early.
//   - never jump while standing on a moving platform with a gap 0.4 m ahead (she may step off, but the bot does not
//     jump off the platform's open side). Mikoy may step or jump off a platform (no guard, owner decision T32a).
//   - (T32a rework) release sprint (walk speed) when a gap is within 3 m ahead, so braking does not carry her over an edge.
//   - (T32a rework) while riding a platform, hold still until it is parked at its far end (progress 1) and static
//     ground at her height is within 3 m ahead; then walk on. She stands at the platform centre, so the far edge is
//     reached only by the platform itself (a 0.3 m probe from the centre would never see the tail floor).
// Checks, per stage and per bot (walk, sprint):
//   1. no falls, and the goal is reached;
//   2. every checkpoint is lit (sections-demo, m2a-test), in order;
//   3. m2a-test: every checkpoint segment takes at least 120 s at the fastest (the sprint bot).
// Run: node --test tests/v2-demo-bots.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createLoop } from "../src/core/loop.js";
import { closestOnRail } from "../src/logic/rail.js";
import { platformAt, platformProgress } from "../src/logic/movers.js";
import { assembleStage } from "../src/world/assemble.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const MIN_SEGMENT_S = 120; // design rule: each checkpoint segment takes at least 2 minutes at the fastest
const FRAME = 1 / 60;
const LOOK_AHEAD = 1.2;    // metres along the rail the bot steers toward
const PROBE = 0.4;         // metres ahead of the feet to check for a gap or a step
const WAIT_PROBE = 1.5;    // metres ahead to check for a platform the bot should wait for
const STUCK_S = 8;         // no rail progress for this long counts as stuck
const MAX_SIM_S = 2400;    // the 5.8 km m2a-test takes about 835 s at sprint and about 1460 s at walk speed (4 m/s)

// Runs one stage with one bot. Returns the outcome, falls, the checkpoint times and the segment times.
function runBot(file, { sprint }) {
  const stage = assembleStage(read(`../public/stages/${file}`));
  const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const cum = [0];
  for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
  const RAIL_LEN = cum[cum.length - 1];
  const movers = stage.movers || [];

  // Rail point 1.2 m ahead (x, z) of the closest rail point to pos, clamped to the rail end.
  function railAhead(pos, dist) {
    const c = closestOnRail(RAIL, pos);
    const t = Math.min(RAIL_LEN, c.t + dist);
    let i = 1;
    while (i < RAIL.length - 1 && cum[i] < t) i++;
    const a = RAIL[i - 1], b = RAIL[i];
    const len = cum[i] - cum[i - 1] || 1;
    const f = Math.max(0, Math.min(1, (t - cum[i - 1]) / len));
    return { x: a[0] + (b[0] - a[0]) * f, z: a[2] + (b[2] - a[2]) * f, t: c.t };
  }

  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers });
  const ctrl = createController(cfg);
  const loop = createLoop();
  const pos = { x: stage.spawn.x, y: stage.spawn.y + 0.05, z: stage.spawn.z }; // main.js respawn: feet 0.05 above the spawn
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true, sprint };
  const cps = stage.checkpoints;
  const cpTime = cps.map(() => null);
  const goal = stage.goal;
  const goalR = goal.radius ?? 1.5, goalH = goal.height ?? 2; // buildStage() defaults
  let simT = 0, falls = 0, jumps = 0, outcome = "timeout", note = "";
  let goalTime = null, bestT = -Infinity, bestAt = 0;

  while (simT < MAX_SIM_S) {
    world.update(simT, pos); // platforms slide to the current time and carry a rider (main.js order)
    const grounded = world.groundedAt(pos);
    const aim = railAhead(pos, LOOK_AHEAD);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;

    const probeX = pos.x + dx * PROBE, probeZ = pos.z + dz * PROBE;
    const ahead = world.groundHeight(probeX, probeZ, pos.y + 1);
    const hazard = ahead === -Infinity || ahead < pos.y - 0.3 || ahead > pos.y + 0.12;

    // Platform rules (T32a, owner decision: she may step/jump off a platform over the gap):
    //   (a) never jump while on a moving platform with a gap ahead (the probe 0.4 m ahead is over nothing);
    //   (b) wait on static ground while the ground 0.4 m ahead is a gap and a platform is within 6 m.
    const gapAhead = ahead === -Infinity;
    const onPlatform = world.onMover(pos);
    const farX = pos.x + dx * WAIT_PROBE, farZ = pos.z + dz * WAIT_PROBE;
    const platformNear = movers.some((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - farX, p.z - farZ) < 6; });
    const wait = grounded && !onPlatform && gapAhead && platformNear;

    // Rule (c), T32a rework: while riding a platform, hold still until its far edge is docked, i.e. static ground
    // (not a mover) at the same height (within 0.05 m) is 0.3 m ahead; then walk off.
    // She stands at the centre of the platform, so the far edge is only reached by the platform itself: docked =
    // the platform she rides is parked at its far end (progress 1) and static ground at her height lies within 3 m ahead.
    const ridden = movers.find((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - pos.x, p.z - pos.z) < 2.5; });
    const parkedFar = !!ridden && platformProgress(ridden, simT) >= 0.999;
    const staticAhead = [0.3, 0.6, 1, 1.5, 2, 2.5, 3].some((d) => {
      const gx = pos.x + dx * d, gz = pos.z + dz * d;
      const g = world.groundHeight(gx, gz, pos.y + 1);
      return g !== -Infinity && Math.abs(g - pos.y) <= 0.05 && !world.onMover({ x: gx, y: g, z: gz });
    });
    const docked = parkedFar && staticAhead;
    const holdOnMover = onPlatform && !docked;

    // Rule (d), T32a rework: release sprint when a gap is within 3 m ahead, so braking does not carry her over the edge.
    const gapWithin3 = [0.5, 1, 1.5, 2, 2.5, 3].some((d) => world.groundHeight(pos.x + dx * d, pos.z + dz * d, pos.y + 1) === -Infinity);
    input.sprint = sprint && !gapWithin3;

    const hold = wait || holdOnMover;
    input.moveX = hold ? 0 : dx;
    input.moveY = hold ? 0 : dz;
    input.jumpPressed = grounded && hazard && !hold && !(onPlatform && gapAhead);
    if (input.jumpPressed) jumps++;

    loop.frame(FRAME, input, (inp, dt) => {
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: inp.sprint }, dt, g);
      world.move(pos, out.vx, out.vy, out.vz, dt);
    });
    simT += FRAME;

    if (pos.y < stage.killY) {
      falls++;
      outcome = "fell";
      note = `fell at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} y=${pos.y.toFixed(2)} (killY ${stage.killY})`;
      break;
    }

    // main.js checkpoint rule: xz within c.radius (buildCheckpoint default 3) and feet within 2 m of c.y.
    cps.forEach((c, i) => {
      if (cpTime[i] === null && Math.hypot(pos.x - c.x, pos.z - c.z) < (c.radius ?? 3) && Math.abs(pos.y - c.y) < 2) cpTime[i] = simT;
    });

    const near = closestOnRail(RAIL, pos);
    if (near.t > bestT + 0.5) { bestT = near.t; bestAt = simT; }
    if (simT - bestAt > STUCK_S) {
      outcome = "stuck";
      note = `no rail progress for ${STUCK_S} s at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} y=${pos.y.toFixed(2)} (rail ${bestT.toFixed(1)} m of ${RAIL_LEN.toFixed(1)} m)`;
      break;
    }

    // main.js goal rule: xz within goal radius and feet within goal height of goal.y.
    if (Math.hypot(pos.x - goal.x, pos.z - goal.z) < goalR && Math.abs(pos.y - goal.y) < goalH) {
      outcome = "goal";
      goalTime = simT;
      break;
    }
  }

  // Segment list: spawn -> cp1 -> ... -> cpN -> goal. A null time means that point was never reached.
  const marks = [0, ...cpTime, goalTime];
  const names = ["spawn", ...cps.map((_, i) => `cp${i + 1}`), "goal"];
  const segments = [];
  for (let i = 1; i < marks.length; i++) {
    const time = marks[i] === null || marks[i - 1] === null ? null : marks[i] - marks[i - 1];
    segments.push({ name: `${names[i - 1]}->${names[i]}`, time });
  }
  return { file, outcome, falls, jumps, simT, note, segments, cpTime, railLen: RAIL_LEN, movers: movers.length };
}

const cache = new Map();
function runOnce(file, sprint) {
  const key = `${file}:${sprint}`;
  if (!cache.has(key)) cache.set(key, runBot(file, { sprint }));
  return cache.get(key);
}

// Every stage is a v2 stage (the opt-in flag from the Commander's decision, T34).
for (const file of ["sections-demo.json", "m2b-demo.json", "m2a-test.json"]) {
  test(`v2 demo ${file} is a version 2 stage`, () => {
    assert.equal(read(`../public/stages/${file}`).version, 2, "version 2");
  });
}

for (const sprint of [false, true]) {
  const mode = sprint ? "sprint" : "walk";
  for (const file of ["sections-demo.json", "m2b-demo.json", "m2a-test.json"]) {
    test(`v2 demo ${file}: the ${mode} bot reaches the goal with no falls`, () => {
      const run = runOnce(file, sprint);
      console.log(`# ${file} ${mode}: outcome=${run.outcome} sim=${run.simT.toFixed(1)} s jumps=${run.jumps} falls=${run.falls} rail=${run.railLen.toFixed(1)} m movers=${run.movers} ${run.note}`);
      assert.equal(run.falls, 0, `falls: ${run.note}`);
      assert.equal(run.outcome, "goal", `bot did not reach the goal: ${run.outcome} (${run.note})`);
    });
  }

  for (const file of ["sections-demo.json", "m2a-test.json"]) {
    test(`v2 demo ${file}: the ${mode} bot lights every checkpoint, in order`, () => {
      const run = runOnce(file, sprint);
      const lit = run.cpTime.map((t) => t !== null);
      assert.ok(lit.every(Boolean), `checkpoints lit: ${lit.map((b) => (b ? 1 : 0)).join(",")}`);
      for (let i = 1; i < run.cpTime.length; i++) assert.ok(run.cpTime[i] > run.cpTime[i - 1], `checkpoint ${i + 1} lit after ${i}`);
    });
  }
}

test("v2 demo m2a-test: the sprint bot takes at least 120 s between checkpoints (the stage-length rule, v2)", () => {
  const run = runOnce("m2a-test.json", true);
  for (const seg of run.segments) console.log(`# m2a-test sprint segment ${seg.name}: ${seg.time === null ? "not reached" : seg.time.toFixed(1) + " s"}`);
  const short = run.segments.filter((s) => s.time === null || s.time < MIN_SEGMENT_S);
  assert.equal(short.length, 0, short.map((s) => `${s.name} ${s.time === null ? "not reached" : s.time.toFixed(1) + " s"}`).join("; "));
});
