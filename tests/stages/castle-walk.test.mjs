// T161: the walking bot on the castle stage (public/stages/candy-castle.json): the same loop as the other stage bots (controller, fixed-step
// loop, collision, steering 1.2 m ahead on the rail, walk speed) from the dock at the moored balloon over the pier and the forecourt to the
// keyhole door. There it first pushes on into the shut door (it must hold), then "interacts": the key sequence runs on its clock with the
// controls locked (castlePlan.js doorSeqAt / doorSeqEvents: 5 keys in, unlock, swing, done), the world is rebuilt with the open door, and it
// walks on through the hallway, past checkpoint 2 at the theatre's entrance, down the aisle and up the stage's two steps to the middle.
// Checks: no fall, never stuck, the door held while shut, every sequence event once and in order, checkpoint 2 passed, the stage floor reached
// (feet at the arena's groundY), about a minute in all (40-80 s).
// Run: npm run test:stages
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../../src/world/collision.js";
import { createController, step } from "../../src/logic/controller.js";
import { createLoop } from "../../src/core/loop.js";
import { closestOnRail } from "../../src/logic/rail.js";
import { castleDoorPieces, nearCastleDoor, doorSeqAt, doorSeqEvents, doorSeqLength } from "../../src/world/dessert/castlePlan.js";
import { loadMikoyEnv } from "../babylon-node.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../../src/config.json"), json = read("../../public/stages/candy-castle.json"), L = json.castle;
const FRAME = 1 / 60, LOOK_AHEAD = 1.2;

test("castle: the bot walks dock -> pier -> door (interact: the keys, it opens) -> hallway -> checkpoint 2 -> the stage floor, no fall, about a minute", async () => {
  await loadMikoyEnv(); // (pieces.js imports Babylon: the test resolve hook)
  const { totemSpot, totemPiece } = await import("../../src/world/pieces.js");
  const RAIL = json.rail.map((p) => [p.x, p.y || 0, p.z]);
  const totems = json.checkpoints.map((c) => totemPiece(totemSpot(c, RAIL))); // (as main.js placeCheckpointPillars)
  const cum = [0];
  for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
  const aheadOf = (pos, dist) => {
    const c = closestOnRail(RAIL, pos), t = Math.min(cum[cum.length - 1], c.t + dist);
    let i = 1;
    while (i < RAIL.length - 1 && cum[i] < t) i++;
    const a = RAIL[i - 1], b = RAIL[i], f = Math.max(0, Math.min(1, (t - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)));
    return { x: a[0] + (b[0] - a[0]) * f, z: a[2] + (b[2] - a[2]) * f };
  };
  const mk = (open) => createWorld({ player: cfg.player, pieces: json.pieces.concat(totems, castleDoorPieces(L, open)), movers: [] });
  let world = mk(false), open = false;
  const ctrl = createController(cfg), loop = createLoop();
  const pos = { x: json.spawn.x, y: json.spawn.y + 0.05, z: json.spawn.z };
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false };
  const cp2 = json.checkpoints[1], A = json.arena;
  let t = 0, outcome = "timeout", best = -Infinity, bestAt = 0, minY = Infinity, cp2At = null, doorAt = null, held = null, events = [];
  const walk = (seconds, dirFn) => {
    for (let k = 0; k < Math.round(seconds / FRAME); k++) {
      const d = dirFn();
      input.moveX = d.x; input.moveY = d.z;
      loop.frame(FRAME, input, (inp, dt) => {
        const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: false, jumpHeld: false, sprint: false }, dt, world.groundedAt(pos), null);
        world.move(pos, out.vx, out.vy, out.vz, dt);
      });
      t += FRAME;
      minY = Math.min(minY, pos.y);
    }
  };
  while (t < 200) {
    if (!open && nearCastleDoor(L, pos)) {
      // the shut door holds: 1.5 s pushing straight on
      walk(1.5, () => ({ x: 0, z: 1 }));
      held = pos.z;
      // interact: the sequence on its clock, controls locked (she stands still)
      doorAt = t;
      const T = doorSeqLength(), still = { ...pos };
      let s = 0;
      while (!doorSeqAt(s).done) { const s1 = s + FRAME; events.push(...doorSeqEvents(s, s1)); s = s1; walk(FRAME, () => ({ x: 0, z: 0 })); }
      assert.ok(Math.hypot(pos.x - still.x, pos.z - still.z) < 0.05, "she stands still while the keys fly");
      assert.ok(Math.abs(s - T) < 0.05);
      open = true; world = mk(true);
      continue;
    }
    const aim = aheadOf(pos, LOOK_AHEAD);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const len = Math.hypot(dx, dz) || 1;
    walk(FRAME, () => ({ x: dx / len, z: dz / len }));
    if (pos.y < json.killY) { outcome = "fell"; break; }
    if (!cp2At && Math.hypot(pos.x - cp2.x, pos.z - cp2.z) < 3 && Math.abs(pos.y - cp2.y) < 2) cp2At = t;
    if (Math.hypot(pos.x - A.stage.x, pos.z - A.stage.z) < 1.0 && Math.abs(pos.y - A.groundY) < 0.02) { outcome = "stage"; break; }
    const c = closestOnRail(RAIL, pos);
    if (c.t > best + 0.5) { best = c.t; bestAt = t; }
    if (t - bestAt > 10) { outcome = "stuck at rail " + best.toFixed(1); break; }
  }
  console.log(`# castle walk: ${outcome} in ${t.toFixed(1)} s (the door at ${doorAt && doorAt.toFixed(1)} s, held at z ${held && held.toFixed(2)}, checkpoint 2 at ${cp2At && cp2At.toFixed(1)} s), lowest feet ${minY.toFixed(3)}`);
  assert.equal(outcome, "stage");
  assert.ok(doorAt !== null && held < L.door.z - 0.1, `the shut door held (z ${held})`);
  assert.equal(events.length, 13, `every event once (${events.map((e) => e.type).join(" ")})`);
  assert.deepEqual(events.filter((e) => e.type === "keyIn").map((e) => e.i), [0, 1, 2, 3, 4], "5 keys in, one by one");
  assert.deepEqual(events.slice(-3).map((e) => e.type), ["unlock", "swing", "done"]);
  assert.ok(cp2At !== null && cp2At > doorAt, "checkpoint 2 after the door");
  assert.ok(minY > -0.05, `never off the floor (lowest feet ${minY})`);
  assert.ok(t > 40 && t < 80, `about a minute: ${t.toFixed(1)} s`);
});
