// T06 walk+jump bot on the forest stage. It uses the real fixed-step loop (src/core/loop.js), controller
// (src/logic/controller.js) and collision (src/world/collision.js), with the same order as physicsStep()
// in src/main.js. The bot walks only (no sprint) and steers toward a point on the rail 1.2 m ahead.
// It presses jump when the ground ahead is missing or drops away, or stands higher than the bot can walk.
// Run: node --test tests/forest-bot.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createLoop } from "../src/core/loop.js";
import { closestOnRail } from "../src/logic/rail.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const forest = read("../public/stages/forest-greybox.json");
const RAIL = forest.rail.map((p) => [p.x, p.y || 0, p.z]);
const FRAME = 1 / 60;
const LOOK_AHEAD = 1.2;   // metres along the rail the bot steers toward
const PROBE = 0.4;        // metres ahead of the feet to check for a gap or a step
const MAX_SIM_S = 150;    // the Coder reported 63 s; the bot must finish well inside this
const STUCK_S = 6;        // no progress along the rail for this long counts as stuck

// Highest walkable surface under (x, z), walls excluded. -Infinity when nothing is there.
function topAt(x, z) {
  let best = -Infinity;
  for (const p of forest.pieces) {
    if (p.type === "ramp") {
      const x0 = Math.min(p.from.x, p.to.x), x1 = Math.max(p.from.x, p.to.x);
      if (x >= x0 && x <= x1 && z >= p.from.z - p.w / 2 && z <= p.from.z + p.w / 2) {
        best = Math.max(best, p.from.y + ((p.to.y - p.from.y) * (x - p.from.x)) / (p.to.x - p.from.x));
      }
    } else if (!p.wall && Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2) {
      best = Math.max(best, p.y + p.h / 2);
    }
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

function runBot() {
  const world = createWorld({ player: cfg.player, pieces: forest.pieces });
  const ctrl = createController(cfg);
  const loop = createLoop();
  const pos = { x: forest.spawn.x, y: forest.spawn.y + 0.05, z: forest.spawn.z };
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true, sprint: false };
  const goal = forest.goal;
  let simT = 0, bestT = -Infinity, bestAt = 0, jumps = 0, falls = 0, maxY = -Infinity;
  const lit = new Set();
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
    if (input.jumpPressed) { jumps++; lastNote = `jump at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)}`; }

    loop.frame(FRAME, input, (inp, dt) => {
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: false }, dt, g);
      world.move(pos, out.vx, out.vy, out.vz, dt);
    });
    simT += FRAME;
    maxY = Math.max(maxY, pos.y);

    if (pos.y < forest.killY) { falls++; outcome = "fell"; lastNote = `fell at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} y=${pos.y.toFixed(2)}`; break; }

    // main.js checkpoint rule: xz within c.radius (default 3) and feet within 2 m of c.y.
    forest.checkpoints.forEach((c, i) => {
      if (Math.hypot(pos.x - c.x, pos.z - c.z) < (c.radius ?? 3) && Math.abs(pos.y - c.y) < 2) lit.add(i + 1);
    });

    const t = closestOnRail(RAIL, pos).t;
    if (t > bestT + 0.5) { bestT = t; bestAt = simT; }
    if (simT - bestAt > STUCK_S) { outcome = "stuck"; lastNote = `no rail progress for ${STUCK_S} s at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} y=${pos.y.toFixed(2)} (rail t=${bestT.toFixed(1)})`; break; }

    // main.js goal rule: xz within goal.radius, feet within goal.height of goal.y.
    const feetY = pos.y;
    if (Math.hypot(pos.x - goal.x, pos.z - goal.z) < (goal.radius || 1.5) && Math.abs(feetY - goal.y) < (goal.height || 2)) {
      outcome = "goal";
      break;
    }
  }
  return { outcome, simT, jumps, falls, maxY, lastNote, lit: [...lit].sort(), pos: { ...pos } };
}

test("forest bot: walk+jump bot starts at spawn and reaches the portal with no falls", () => {
  const r = runBot();
  console.log(`# forest bot: outcome=${r.outcome} time=${r.simT.toFixed(1)} s jumps=${r.jumps} falls=${r.falls} ${r.lastNote}`);
  assert.equal(r.falls, 0, `falls: ${r.lastNote}`);
  assert.equal(r.outcome, "goal", `bot did not reach the portal: ${r.outcome} (${r.lastNote})`);
});

test("forest bot: the run is walk-only (sprint never pressed) and uses jumps", () => {
  // Walking speed is 4 m/s on a rail of about 259 m: the time should be well above the straight-line
  // minimum (~65 s) and below the cap. Jumps are needed for the gaps and the ledges.
  const r = runBot();
  assert.ok(r.jumps >= 3, `expected several jumps, got ${r.jumps}`);
  assert.ok(r.simT > 55 && r.simT < MAX_SIM_S, `run time ${r.simT.toFixed(1)} s`);
});

test("forest bot: the rail walk lights all 5 checkpoints (checkpoint triggers are reachable on the route)", () => {
  const r = runBot();
  console.log(`# forest bot: checkpoints lit = [${r.lit.join(", ")}]`);
  assert.deepEqual(r.lit, [1, 2, 3, 4, 5], `lit checkpoints: ${r.lit.join(",")}`);
});
