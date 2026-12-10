// T109: the speed-run bot on snow.json section 1 (spawn -> checkpoint 1) WITH the ice rules: the same loop as stage-length.mjs
// (controller, fixed-step loop, collision, steering 1.2 m ahead on the rail, walk speed 4 m/s) but the controller gets the surface
// under the feet (logic/ice.js), like physicsStep() in src/main.js. Checks: no fall, cp1 reached, at least 120 s (the 2-minute rule),
// no stall. Prints the time and how long she spent on ice.
// Run: npm run test:stages
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../../src/world/collision.js";
import { createController, step } from "../../src/logic/controller.js";
import { createLoop } from "../../src/core/loop.js";
import { closestOnRail } from "../../src/logic/rail.js";
import { createSurfaceMap } from "../../src/logic/ice.js";
import { assembleStage } from "../../src/world/assemble.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../../src/config.json");
const FRAME = 1 / 60, LOOK_AHEAD = 1.2, PROBE = 0.4;

function run(useIce) {
  const stage = assembleStage(read("../../public/stages/snow.json"));
  const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const cum = [0];
  for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
  const aheadOf = (pos, dist) => {
    const c = closestOnRail(RAIL, pos), t = Math.min(cum[cum.length - 1], c.t + dist);
    let i = 1;
    while (i < RAIL.length - 1 && cum[i] < t) i++;
    const a = RAIL[i - 1], b = RAIL[i], f = Math.max(0, Math.min(1, (t - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)));
    return { x: a[0] + (b[0] - a[0]) * f, z: a[2] + (b[2] - a[2]) * f };
  };
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: [] });
  const ice = createSurfaceMap(stage.pieces), ctrl = createController(cfg), loop = createLoop();
  const pos = { x: stage.spawn.x, y: stage.spawn.y + 0.05, z: stage.spawn.z };
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true, sprint: false };
  const cp = stage.checkpoints[0];
  let t = 0, onIce = 0, outcome = "timeout", best = -Infinity, bestAt = 0, maxSpeed = 0;
  while (t < 400) {
    const grounded = world.groundedAt(pos), aim = aheadOf(pos, LOOK_AHEAD);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const ahead = world.groundHeight(pos.x + dx * PROBE, pos.z + dz * PROBE, pos.y + 1);
    input.moveX = dx; input.moveY = dz;
    input.jumpPressed = grounded && (ahead === -Infinity || ahead < pos.y - 0.3 || ahead > pos.y + 0.12);
    const surfaceNow = useIce && grounded ? ice.at(pos) : null;
    if (surfaceNow === "ice") onIce += FRAME;
    loop.frame(FRAME, input, (inp, dt) => {
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: false }, dt, g, useIce && g ? ice.at(pos) : null);
      world.move(pos, out.vx, out.vy, out.vz, dt);
    });
    t += FRAME;
    maxSpeed = Math.max(maxSpeed, Math.hypot(ctrl.vx, ctrl.vz));
    if (pos.y < stage.killY) { outcome = "fell"; break; }
    if (Math.hypot(pos.x - cp.x, pos.z - cp.z) < (cp.radius ?? 3) && Math.abs(pos.y - cp.y) < 2) { outcome = "cp1"; break; }
    const c = closestOnRail(RAIL, pos);
    if (c.t > best + 0.5) { best = c.t; bestAt = t; }
    if (t - bestAt > 8) { outcome = "stuck at rail " + best.toFixed(1); break; }
  }
  return { outcome, t, onIce, maxSpeed };
}

test("snow section 1 with ice: the bot reaches checkpoint 1, no fall, no stall, at least 120 s", () => {
  const r = run(true), base = run(false);
  console.log(`# snow section 1: with ice ${r.t.toFixed(1)} s (${r.onIce.toFixed(1)} s on ice), without ice ${base.t.toFixed(1)} s, top speed ${r.maxSpeed.toFixed(2)} m/s`);
  assert.equal(r.outcome, "cp1");
  assert.ok(r.t >= 120, `${r.t} s`);
  assert.ok(r.onIce > 40, `time on ice ${r.onIce}`);
});
