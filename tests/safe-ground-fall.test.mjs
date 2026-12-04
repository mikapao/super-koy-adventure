// T21 simulation: walk on the forest stage, sample safe ground the way main.js does, step off the
// open end of the first floor block (z = 36), fall, respawn at the safe point, and check it is solid
// ground at least 0.6 m from an edge and that standing there is stable.
// Uses the real controller, collision, fixed-step loop, health and safeGround code. The respawn
// steps mirror applyHealthResult() / respawnAt() in src/main.js (main.js itself needs Babylon).
// Run: node --test tests/safe-ground-fall.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createLoop } from "../src/core/loop.js";
import { createHealth, fall, grantInvuln, isInvulnerable } from "../src/logic/health.js";
import { createSafeGround, noteGrounded, safePoint, MIN_EDGE } from "../src/logic/safeGround.js";
import { closestOnRail } from "../src/logic/rail.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const forest = read("../public/stages/forest-greybox.json");
const RAIL = forest.rail.map((p) => [p.x, p.y || 0, p.z]);
const FRAME = 1 / 60;
const HALF = cfg.player.height / 2;   // main.js keeps the mesh centre at feet + half
const LEDGE_Z = 36;                   // far end of the first floor block (piece at z 18, d 36)

function makeRig() {
  const world = createWorld({ player: cfg.player, pieces: forest.pieces });
  return {
    world,
    ctrl: createController(cfg),
    loop: createLoop(),
    pos: { x: forest.spawn.x, y: forest.spawn.y + 0.05, z: forest.spawn.z },
    input: { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false },
    simT: 0,
  };
}

// One rendered frame (1/60 s) of fixed physics steps. Same order as physicsStep() in main.js.
// `sg` is the safe-ground store, or null when sampling is off.
function frame(rig, sg, moveY) {
  rig.input.moveY = moveY;
  rig.loop.frame(FRAME, rig.input, (inp, dt) => {
    const grounded = rig.world.groundedAt(rig.pos);
    const out = step(rig.ctrl, { moveX: 0, moveY: inp.moveY, jumpPressed: false, jumpHeld: false, sprint: false }, dt, grounded);
    rig.world.move(rig.pos, out.vx, out.vy, out.vz, dt);
    rig.simT += dt;
    if (sg && out.vy <= 0 && rig.world.groundedAt(rig.pos)) {
      noteGrounded(sg, rig.pos, rig.world.distanceToEdge(rig.pos), false, rig.simT);
    }
  });
}

const fellBelowKillY = (rig) => rig.pos.y + HALF < forest.killY; // same test as main.js

test("forest: walk to the ledge, step off, fall, respawn on safe ground, stand still", () => {
  const rig = makeRig();
  const sg = createSafeGround();
  const health = createHealth();

  // 1. Walk forward (+z, along the rail) and sample as we go, until the player falls.
  let reachedLedge = false, fell = false, zWhenFell = null, sampledBeforeLedge = false;
  for (let i = 0; i < 60 * 15 && !fell; i++) {
    frame(rig, sg, 1);
    if (rig.pos.z >= LEDGE_Z) reachedLedge = true;
    if (!reachedLedge && safePoint(sg)) sampledBeforeLedge = true;
    if (fellBelowKillY(rig)) { fell = true; zWhenFell = rig.pos.z; }
  }
  assert.ok(reachedLedge, `walker never reached z ${LEDGE_Z} (at z=${rig.pos.z.toFixed(2)})`);
  assert.ok(fell, "walker did not fall after stepping off the ledge");
  assert.ok(sampledBeforeLedge, "no safe point was stored before the ledge");

  // 2. The stored safe point: on solid ground, >= 0.6 m from any edge, and recent (within ~1 m of the ledge).
  const sp = safePoint(sg);
  assert.ok(sp, "safePoint is null after the walk");
  console.log(`# safe point x=${sp.x.toFixed(3)} y=${sp.y.toFixed(3)} z=${sp.z.toFixed(3)}; fell at z=${zWhenFell.toFixed(2)}`);
  assert.ok(rig.world.groundedAt(sp), "safe point is not grounded");
  assert.ok(Math.abs(rig.world.groundHeight(sp.x, sp.z, sp.y) - sp.y) < 1e-6, "safe point is not on a walkable surface");
  const edge = rig.world.distanceToEdge(sp);
  assert.ok(edge >= MIN_EDGE, `safe point is ${edge.toFixed(3)} m from an edge, need >= ${MIN_EDGE}`);
  assert.ok(sp.z <= LEDGE_Z - MIN_EDGE + 1e-9, `safe point z=${sp.z} is closer than 0.6 m to the ledge at z=${LEDGE_Z}`);
  assert.ok(sp.z >= LEDGE_Z - MIN_EDGE - 1.25, `safe point z=${sp.z} is stale (more than ~1.25 m from the last allowed spot)`);

  // 3. Respawn like applyHealthResult(): one heart lost, feet placed at the safe point, facing the rail, 1.5 s invuln.
  const result = fall(health, rig.simT);
  assert.equal(result, "respawn", "first fall should leave hearts");
  assert.equal(health.hearts, 2);
  rig.pos.x = sp.x; rig.pos.y = sp.y + 0.05; rig.pos.z = sp.z;
  rig.ctrl.vx = rig.ctrl.vy = rig.ctrl.vz = 0;
  rig.ctrl.jumping = false;
  grantInvuln(health, rig.simT);
  const tangent = closestOnRail(RAIL, sp).tangent;
  assert.ok(tangent.z > 0.999 && Math.abs(tangent.x) < 1e-6, `rail tangent at safe point should be +z, got (${tangent.x}, ${tangent.z})`);
  assert.ok(isInvulnerable(health, rig.simT), "not invulnerable right after respawn");

  // 4. Stand still with no input for 2 s. It must not fall again and must stay grounded on the point.
  const startT = rig.simT;
  let minY = Infinity, lowestBelowKill = false, notGroundedAfterSettle = 0, maxRise = -Infinity;
  while (rig.simT - startT < 2) {
    frame(rig, null, 0);
    if (fellBelowKillY(rig)) lowestBelowKill = true;
    minY = Math.min(minY, rig.pos.y);
    maxRise = Math.max(maxRise, rig.pos.y);
    if (rig.simT - startT > 0.2 && !rig.world.groundedAt(rig.pos)) notGroundedAfterSettle++;
  }
  console.log(`# standing: y range ${minY.toFixed(4)}..${maxRise.toFixed(4)}, not grounded after settle: ${notGroundedAfterSettle} steps`);
  assert.equal(lowestBelowKill, false, "player fell below killY while standing on the safe point");
  assert.ok(minY > sp.y - 0.01, `player sank below the safe point: y=${minY.toFixed(4)} vs ${sp.y}`);
  assert.ok(maxRise < sp.y + 0.1, `player rose off the floor: y=${maxRise.toFixed(4)}`);
  assert.equal(notGroundedAfterSettle, 0, "player was not grounded while standing still");
  assert.ok(Math.abs(rig.pos.y - sp.y) < 1e-3, `player did not settle on the safe point (y=${rig.pos.y})`);
  assert.equal(health.hearts, 2, "no extra heart lost while standing");
  assert.ok(Math.abs(rig.pos.x - sp.x) < 0.01 && Math.abs(rig.pos.z - sp.z) < 0.01, "player drifted off the safe point with no input");
});
