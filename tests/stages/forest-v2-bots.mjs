// T46 stage run: the walk and sprint bots on public/stages/forest.json (the v2 magical forest), with moving platforms.
// The bot rules are those of tests/stages/stage-length.mjs and tests/v2-demo-run.mjs, as in the original T32b file.
// The static checks on the same stage stay in tests/forest-v2.test.mjs (fast suite).
// Each run file (forest-v2-walk.test.mjs, forest-v2-sprint.test.mjs) calls registerForestV2Bots with one mode, so
// the two bots run in separate processes (npm run test:stages).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../../src/world/collision.js";
import { createController, step } from "../../src/logic/controller.js";
import { createLoop } from "../../src/core/loop.js";
import { closestOnRail } from "../../src/logic/rail.js";
import { platformAt, platformProgress } from "../../src/logic/movers.js";
import { assembleStage } from "../../src/world/assemble.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../../src/config.json");
const FILE = "public/stages/forest.json";
const stage = assembleStage(read(`../../${FILE}`));  // assembled once per run file
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const FRAME = 1 / 60;
const LOOK_AHEAD = 1.2;
const PROBE = 0.4;
const WAIT_PROBE = 1.5;
const STUCK_S = 8;
const MAX_SIM_S = 2400; // the forest takes about 1,460 s at walk speed (4 m/s, the only speed since T50)

// Walk or "sprint" bot, v2-demo rules (moving platforms on). Returns outcome, falls, checkpoint and segment times.
// T50: sprint was removed from the game. Both bots walk at 4 m/s (sprint: false), so the two modes give the same run.
function runBot({ sprint: _ignored }) {
  const cum = [0];
  for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
  const RAIL_LEN = cum[cum.length - 1];
  const movers = stage.movers || [];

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
  const pos = { x: stage.spawn.x, y: stage.spawn.y + 0.05, z: stage.spawn.z };
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true, sprint: false };
  const cps = stage.checkpoints;
  const cpTime = cps.map(() => null);
  const goal = stage.goal;
  const goalR = goal.radius ?? 1.5, goalH = goal.height ?? 2;
  let simT = 0, falls = 0, jumps = 0, outcome = "timeout", note = "";
  let goalTime = null, bestT = -Infinity, bestAt = 0;

  while (simT < MAX_SIM_S) {
    world.update(simT, pos);
    const grounded = world.groundedAt(pos);
    const aim = railAhead(pos, LOOK_AHEAD);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;

    const ahead = world.groundHeight(pos.x + dx * PROBE, pos.z + dz * PROBE, pos.y + 1);
    const hazard = ahead === -Infinity || ahead < pos.y - 0.3 || ahead > pos.y + 0.12;

    // Platform rules (a) and (b): no jump off a platform's open side; wait on static ground for a platform.
    const gapAhead = ahead === -Infinity;
    const onPlatform = world.onMover(pos);
    const farX = pos.x + dx * WAIT_PROBE, farZ = pos.z + dz * WAIT_PROBE;
    const platformNear = movers.some((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - farX, p.z - farZ) < 6; });
    const wait = grounded && !onPlatform && gapAhead && platformNear;

    // Rule (c): while riding, hold still until parked at the far end and static ground is within 3 m ahead.
    const ridden = movers.find((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - pos.x, p.z - pos.z) < 2.5; });
    const parkedFar = !!ridden && platformProgress(ridden, simT) >= 0.999;
    const staticAhead = [0.3, 0.6, 1, 1.5, 2, 2.5, 3].some((d) => {
      const gx = pos.x + dx * d, gz = pos.z + dz * d;
      const g = world.groundHeight(gx, gz, pos.y + 1);
      return g !== -Infinity && Math.abs(g - pos.y) <= 0.05 && !world.onMover({ x: gx, y: g, z: gz });
    });
    const holdOnMover = onPlatform && !(parkedFar && staticAhead);

    input.sprint = false; // T50: no sprint in the game (rule (d) removed)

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

    cps.forEach((c, i) => {
      if (cpTime[i] === null && Math.hypot(pos.x - c.x, pos.z - c.z) < (c.radius ?? 3) && Math.abs(pos.y - c.y) < 2) cpTime[i] = simT;
    });

    const near = closestOnRail(RAIL, pos);
    if (near.t > bestT + 0.5) { bestT = near.t; bestAt = simT; }
    if (simT - bestAt > STUCK_S) {
      outcome = "stuck";
      note = `no rail progress for ${STUCK_S} s at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} (rail ${bestT.toFixed(1)} m of ${RAIL_LEN.toFixed(1)} m)`;
      break;
    }

    if (Math.hypot(pos.x - goal.x, pos.z - goal.z) < goalR && Math.abs(pos.y - goal.y) < goalH) {
      outcome = "goal";
      goalTime = simT;
      break;
    }
  }

  const marks = [0, ...cpTime, goalTime];
  const names = ["spawn", ...cps.map((_, i) => `cp${i + 1}`), "goal"];
  const segments = [];
  for (let i = 1; i < marks.length; i++) {
    const time = marks[i] === null || marks[i - 1] === null ? null : marks[i] - marks[i - 1];
    segments.push({ name: `${names[i - 1]}->${names[i]}`, time });
  }
  return { outcome, falls, jumps, simT, note, segments, cpTime, movers: movers.length };
}

const cache = new Map();
function runOnce(sprint) {
  if (!cache.has(sprint)) cache.set(sprint, runBot({ sprint }));
  return cache.get(sprint);
}
// (T50) Each mode runs in its own process (forest-v2-walk / forest-v2-sprint), so the cache is per process.
export function registerForestV2Bots(modes) {
  for (const sprint of modes) {
    const mode = sprint ? "sprint" : "walk";
    test(`forest.json: the ${mode} bot reaches the goal with no falls`, () => {
      const run = runOnce(sprint);
      console.log(`# forest ${mode}: outcome=${run.outcome} sim=${run.simT.toFixed(1)} s jumps=${run.jumps} falls=${run.falls} rides=${run.movers} ${run.note}`);
      for (const seg of run.segments) console.log(`# forest ${mode} segment ${seg.name}: ${seg.time === null ? "not reached" : seg.time.toFixed(1) + " s"}`);
      assert.equal(run.falls, 0, `falls: ${run.note}`);
      assert.equal(run.outcome, "goal", `bot did not reach the goal: ${run.outcome} (${run.note})`);
    });
  }
}
