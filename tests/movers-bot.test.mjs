// T28 bots on the Coder's demo stage (team/reports/T28-shots/demo-stage.json, assembled by assembleStage).
// Same loop, controller, collision and order as physicsStep() in src/main.js: update(gameTime, pos) first, then
// groundedAt / step / move. The rollers are stepped every physics step and touch-checked with rollerTouches,
// and a touch goes through health.hit() (so invulnerability is respected).
//
// Bots:
//   walk   walks (4 m/s), jumps over a rolling log when it is about to reach Mikoy.
//   sprint: T50 removed sprint from the game, so this bot also walks (4 m/s). Same jump rule.
//   never  walks and never jumps (should be hit by a log).
// All three steer toward a point 1.2 m ahead on the assembled rail. At a gap (no floor 0.8 m ahead) the bot
// stops and waits until a moving platform is under that point. Jumps are only for logs and small steps.
// Run: node --test tests/movers-bot.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createLoop } from "../src/core/loop.js";
import { closestOnRail } from "../src/logic/rail.js";
import { assembleStage } from "../src/world/assemble.js";
import { platformAt, createRoller, stepRoller, rollerTouches } from "../src/logic/movers.js";
import { createHealth, hit } from "../src/logic/health.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const demo = read("../team/reports/T28-shots/demo-stage.json");
const stage = assembleStage(demo);
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const FRAME = 1 / 60;
const LOOK_AHEAD = 1.2;   // metres along the rail the bot steers toward
const PROBE = 0.4;        // metres ahead for a step up or down
const GAP_PROBE = 0.8;    // metres ahead for a gap (no floor): the bot stops here and waits
const MAX_SIM_S = 300;
const STUCK_S = 12;       // no rail progress for this long counts as stuck (a platform cycle is up to 6 s)

// Precondition: the demo is boxes only (no ramps), so the box lookup below is the whole floor.
const ALL_BOXES = stage.pieces.every((p) => p.type === "box");

// Highest walkable surface under (x, z) at game time t: static boxes (walls and barriers excluded) and moving
// platforms (their top at their current position). -Infinity when there is no floor.
function topAt(x, z, t) {
  let best = -Infinity;
  for (const p of stage.pieces) {
    if (p.wall || p.barrier) continue;
    if (Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2) best = Math.max(best, p.y + p.h / 2);
  }
  for (const m of stage.movers) {
    const q = platformAt(m, t);
    if (Math.abs(x - q.x) <= m.w / 2 && Math.abs(z - q.z) <= m.d / 2) best = Math.max(best, q.y);
  }
  return best;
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

// Lane forward direction (the way Mikoy walks: from the lane's log pop point toward its far end).
const laneDir = (def) => {
  const dx = def.from.x - def.to.x, dz = def.from.z - def.to.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, z: dz / len };
};

function runBot({ name, sprint, jumpLogs, jumpsAllowed = true }) {
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: stage.movers });
  const ctrl = createController(cfg);
  const loop = createLoop();
  const health = createHealth();
  const pos = { x: stage.spawn.x, y: stage.spawn.y + 0.05, z: stage.spawn.z };
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true, sprint: false };
  const lanes = stage.rollers.map((def) => ({ def, r: createRoller(def), fwd: laneDir(def) }));
  const goal = stage.goal;
  const botSpeed = cfg.player.walkSpeed; // T50: no sprint; every bot walks at 4 m/s

  let gameTime = 0, simT = 0, bestT = -Infinity, bestAt = 0;
  let jumps = 0, falls = 0, holdFrames = 0, touches = 0, hurts = 0, rideSteps = 0;
  let logJumps = 0, lastNote = "", outcome = "timeout";
  const lit = new Set();
  world.update(0, pos);

  while (simT < MAX_SIM_S) {
    const grounded = world.groundedAt(pos);
    const aim = railAhead(pos, LOOK_AHEAD);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;

    // Gap ahead (no floor, not even a platform): stop and wait for the platform to arrive.
    const gapGround = topAt(pos.x + dx * GAP_PROBE, pos.z + dz * GAP_PROBE, gameTime);
    const gapAhead = gapGround === -Infinity;
    // A step up or down just ahead: jump (never used on the demo, which has no steps, but kept for safety).
    const ahead = topAt(pos.x + dx * PROBE, pos.z + dz * PROBE, gameTime);
    const stepAhead = !gapAhead && ahead !== -Infinity && (ahead > pos.y + 0.12 || ahead < pos.y - 0.3);

    // A rolling log coming at Mikoy: jump when it is within reach of a clear jump (touch band is 0.645 m,
    // jump rises for about 0.1 s and stays high for about 0.5 s, so the log passes under the arc).
    let logComing = false;
    if (jumpLogs) {
      for (const L of lanes) {
        if (L.r.phase !== "roll") continue;
        const rx = L.r.x - pos.x, rz = L.r.z - pos.z;
        const gap = rx * L.fwd.x + rz * L.fwd.z;      // metres ahead along the lane (shrinks as the log comes)
        const across = rz * L.fwd.x - rx * L.fwd.z;   // metres to the side
        const closing = botSpeed + L.def.speed;
        const trigger = 0.645 + closing * 0.25;
        if (gap > 0 && gap <= trigger && Math.abs(across) < L.def.length / 2) logComing = true;
      }
    }

    input.moveX = gapAhead ? 0 : dx;
    input.moveY = gapAhead ? 0 : dz;
    input.sprint = false; // T50: no sprint in the game
    input.jumpPressed = jumpsAllowed && grounded && (logComing || stepAhead);
    if (gapAhead && grounded) holdFrames++;
    if (input.jumpPressed) {
      jumps++;
      if (logComing) logJumps++;
    }

    loop.frame(FRAME, input, (inp, dt) => {
      gameTime += dt;
      // Physics order as physicsStep() in main.js: platforms first, then ground, then move.
      if (world.update(gameTime, pos).onMoving) rideSteps++;
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: inp.sprint }, dt, g);
      world.move(pos, out.vx, out.vy, out.vz, dt);
      // Rolling logs: step and touch (as updateCombat() in main.js, one check per step here).
      for (const L of lanes) {
        stepRoller(L.r, L.def, dt, pos);
        if (rollerTouches(L.r, L.def, pos, cfg.player)) {
          touches++;
          const res = hit(health, gameTime);
          if (res !== "ignored") { hurts++; lastNote = `hit by a log at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} t=${gameTime.toFixed(2)}`; }
        }
      }
    });
    simT += FRAME;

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
  return { name, outcome, simT, jumps, logJumps, falls, holdFrames, rideSteps, touches, hurts, lastNote, lit: [...lit].sort(), bestT, pos: { ...pos } };
}

// One run per bot, shared by the tests (the bots are deterministic).
const WALK = runBot({ name: "walk", sprint: false, jumpLogs: true });
const SPRINT = runBot({ name: "sprint", sprint: false, jumpLogs: true }); // T50: walks at 4 m/s (sprint removed)
const NEVER = runBot({ name: "never", sprint: false, jumpLogs: false, jumpsAllowed: false });

const line = (r) => `# ${r.name} bot: outcome=${r.outcome} time=${r.simT.toFixed(1)} s jumps=${r.jumps} (log jumps ${r.logJumps}) falls=${r.falls} waiting frames=${r.holdFrames} riding steps=${r.rideSteps} log touches=${r.touches} hurts=${r.hurts} rail=${r.bestT.toFixed(1)} m ${r.lastNote}`;

test("movers bot: demo stage is boxes only and carries 2 platforms and 2 lanes (the pieces the bots rely on)", () => {
  assert.ok(ALL_BOXES, "all pieces are boxes");
  assert.equal(stage.movers.length, 2, "two moving platforms");
  assert.equal(stage.rollers.length, 2, "two rolling lanes");
});

test("movers bot: walk bot finishes the demo stage with 0 falls", () => {
  console.log(line(WALK));
  assert.equal(WALK.falls, 0, `falls: ${WALK.lastNote}`);
  assert.equal(WALK.outcome, "goal", `walk bot did not reach the goal: ${WALK.outcome} (${WALK.lastNote})`);
});

test("movers bot: sprint bot finishes the demo stage with 0 falls", () => {
  console.log(line(SPRINT));
  assert.equal(SPRINT.falls, 0, `falls: ${SPRINT.lastNote}`);
  assert.equal(SPRINT.outcome, "goal", `sprint bot did not reach the goal: ${SPRINT.outcome} (${SPRINT.lastNote})`);
});

test("movers bot: walk and sprint bots jump the logs they meet and are not hit", () => {
  assert.ok(WALK.logJumps >= 1, `walk bot log jumps ${WALK.logJumps}`);
  assert.ok(SPRINT.logJumps >= 1, `sprint bot log jumps ${SPRINT.logJumps}`);
  assert.equal(WALK.hurts, 0, `walk bot hurt: ${WALK.lastNote}`);
  assert.equal(SPRINT.hurts, 0, `sprint bot hurt: ${SPRINT.lastNote}`);
});

test("movers bot: the never-jumping bot is hit by a log (touch takes a heart)", () => {
  console.log(line(NEVER));
  assert.equal(NEVER.jumps, 0, "never presses jump");
  assert.equal(NEVER.logJumps, 0, "no log jump");
  assert.ok(NEVER.touches >= 1, `no log touch: ${NEVER.lastNote}`);
  assert.ok(NEVER.hurts >= 1, `no heart lost: ${NEVER.lastNote}`);
});

test("movers bot: the walk and sprint bots wait at a gap and ride a platform (no fall, carried while on it)", () => {
  assert.ok(WALK.holdFrames > 0, `walk bot never waited at a gap (${WALK.holdFrames} frames)`);
  assert.ok(SPRINT.holdFrames > 0, `sprint bot never waited at a gap (${SPRINT.holdFrames} frames)`);
  assert.ok(WALK.rideSteps > 0, "walk bot rode a platform (onMoving true on some steps)");
  assert.ok(SPRINT.rideSteps > 0, "sprint bot rode a platform");
  assert.equal(WALK.falls, 0);
  assert.equal(SPRINT.falls, 0);
});
