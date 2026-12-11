// T25 length check. A speed-run bot takes a stage file from spawn to goal, using the real controller
// (src/logic/controller.js), fixed-step loop (src/core/loop.js) and collision (src/world/collision.js), in the
// same order as physicsStep() in src/main.js. It walks the whole way (T50: no sprint in the game, Mikoy always moves
// at walk speed 4 m/s), jumps when the ground ahead drops or rises, and steers 1.2 m ahead along the rail (no detours).
// Checkpoints and the goal use the same rules as main.js.
//
// Moving platforms (T32b): the world gets stage.movers, and the bot calls world.update(simT, pos) every frame, as
// main.js does. The platform rules are the v2-demo ones (tests/v2-demo-bots.test.mjs):
//   (a) never jump while on a moving platform with a gap 0.4 m ahead;
//   (b) on static ground, wait while the ground 0.4 m ahead is a gap and a platform is within 6 m of the point 1.5 m ahead;
//   (c) while riding a platform, hold still until it is parked at its far end and static ground is within 3 m ahead.
//   (T50: the old sprint-release rule for gaps was removed with sprint.)
//
// Checks, per stage file:
//   1. The bot reaches the goal with no falls.
//   2. Every checkpoint segment (spawn -> cp1, cp1 -> cp2, ..., cpN -> goal) takes at least MIN_SEGMENT_S seconds.
//      Each segment time is printed. T70: in a stage with an "arena" entry the last segment (arena checkpoint -> goal,
//      about 39 m) is exempt; the other segments keep the rule. T127: a "wolfArena" entry (the snow summit lake) counts the same.
//
// Parameter: STAGE_FILES, a comma-separated list of stage JSON paths relative to the project root.
// T46: this file is the logic. The runs are in tests/stages/stage-length-m2a.test.mjs and
// tests/stages/stage-length-forest.test.mjs (npm run test:stages). Each run file passes its default stage list;
// if STAGE_FILES is set, it replaces that list in both run files.
// Run: npm run test:stages
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../../src/world/collision.js";
import { createController, step } from "../../src/logic/controller.js";
import { createLoop } from "../../src/core/loop.js";
import { closestOnRail } from "../../src/logic/rail.js";
import { platformAt, platformProgress } from "../../src/logic/movers.js";
import { assembleStage } from "../../src/world/assemble.js";
import { createRide, nearPad } from "../../src/logic/sled.js";
import { rideSled } from "../support/sled-bot.mjs";

const MIN_SEGMENT_S = 120; // design rule: each checkpoint segment takes at least 2 minutes at the fastest
const MIN_SLED_SEGMENT_S = 90; // T117: the segment with the sled ride (about 75 s of riding instead of a 150 s walk down the lane) only has to take 90 s
const FRAME = 1 / 60;
const LOOK_AHEAD = 1.2;    // metres along the rail the bot steers toward
const PROBE = 0.4;         // metres ahead of the feet to check for a gap or a step
const WAIT_PROBE = 1.5;    // metres ahead to check for a platform the bot should wait for
const STUCK_S = 8;         // no rail progress for this long counts as stuck
const MAX_SIM_S = 1500;    // generous: a 5.8 km stage at walk speed (4 m/s) is about 1,460 s (T50)

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../../src/config.json");

// Runs one stage file with the speed-run bot. Returns the outcome, falls, and the first time each checkpoint lit.
function speedRun(file) {
  const stage = assembleStage(read(`../../${file}`));
  const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const movers = stage.movers || [];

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

  // T113: the bot "auto-solves" the crystal puzzles: every ice bridge stands (fully grown) and the cave door is open (its blocker is simply left out).
  const crystalPieces = (stage.crystals || []).flatMap((d) => (d.kind === "bridge" ? d.bridge.segs.flatMap((sg) => sg.pieces) : []));
  const world = createWorld({ player: cfg.player, pieces: stage.pieces.concat(crystalPieces), movers });
  const ctrl = createController(cfg);
  const loop = createLoop();
  const pos = { x: stage.spawn.x, y: stage.spawn.y + 0.05, z: stage.spawn.z }; // main.js respawn: feet 0.05 above the spawn
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true, sprint: false }; // T50: walk speed only
  const cps = stage.checkpoints;
  const cpTime = cps.map(() => null);
  const goal = stage.goal;
  const goalR = goal.radius ?? 1.5, goalH = goal.height ?? 2; // buildStage() defaults
  const sledRide = stage.sled ? createRide(stage.sled) : null; // T117: the sled lane has a barrier and pits: at the pad the bot rides the sled (steering onto every ramp) and is put down at the end
  let sledTime = null, sledPitfalls = 0, sledAt = null;
  let simT = 0, falls = 0, jumps = 0, outcome = "timeout", note = "";
  let goalTime = null, bestT = -Infinity, bestAt = 0, maxOff = 0;

  while (simT < MAX_SIM_S) {
    if (sledRide && sledTime === null && nearPad(sledRide, pos)) {
      const ride = rideSled(stage.sled);
      if (!ride.dismount) { outcome = "stuck"; note = "the sled ride did not finish"; break; }
      sledTime = ride.time; sledPitfalls = ride.ride.pitfalls; sledAt = simT;
      simT += ride.time;
      pos.x = ride.dismount.x; pos.y = ride.dismount.y + 0.05; pos.z = ride.dismount.z;
      ctrl.vx = ctrl.vy = ctrl.vz = 0; ctrl.jumping = false;
      bestAt = simT;
    }
    world.update(simT, pos); // platforms slide to the current time and carry a rider (main.js order)
    const grounded = world.groundedAt(pos);
    const aim = railAhead(pos, LOOK_AHEAD);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;

    // Gap or step ahead along the walking direction: drop, missing ground, or a ledge higher than walkable.
    // The surface comes from world.groundHeight (ribbons, discs and stair blocks as well as boxes and platforms),
    // one metre above the feet so a ledge up to about 1 m is seen.
    const ahead = world.groundHeight(pos.x + dx * PROBE, pos.z + dz * PROBE, pos.y + 1);
    const hazard = ahead === -Infinity || ahead < pos.y - 0.3 || ahead > pos.y + 0.12;

    // Platform rules (a) and (b).
    const gapAhead = ahead === -Infinity;
    const onPlatform = world.onMover(pos);
    const farX = pos.x + dx * WAIT_PROBE, farZ = pos.z + dz * WAIT_PROBE;
    const platformNear = movers.some((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - farX, p.z - farZ) < 6; });
    const wait = grounded && !onPlatform && gapAhead && platformNear;

    // Rule (c): while riding, hold still until the platform she rides is parked at its far end (progress 1) and
    // static ground at her height is within 3 m ahead (a 0.3 m probe from the centre would never see the far floor).
    const ridden = movers.find((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - pos.x, p.z - pos.z) < 2.5; });
    const parkedFar = !!ridden && platformProgress(ridden, simT) >= 0.999;
    const staticAhead = [0.3, 0.6, 1, 1.5, 2, 2.5, 3].some((d) => {
      const gx = pos.x + dx * d, gz = pos.z + dz * d;
      const g = world.groundHeight(gx, gz, pos.y + 1);
      return g !== -Infinity && Math.abs(g - pos.y) <= 0.05 && !world.onMover({ x: gx, y: g, z: gz });
    });
    const docked = parkedFar && staticAhead;
    const holdOnMover = onPlatform && !docked;

    input.sprint = false; // T50: no sprint in the game

    const hold = wait || holdOnMover;
    input.moveX = hold ? 0 : dx;
    input.moveY = hold ? 0 : dz;
    input.jumpPressed = grounded && hazard && !hold && !(onPlatform && gapAhead);
    if (input.jumpPressed) jumps++;

    // Same order as physicsStep(): controller step, then world.move, once per fixed step.
    loop.frame(FRAME, input, (inp, dt) => {
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: inp.sprint }, dt, g);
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
    segments.push({ name: `${names[i - 1]}->${names[i]}`, time, sled: sledAt !== null && marks[i - 1] !== null && marks[i - 1] <= sledAt && (marks[i] === null || sledAt < marks[i]) }); // T117: this segment has the sled ride in it
  }
  return { file, outcome, falls, jumps, simT, note, segments, sledTime, sledPitfalls, railLen: RAIL_LEN, maxOff, cpCount: cps.length, movers: movers.length, arena: !!(stage.arena || stage.wolfArena) }; // T127: the snow summit (wolfArena) is an arena too
}

const cache = new Map();
function runOnce(file) {
  if (!cache.has(file)) cache.set(file, speedRun(file));
  return cache.get(file);
}

export function registerStageLength(defaultFiles) {
  const FILES = (process.env.STAGE_FILES || defaultFiles.join(",")).split(",").map((s) => s.trim()).filter(Boolean);

for (const file of FILES) {
  const label = file.split("/").pop();

  test(`length check ${label}: speed-run bot reaches the goal from spawn with no falls`, () => {
    const run = runOnce(file);
    console.log(`# ${label}: outcome=${run.outcome} sim=${run.simT.toFixed(1)} s jumps=${run.jumps} falls=${run.falls} rail=${run.railLen.toFixed(1)} m movers=${run.movers} max off-rail=${run.maxOff.toFixed(2)} m ${run.note}`);
    assert.equal(run.falls, 0, `falls: ${run.note}`);
    assert.equal(run.outcome, "goal", `bot did not reach the goal: ${run.outcome} (${run.note})`);
  });

  test(`length check ${label}: every checkpoint segment takes at least ${MIN_SEGMENT_S} s`, () => {
    const run = runOnce(file);
    for (const seg of run.segments) {
      console.log(`# ${label} segment ${seg.name}: ${seg.time === null ? "not reached" : seg.time.toFixed(1) + " s"}${seg.sled ? " (with the sled ride)" : ""}`);
    }
    // T70: the boss arena (the last segment, arena checkpoint -> goal) is exempt, and only in a stage that has an arena.
    const arenaSeg = run.arena ? `cp${run.cpCount}->goal` : null;
    const checked = run.segments.filter((s) => s.name !== arenaSeg);
    const need = (sg) => (sg.sled ? MIN_SLED_SEGMENT_S : MIN_SEGMENT_S);
    const short = checked.filter((s) => s.time === null || s.time < need(s));
    assert.equal(short.length, 0, short.map((s) => (s.time === null ? `${s.name} not reached` : `${s.name} ${s.time.toFixed(1)} s (minimum ${need(s)} s)`)).join("; ") + ` (minimum ${MIN_SEGMENT_S} s, ${MIN_SLED_SEGMENT_S} s with the sled ride)`);
  });
}
}
