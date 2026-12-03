// T23 walk+jump bot on the assembled demo stage (public/stages/sections-demo.json through assembleStage).
// Same bot as tests/forest-bot.test.mjs (T06), with the same loop, controller and collision, in the same
// order as physicsStep() in src/main.js. Differences: the surface lookup handles ramps in any x/z direction
// (the demo has a +z ramp and a -x ramp), and the rail is the assembled rail (bends are arcs).
// The bot walks only (no sprint), jumps when the ground ahead drops or rises, and holds jump for each jump.
// Enemies, gems and health are not simulated: the bot only checks movement, falls, goal and checkpoints.
// Run: node --test tests/sections-bot.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createLoop } from "../src/core/loop.js";
import { closestOnRail } from "../src/logic/rail.js";
import { assembleStage } from "../src/world/assemble.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const demoJson = read("../public/stages/sections-demo.json");
const stage = assembleStage(demoJson);
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const FRAME = 1 / 60;
const LOOK_AHEAD = 1.2;   // metres along the rail the bot steers toward
const PROBE = 0.4;        // metres ahead of the feet to check for a gap or a step
const MAX_SIM_S = 400;    // rail is about 225 m; a walk at 4 m/s plus jumps should take about 80 s
const STUCK_S = 8;        // no rail progress for this long counts as stuck

// Ramp direction for the report: which way the ramp runs in x/z.
function rampName(p) {
  const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z;
  if (Math.abs(dz) < 1e-9) return dx > 0 ? "+x" : "-x";
  if (Math.abs(dx) < 1e-9) return dz > 0 ? "+z" : "-z";
  return "diagonal";
}

// Surface height of a ramp under (x, z), or -Infinity. Written from the ramp's own from/to and width, not
// from collision.js, so the bot's hazard check is independent of the code under test.
function rampTop(p, x, z) {
  const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z;
  const len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len;
  const ox = x - p.from.x, oz = z - p.from.z;
  const a = ox * ux + oz * uz;             // metres along the ramp
  const t = oz * ux - ox * uz;             // metres to one side
  if (a < 0 || a > len || Math.abs(t) > p.w / 2) return -Infinity;
  return p.from.y + ((p.to.y - p.from.y) * a) / len;
}

// Highest walkable surface under (x, z). Walls and barriers are not walkable; seams are (same height as floors).
function topAt(x, z) {
  let best = -Infinity;
  for (const p of stage.pieces) {
    if (p.type === "ramp") {
      best = Math.max(best, rampTop(p, x, z));
    } else if (!p.wall && !p.barrier && Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2) {
      best = Math.max(best, p.y + p.h / 2);
    }
  }
  return best;
}

// Which turned ramp (not along x) the point stands on, or null. Used to show the bot really used them.
function turnedRampUnder(pos) {
  for (const p of stage.pieces) {
    if (p.type !== "ramp") continue;
    const name = rampName(p);
    if (name === "+x") continue; // x-direction ramps are the plain case; the others are turned
    const h = rampTop(p, pos.x, pos.z);
    if (h > -Infinity && Math.abs(h - pos.y) < 0.3) return name;
  }
  return null;
}

// Rail point `dist` metres of arc length ahead of the closest rail point to pos (clamped to the rail end).
function railAhead(pos, dist) {
  const c = closestOnRail(RAIL, pos);
  let t = c.t + dist, acc = 0;
  const total = RAIL.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - RAIL[i - 1][0], p[2] - RAIL[i - 1][2]) : 0), 0);
  if (t >= total) t = total;
  for (let i = 0; i < RAIL.length - 1; i++) {
    const a = RAIL[i], b = RAIL[i + 1];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (len < 1e-9) continue;
    if (t <= acc + len) {
      const f = (t - acc) / len;
      return { x: a[0] + (b[0] - a[0]) * f, z: a[2] + (b[2] - a[2]) * f, t: c.t };
    }
    acc += len;
  }
  const last = RAIL[RAIL.length - 1];
  return { x: last[0], z: last[2], t: c.t };
}

function runBot() {
  const world = createWorld({ player: cfg.player, pieces: stage.pieces });
  const ctrl = createController(cfg);
  const loop = createLoop();
  const pos = { x: stage.spawn.x, y: stage.spawn.y + 0.05, z: stage.spawn.z };
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true, sprint: false };
  const goal = stage.goal;
  let simT = 0, bestT = -Infinity, bestAt = 0, jumps = 0, falls = 0;
  const lit = new Set();
  const rampsUsed = new Set();
  let outcome = "timeout", lastNote = "";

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
    if (input.jumpPressed) { jumps++; lastNote = `jump at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} y=${pos.y.toFixed(2)}`; }

    loop.frame(FRAME, input, (inp, dt) => {
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: false }, dt, g);
      world.move(pos, out.vx, out.vy, out.vz, dt);
    });
    simT += FRAME;

    const rr = turnedRampUnder(pos);
    if (rr && grounded) rampsUsed.add(rr);

    if (pos.y < stage.killY) { falls++; outcome = "fell"; lastNote = `fell at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} y=${pos.y.toFixed(2)}`; break; }

    // main.js checkpoint rule: xz within c.radius (default 3) and feet within 2 m of c.y.
    stage.checkpoints.forEach((c, i) => {
      if (Math.hypot(pos.x - c.x, pos.z - c.z) < (c.radius ?? 3) && Math.abs(pos.y - c.y) < 2) lit.add(i + 1);
    });

    const t = closestOnRail(RAIL, pos).t;
    if (t > bestT + 0.5) { bestT = t; bestAt = simT; }
    if (simT - bestAt > STUCK_S) { outcome = "stuck"; lastNote = `no rail progress for ${STUCK_S} s at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} y=${pos.y.toFixed(2)} (rail t=${bestT.toFixed(1)})`; break; }

    // main.js goal rule: xz within goal.radius (default 1.5), feet within goal.height (default 2) of goal.y.
    if (Math.hypot(pos.x - goal.x, pos.z - goal.z) < (goal.radius || 1.5) && Math.abs(pos.y - goal.y) < (goal.height || 2)) {
      outcome = "goal";
      break;
    }
  }
  return { outcome, simT, jumps, falls, lastNote, lit: [...lit].sort(), rampsUsed: [...rampsUsed].sort(), pos: { ...pos }, bestT };
}

// One run shared by the tests (the bot is deterministic).
const RUN = runBot();

test("sections bot: walks from the assembled spawn to the goal with no falls", () => {
  console.log(`# sections bot: outcome=${RUN.outcome} time=${RUN.simT.toFixed(1)} s jumps=${RUN.jumps} falls=${RUN.falls} rail progress=${RUN.bestT.toFixed(1)} m ${RUN.lastNote}`);
  assert.equal(RUN.falls, 0, `falls: ${RUN.lastNote}`);
  assert.equal(RUN.outcome, "goal", `bot did not reach the goal: ${RUN.outcome} (${RUN.lastNote})`);
});

test("sections bot: all 3 checkpoints are lit on the route", () => {
  console.log(`# sections bot: checkpoints lit = [${RUN.lit.join(", ")}]`);
  assert.deepEqual(RUN.lit, [1, 2, 3], `lit checkpoints: ${RUN.lit.join(",")}`);
});

test("sections bot: uses several jumps (gaps, stones, steps, bridge) and covers the rail", () => {
  assert.ok(RUN.jumps >= 5, `expected several jumps, got ${RUN.jumps}`);
  assert.ok(RUN.bestT > 215, `rail progress ${RUN.bestT.toFixed(1)} m: the goal is about 3 m short of the 225 m rail end`);
});

test("sections bot: walks up the +z ramp and down the -x ramp (turned ramps are on the route)", () => {
  console.log(`# sections bot: turned ramps walked = [${RUN.rampsUsed.join(", ")}]`);
  assert.ok(RUN.rampsUsed.includes("+z"), `+z ramp not walked: ${RUN.rampsUsed}`);
  assert.ok(RUN.rampsUsed.includes("-x"), `-x ramp not walked: ${RUN.rampsUsed}`);
});

test("sections bot: the goal is reached at goal height, on the pad, after the last checkpoint", () => {
  assert.equal(RUN.outcome, "goal");
  assert.ok(Math.abs(RUN.pos.y - stage.goal.y) < 2, `feet y ${RUN.pos.y} vs goal y ${stage.goal.y}`);
  assert.ok(RUN.lit.includes(3), "last checkpoint lit before the goal");
});
