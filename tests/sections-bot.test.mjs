// T23 walk+jump bot on the assembled demo stage (public/stages/sections-demo.json through assembleStage).
// Same bot as tests/forest-bot.test.mjs (T06), with the same loop, controller and collision, in the same
// order as physicsStep() in src/main.js. The rail is the assembled rail (bends are arcs).
// T34 (v2 demo): the surface under a point comes from world.groundHeight(x, z, feet), which knows ribbons, discs
// and stair blocks as well as boxes and ramps. The bot no longer reads box/ramp tops itself. Slopes are now
// eased ribbons, so "turned ramps" are found by the ribbon's elevation change and its heading.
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
import { createRibbon, ribbonLocal, ribbonInside, ribbonElevation } from "../src/world/ribbon.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const demoJson = read("../public/stages/sections-demo.json");
const stage = assembleStage(demoJson);
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const RAIL_LEN = RAIL.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - RAIL[i - 1][0], p[2] - RAIL[i - 1][2]) : 0), 0);
const FRAME = 1 / 60;
const LOOK_AHEAD = 1.2;   // metres along the rail the bot steers toward
const PROBE = 0.4;        // metres ahead of the feet to check for a gap or a step
const MAX_SIM_S = 400;    // rail is about 257 m; a walk at 4 m/s plus jumps should take about 65 s
const STUCK_S = 8;        // no rail progress for this long counts as stuck

// Slopes. Ribbons are merged with the straights and bends beside them, so one ribbon can hold several slopes. A
// slope is a run of consecutive ribbon segments that rise or fall (more than 0.02 m per m). Each run is named by the
// direction it travels in x/z ("+x", "-x", "+z", "-z", or "diagonal" when no axis dominates). Flat bends between
// two slopes split them into separate runs.
const STEEP = 0.02;
const SLOPE_RUNS = [];
const SEG_RUN = new Map(); // ribbon index -> array (one entry per segment: run index or -1)
stage.pieces.forEach((p, pi) => {
  if (p.type !== "ribbon") return;
  const rb = createRibbon(p);
  if (!rb || !rb.perPoint) return;
  const segRun = [];
  let cur = null;
  for (const g of rb.segs) {
    const steep = Math.abs(g.yb - g.ya) / g.len > STEEP;
    if (!steep) { cur = null; segRun.push(-1); continue; }
    if (!cur) { cur = { len: 0, dx: 0, dz: 0, rise: 0, rb }; SLOPE_RUNS.push(cur); }
    cur.len += g.len; cur.dx += g.dx * g.len; cur.dz += g.dz * g.len; cur.rise += g.yb - g.ya;
    segRun.push(SLOPE_RUNS.indexOf(cur));
  }
  SEG_RUN.set(rb, segRun);
});
for (const r of SLOPE_RUNS) {
  const ax = Math.abs(r.dx), az = Math.abs(r.dz);
  r.name = ax > 2 * az ? (r.dx > 0 ? "+x" : "-x") : az > 2 * ax ? (r.dz > 0 ? "+z" : "-z") : "diagonal";
}
const NAMED = SLOPE_RUNS.filter((r) => Math.abs(r.rise) > 0.5 && r.len > 2);

// Which named slope the bot stands on (feet at the slope surface), or null.
function slopeUnder(pos) {
  for (const r of SLOPE_RUNS) {
    if (!NAMED.includes(r)) continue;
    const rb = r.rb;
    const loc = ribbonLocal(rb, pos.x, pos.z);
    if (!loc || !ribbonInside(rb, loc.s, loc.t) || Math.abs(ribbonElevation(rb, loc.s) - pos.y) > 0.3) continue;
    const segs = SEG_RUN.get(rb);
    let i = 0;
    while (i < rb.segs.length - 1 && rb.segs[i + 1].s0 <= loc.s) i++;
    if (segs[i] === SLOPE_RUNS.indexOf(r)) return r.name;
  }
  return null;
}

// Rail point `dist` metres of arc length ahead of the closest rail point to pos (clamped to the rail end).
function railAhead(pos, dist) {
  const c = closestOnRail(RAIL, pos);
  let t = c.t + dist, acc = 0;
  if (t >= RAIL_LEN) t = RAIL_LEN;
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
  const slopesUsed = new Set();
  let outcome = "timeout", lastNote = "";

  while (simT < MAX_SIM_S) {
    const grounded = world.groundedAt(pos);
    const aim = railAhead(pos, LOOK_AHEAD);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;

    // Gap or step ahead along the walking direction: no ground, a drop, or a ledge higher than walkable.
    // The surface is looked up one metre above the feet, so a ledge up to ~1 m high is seen (and jumped).
    const ahead = world.groundHeight(pos.x + dx * PROBE, pos.z + dz * PROBE, pos.y + 1);
    const hazard = ahead === -Infinity || ahead < pos.y - 0.3 || ahead > pos.y + 0.12;

    input.moveX = dx;
    input.moveY = dz;
    input.jumpPressed = grounded && hazard;
    if (input.jumpPressed) jumps++;

    loop.frame(FRAME, input, (inp, dt) => {
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: false }, dt, g);
      world.move(pos, out.vx, out.vy, out.vz, dt);
    });
    simT += FRAME;

    const on = grounded ? slopeUnder(pos) : null;
    if (on) slopesUsed.add(on);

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
  return { outcome, simT, jumps, falls, lastNote, lit: [...lit].sort(), slopesUsed: [...slopesUsed].sort(), pos: { ...pos }, bestT };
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
  // T34: was "> 215" for the v1 rail (225 m). The v2 rail is 256.8 m and the goal is 3 m before its end; the bot's
  // progress is sampled in 0.5 m steps, so allow 6 m of slack.
  assert.ok(RUN.bestT > RAIL_LEN - 6, `rail progress ${RUN.bestT.toFixed(1)} m of ${RAIL_LEN.toFixed(1)} m: the goal is 3 m before the rail end`);
});

test("sections bot: walks up the +z ramp and down the -x ramp (turned slopes are on the route)", () => {
  console.log(`# sections bot: turned slopes walked = [${RUN.slopesUsed.join(", ")}] (named slopes in the stage: ${NAMED.map((r) => r.name + " " + r.rise.toFixed(1) + " m").join(", ")})`);
  assert.ok(RUN.slopesUsed.includes("+z"), `+z slope not walked: ${RUN.slopesUsed}`);
  assert.ok(RUN.slopesUsed.includes("-x"), `-x slope not walked: ${RUN.slopesUsed}`);
});

test("sections bot: the goal is reached at goal height, on the pad, after the last checkpoint", () => {
  assert.equal(RUN.outcome, "goal");
  assert.ok(Math.abs(RUN.pos.y - stage.goal.y) < 2, `feet y ${RUN.pos.y} vs goal y ${stage.goal.y}`);
  assert.ok(RUN.lit.includes(3), "last checkpoint lit before the goal");
});
