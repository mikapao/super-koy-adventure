// T25 length check. A speed-run bot takes a stage file from spawn to goal, using the real controller
// (src/logic/controller.js), fixed-step loop (src/core/loop.js) and collision (src/world/collision.js), in the
// same order as physicsStep() in src/main.js. It sprints the whole way, jumps when the ground ahead drops or
// rises, and steers 1.2 m ahead along the rail (no detours). Checkpoints and the goal use the same rules as main.js.
//
// Checks, per stage file:
//   1. The bot reaches the goal with no falls.
//   2. Every checkpoint segment (spawn -> cp1, cp1 -> cp2, ..., cpN -> goal) takes at least MIN_SEGMENT_S seconds.
//      Each segment time is printed.
//
// Parameter: STAGE_FILES, a comma-separated list of stage JSON paths relative to the project root.
// Default: public/stages/m2a-test.json. Example for another stage (Git Bash):
//   STAGE_FILES=public/stages/forest.json node --test tests/stage-length.test.mjs
// PowerShell:  $env:STAGE_FILES="public/stages/forest.json"; node --test tests/stage-length.test.mjs
// Run: node --test tests/stage-length.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createLoop } from "../src/core/loop.js";
import { closestOnRail } from "../src/logic/rail.js";
import { assembleStage } from "../src/world/assemble.js";

const MIN_SEGMENT_S = 120; // design rule: each checkpoint segment takes at least 2 minutes at the fastest
const FRAME = 1 / 60;
const LOOK_AHEAD = 1.2;    // metres along the rail the bot steers toward
const PROBE = 0.4;         // metres ahead of the feet to check for a gap or a step
const STUCK_S = 8;         // no rail progress for this long counts as stuck
const MAX_SIM_S = 1500;    // generous: a 5.6 km stage at sprint speed is about 800 s

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");

// Surface height of a ramp under (x, z), or -Infinity. Written from the ramp's from/to and width.
function rampTop(p, x, z) {
  const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z;
  const len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len;
  const ox = x - p.from.x, oz = z - p.from.z;
  const a = ox * ux + oz * uz;
  const t = oz * ux - ox * uz;
  if (a < 0 || a > len || Math.abs(t) > p.w / 2) return -Infinity;
  return p.from.y + ((p.to.y - p.from.y) * a) / len;
}

// Runs one stage file with the speed-run bot. Returns the outcome, falls, and the first time each checkpoint lit.
function speedRun(file) {
  const stage = assembleStage(read(`../${file}`));
  const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);

  // Cumulative x/z arc length of the rail, once per stage.
  const cum = [0];
  for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
  const RAIL_LEN = cum[cum.length - 1];

  // Rail point `dist` metres of arc length ahead of the closest rail point to pos (clamped to the rail end).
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

  // Highest walkable surface under (x, z). Walls and barriers are not walkable; seams are (floor height).
  function topAt(x, z) {
    let best = -Infinity;
    for (const p of stage.pieces) {
      if (p.type === "ramp") best = Math.max(best, rampTop(p, x, z));
      else if (!p.wall && !p.barrier && Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2) best = Math.max(best, p.y + p.h / 2);
    }
    return best;
  }

  const world = createWorld({ player: cfg.player, pieces: stage.pieces });
  const ctrl = createController(cfg);
  const loop = createLoop();
  const pos = { x: stage.spawn.x, y: stage.spawn.y + 0.05, z: stage.spawn.z }; // main.js respawn: feet 0.05 above the spawn
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true, sprint: true };
  const cps = stage.checkpoints;
  const cpTime = cps.map(() => null);
  const goal = stage.goal;
  const goalR = goal.radius ?? 1.5, goalH = goal.height ?? 2; // buildStage() defaults
  let simT = 0, falls = 0, jumps = 0, outcome = "timeout", note = "";
  let goalTime = null, bestT = -Infinity, bestAt = 0, maxOff = 0;

  while (simT < MAX_SIM_S) {
    const grounded = world.groundedAt(pos);
    const aim = railAhead(pos, LOOK_AHEAD);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;

    // Gap or step ahead along the walking direction: drop, missing ground, or a ledge higher than walkable.
    const ahead = topAt(pos.x + dx * PROBE, pos.z + dz * PROBE);
    const hazard = ahead === -Infinity || ahead < pos.y - 0.3 || ahead > pos.y + 0.12;
    input.moveX = dx;
    input.moveY = dz;
    input.jumpPressed = grounded && hazard;
    if (input.jumpPressed) jumps++;

    // Same order as physicsStep(): controller step, then world.move, once per fixed step.
    loop.frame(FRAME, input, (inp, dt) => {
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: true }, dt, g);
      world.move(pos, out.vx, out.vy, out.vz, dt);
    });
    simT += FRAME;

    if (pos.y < stage.killY) {
      falls++;
      outcome = "fell";
      note = `fell at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} y=${pos.y.toFixed(2)}`;
      break;
    }

    // main.js checkpoint rule: xz within c.radius (buildCheckpoint default 3) and feet within 2 m of c.y.
    cps.forEach((c, i) => {
      if (cpTime[i] === null && Math.hypot(pos.x - c.x, pos.z - c.z) < (c.radius ?? 3) && Math.abs(pos.y - c.y) < 2) cpTime[i] = simT;
    });

    const near = closestOnRail(RAIL, pos);
    maxOff = Math.max(maxOff, Math.hypot(pos.x - near.point.x, pos.z - near.point.z));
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
  return { file, outcome, falls, jumps, simT, note, segments, railLen: RAIL_LEN, maxOff, cpCount: cps.length };
}

const cache = new Map();
function runOnce(file) {
  if (!cache.has(file)) cache.set(file, speedRun(file));
  return cache.get(file);
}

const FILES = (process.env.STAGE_FILES || "public/stages/m2a-test.json").split(",").map((s) => s.trim()).filter(Boolean);

for (const file of FILES) {
  const label = file.split("/").pop();

  test(`length check ${label}: speed-run bot reaches the goal from spawn with no falls`, () => {
    const run = runOnce(file);
    console.log(`# ${label}: outcome=${run.outcome} sim=${run.simT.toFixed(1)} s jumps=${run.jumps} falls=${run.falls} rail=${run.railLen.toFixed(1)} m max off-rail=${run.maxOff.toFixed(2)} m ${run.note}`);
    assert.equal(run.falls, 0, `falls: ${run.note}`);
    assert.equal(run.outcome, "goal", `bot did not reach the goal: ${run.outcome} (${run.note})`);
  });

  test(`length check ${label}: every checkpoint segment takes at least ${MIN_SEGMENT_S} s`, () => {
    const run = runOnce(file);
    for (const seg of run.segments) {
      console.log(`# ${label} segment ${seg.name}: ${seg.time === null ? "not reached" : seg.time.toFixed(1) + " s"}`);
    }
    const short = run.segments.filter((s) => s.time === null || s.time < MIN_SEGMENT_S);
    assert.equal(short.length, 0, short.map((s) => (s.time === null ? `${s.name} not reached` : `${s.name} ${s.time.toFixed(1)} s`)).join("; ") + ` (minimum ${MIN_SEGMENT_S} s)`);
  });
}
