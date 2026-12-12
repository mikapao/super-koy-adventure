// T128: a full bot run of the Ice Wolf trial on the real snow stage, wired like src/main.js: from the arena checkpoint, through the arrival
// opening (the trigger), the fight with the real controller, the collision world (stage pieces + the gate + the two lake seals + the arena's
// pillar / lamp (T130) colliders, rebuilt when the arena's collider key changes), the keep-in, hearts (logic/health.js) with the
// knock-back, the fight camera (logic/camera.js stepWolfCamera: the stick is camera-relative, as in main.js), then the friendly wolf and the
// walk to the stone gate. The bot's brain is the T127 demo bot (createWolfDemoBot): it steers the stick toward its goal and its shots hit at
// once. A second run stands still in the middle of the lake: it loses all hearts, comes back at the checkpoint and the trial starts again at
// round 1. Run: npm run test:stages
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../../src/world/assemble.js";
import { wolfArenaLayout } from "../../src/world/setpieces/wolfLake.js";
import { WOLF, createWolfBoss, startWolfBoss, updateWolfBoss, damageWolfBoss, resetWolfBoss, wolfBar } from "../../src/logic/wolfBoss.js";
import { createWorld } from "../../src/world/collision.js";
import { createController, step } from "../../src/logic/controller.js";
import { createHealth, hit, refill, grantInvuln } from "../../src/logic/health.js";
import { gatePieces, nearGate, gateFront } from "../../src/logic/gate.js";
import { wolfCameraInit, stepWolfCamera, WOLF_CAMERA } from "../../src/logic/camera.js";
import { loadMikoyEnv } from "../babylon-node.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const json = read("../../public/stages/snow.json"), cfg = read("../../src/config.json");
const stage = assembleStage(json), lake = stage.wolfLake, layout = wolfArenaLayout(lake, json.wolfArena);
const P = cfg.player, DT = 1 / 60;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const KNOCK = { speed: 6.5, back: 2.5, hop: 4.5, time: 0.35 }; // main.js WOLF_KNOCK

async function makeArena() {
  const env = await loadMikoyEnv();
  const engine = new env.NullEngine(), scene = new env.Scene(engine);
  const { createWolf } = await import("../../src/actors/boss/wolf.js");
  const { createWolfArena, createWolfDemoBot } = await import("../../src/actors/boss/wolfArena.js");
  const wolf = createWolf(scene);
  const arena = createWolfArena(scene, layout, { wolf, sparkles: { burst() {} } });
  return { engine, wolf, arena, createWolfDemoBot };
}

// One run. mode "bot" = the demo bot plays; "still" = she walks to the lake middle and stands there.
async function run(mode, { maxTime = 420 } = {}) {
  const { engine, wolf, arena, createWolfDemoBot } = await makeArena();
  const b = createWolfBoss(layout.def), bot = createWolfDemoBot(b);
  const health = createHealth(), ctrl = createController(cfg);
  const cp = stage.checkpoints[stage.checkpoints.length - 1];
  const pos = { x: cp.x, y: cp.y + 0.05, z: cp.z };
  const fighting = () => ["matador", "lamps", "pause", "defeated"].includes(b.phase) && !done;
  let done = false, key = "", world = null, knock = { x: 0, z: 0, t: 0 };
  const friend = layout.toWorld({ x: -6.5, z: 12.5 });
  const rebuild = () => {
    const k = done ? "done" : (fighting() ? "seal" : "open") + arena.colliderKey(b);
    if (k === key && world) return;
    key = k;
    const extra = done ? [{ type: "disc", x: friend.x, y: lake.y + 1.5, z: friend.z, r: 1.3, h: 3, barrier: true }] : (fighting() ? lake.seal : []).concat(arena.colliders(b));
    world = createWorld({ player: P, pieces: stage.pieces.concat(gatePieces(stage.goal), extra), movers: [] });
  };
  rebuild();
  let cam = wolfCameraInit(Math.atan2(lake.x - pos.x, lake.z - pos.z)), camPos = null, camLook = null;
  const out = { hits: 0, depleted: 0, starts: 0, outside: 0, maxR: 0, maxCamRate: 0, inView: 0, viewSamples: 0, rounds: new Set(), lit: 0, restartRound: null, gate: false, t: 0, fightTime: 0, barMax: 0 };
  let t = 0, prevYaw = null, fightT0 = 0;
  const target = { x: lake.x, z: lake.z };
  while (t < maxTime) {
    // ---- the stick (camera-relative, as main.js physicsStep) ----
    let want = null, shots = [];
    if (done) { const g = gateFront(stage.goal); want = { x: g.x, z: g.z }; }
    else if (b.phase === "idle") want = mode === "still" && out.starts > 0 && out.depleted === 0 ? null : target;
    else if (mode === "bot") { const r = bot.step(DT, { x: pos.x, y: pos.y, z: pos.z }); want = r.feet; shots = r.shots; }
    else if (mode === "still") want = out.depleted > 0 ? null : target;
    let mx = 0, mz = 0;
    if (want) {
      const dx = want.x - pos.x, dz = want.z - pos.z, d = Math.hypot(dx, dz);
      if (d > 0.05) { const m = Math.min(1, d / (P.walkSpeed * DT * 2)); mx = (dx / d) * m; mz = (dz / d) * m; }
    }
    let fx = 0, fz = 1;
    if (camPos) { fx = camLook.x - camPos.x; fz = camLook.z - camPos.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; }
    const sy = mx * fx + mz * fz, sx = mx * fz - mz * fx; // the stick a player would push
    const moveX = fx * sy + fz * sx, moveY = fz * sy - fx * sx; // main.js: back to the world
    // ---- physics (main.js physicsStep) ----
    const grounded = world.groundedAt(pos);
    let push = null;
    if (knock.t > 0) { const f = knock.t / KNOCK.time; push = { x: knock.x * f, z: knock.z * f }; knock.t = Math.max(0, knock.t - DT); }
    const ahead = world.groundHeight(pos.x + moveX * 0.4, pos.z + moveY * 0.4, pos.y + 1);
    const jump = done && grounded && (moveX || moveY) && ahead > pos.y + 0.12;
    const o = step(ctrl, { moveX, moveY, jumpPressed: !!jump, jumpHeld: true, sprint: false }, DT, grounded, null, push);
    world.move(pos, o.vx, o.vy, o.vz, DT);
    if (fighting()) {
      const dx = pos.x - lake.x, dz = pos.z - lake.z, d = Math.hypot(dx, dz), lim = lake.r - P.radius;
      if (d > lim) { pos.x = lake.x + (dx / d) * lim; pos.z = lake.z + (dz / d) * lim; }
    } else if (b.phase === "idle" && !done) {
      const T = layout.trigger;
      if ((pos.x - T.x) * T.dx + (pos.z - T.z) * T.dz >= 0 && Math.hypot(pos.x - lake.x, pos.z - lake.z) < lake.r + 1 && Math.abs(pos.y - lake.y) < 3) {
        startWolfBoss(b); arena.show(); out.starts++; cam = wolfCameraInit(Math.atan2(camLook ? camLook.x - camPos.x : 0, camLook ? camLook.z - camPos.z : 1));
        if (out.starts === 1) fightT0 = t;
        if (out.depleted > 0 && out.restartRound === null) out.restartRound = { round: b.round, phase: b.phase, pillars: b.pillars.filter((p) => p.alive).length };
      }
    }
    if (pos.y < stage.killY) { out.fell = true; break; }
    // ---- combat (main.js updateCombat / updateWolfFight) ----
    for (const tg of shots) if (damageWolfBoss(b, tg) === "lit") out.lit++;
    if (!done) for (const ev of updateWolfBoss(b, DT, pos, P.radius)) {
      if (ev.type === "hit") {
        const r = hit(health, t);
        if (r === "hurt") {
          out.hits++;
          const L = b.lane;
          if (ev.source === "charge") { const s = (pos.x - L.sx) * L.uz - (pos.z - L.sz) * L.ux >= 0 ? 1 : -1; knock = { x: L.uz * s * KNOCK.speed + L.ux * KNOCK.back, z: -L.ux * s * KNOCK.speed + L.uz * KNOCK.back, t: KNOCK.time }; }
          else { const dx = pos.x - b.breath.x, dz = pos.z - b.breath.z, d = Math.hypot(dx, dz) || 1; knock = { x: (dx / d) * KNOCK.speed, z: (dz / d) * KNOCK.speed, t: KNOCK.time }; }
          if (world.groundedAt(pos)) ctrl.vy = KNOCK.hop;
        }
        if (r === "depleted") { // main.js applyHealthResult: refill, the trial back to idle round 1, back at the checkpoint
          out.hits++; out.depleted++;
          refill(health); resetWolfBoss(b);
          pos.x = cp.x; pos.y = cp.y + 0.05; pos.z = cp.z; ctrl.vx = ctrl.vy = ctrl.vz = 0; knock.t = 0;
          grantInvuln(health, t);
          break;
        }
      }
      if (ev.type === "defeated") { out.defeatedAt = t; }
    }
    if (b.phase === "defeated" && !done && t - out.defeatedAt > 2.5) { done = true; arena.finish({ friend: { ...friend, heading: 0 } }); out.fightTime = t - fightT0; }
    arena.update(DT, b, pos);
    if (b.wolf.state === "dizzy") { const c = arena.crownPoint(); b.crystalTarget.x = c.x; b.crystalTarget.z = c.z; b.crystalTarget.y = c.y - 0.6; }
    rebuild();
    if (fighting()) {
      out.rounds.add(b.round);
      out.barMax = Math.max(out.barMax, wolfBar(b));
      const r = Math.hypot(pos.x - lake.x, pos.z - lake.z);
      out.maxR = Math.max(out.maxR, r);
      if (r > lake.r) out.outside++;
    }
    // ---- the fight camera (main.js updateWolfCamera) ----
    if (fighting()) {
      const interest = [{ x: b.wolf.x, z: b.wolf.z, w: 1 }];
      if (b.phase === "lamps") { // T130 (main.js updateWolfCamera): + the nearest unlit lamp
        let lamp = null, bd = Infinity;
        for (const l of b.lamps) { if (l.lit) continue; const d = Math.hypot(l.x - pos.x, l.z - pos.z); if (d < bd) { bd = d; lamp = l; } }
        if (lamp) interest.push({ x: lamp.x, z: lamp.z, w: 0.8 });
      }
      const res = stepWolfCamera(cam, { player: pos, interest }, DT);
      cam = res.state;
      if (prevYaw !== null) out.maxCamRate = Math.max(out.maxCamRate, Math.abs(wrap(res.yaw - prevYaw)) / DT);
      prevYaw = res.yaw;
      const k = 1 - Math.exp(-cfg.camera.smoothing * DT);
      if (!camPos) { camPos = { ...res.position }; camLook = { ...res.lookAt }; }
      for (const a of ["x", "y", "z"]) { camPos[a] += (res.position[a] - camPos[a]) * k; camLook[a] += (res.lookAt[a] - camLook[a]) * k; }
      const dw = Math.hypot(b.wolf.x - pos.x, b.wolf.z - pos.z);
      if (dw > 6) { // is the wolf on screen (within 35 degrees of the view's middle, a 60 degree fov camera on a wide screen)?
        out.viewSamples++;
        const view = Math.atan2(camLook.x - camPos.x, camLook.z - camPos.z), toWolf = Math.atan2(b.wolf.x - camPos.x, b.wolf.z - camPos.z);
        if (Math.abs(wrap(toWolf - view)) < (35 * Math.PI) / 180) out.inView++;
      }
    } else { prevYaw = null; if (!done || !camPos) { camPos = { x: pos.x - Math.sin(cam.yaw) * 4, y: pos.y + 2.2, z: pos.z - Math.cos(cam.yaw) * 4 }; camLook = { x: pos.x + Math.sin(cam.yaw) * 2.5, y: pos.y, z: pos.z + Math.cos(cam.yaw) * 2.5 }; } }
    t += DT;
    if (done && nearGate(pos, stage.goal) && world.groundedAt(pos)) { out.gate = true; break; }
    if (mode === "still" && out.restartRound) break;
  }
  out.t = t; out.phase = b.phase; out.round = b.round;
  arena.dispose(); wolf.dispose(); engine.dispose();
  return out;
}

test("the whole trial: the bot plays it from the arena checkpoint to the stone gate (seals, keep-in, camera, hearts)", async () => {
  const r = await run("bot");
  console.log(`# wolf trial bot: fight ${r.fightTime.toFixed(1)} s game time, at the gate after ${r.t.toFixed(1)} s, hits ${r.hits}, lamps lit ${r.lit}, all hearts lost ${r.depleted}x, rounds ${[...r.rounds].join(",")}, max r ${r.maxR.toFixed(2)} m, camera max ${r.maxCamRate.toFixed(2)} rad/s, wolf in view ${(100 * r.inView / Math.max(1, r.viewSamples)).toFixed(0)}% of ${r.viewSamples}`);
  assert.ok(!r.fell, "never falls");
  assert.equal(r.phase, "defeated");
  assert.deepEqual([...r.rounds].sort(), [1, 2, 3, 4]);
  assert.equal(r.lit, 7, "T130: 3 + 4 lamps lit, one shot each");
  assert.ok(r.barMax >= 0.999, "the bar fills");
  assert.equal(r.outside, 0, "she stays on the lake during the fight");
  assert.ok(r.maxR <= lake.r, `max r ${r.maxR}`);
  assert.ok(r.maxCamRate <= WOLF_CAMERA.turnRate + 1e-6, `camera turn ${r.maxCamRate}`);
  assert.ok(r.inView / r.viewSamples >= 0.75, `the wolf is on screen ${r.inView} / ${r.viewSamples}`);
  assert.ok(r.gate, "after the end she walks past the friendly wolf to the stone gate");
  assert.ok(r.depleted === 0, "the bot never loses all hearts");
});

test("losing all hearts: back at the arena checkpoint, the trial waits at round 1 and starts again at round 1 (all pillars)", async () => {
  const r = await run("still", { maxTime: 200 });
  console.log(`# standing still in the lake: hits ${r.hits}, all hearts lost ${r.depleted}x, restart ${JSON.stringify(r.restartRound)} after ${r.t.toFixed(1)} s`);
  assert.ok(r.depleted >= 1);
  assert.ok(r.hits >= 3);
  assert.deepEqual(r.restartRound, { round: 1, phase: "matador", pillars: layout.def.pillars.length });
  assert.ok(WOLF.rounds === 4);
});
