// T163: full bot runs of Magic Puppupping's Magic Show on the real castle stage (public/stages/candy-castle.json), wired like src/main.js:
// the collision world (the stage pieces + the checkpoint totems + the open keyhole door; T166: no friend collider any more),
// the real controller on a fixed 60 Hz step, the soft keep-in ring on the round stage, the stage trigger (stepping onto the raised floor), hearts
// (logic/health.js) with the knock-back push, the fight camera (logic/camera.js stepPuppCamera: the stick is camera-relative, as in main.js,
// with the game's smoothing) and the arena (NullEngine: its drawn wand = where the balls leave, setPuppHand).
// Run "win": the arrival (castleArrived saved, the balloon tied: it does not fly), the walk from the dock over the pier and through the hallway
// to the theatre, onto the stage -> the fight -> the T162 demo bot (its brain steers the stick; its shots hit at once) wins all 3 acts ->
// T166 (owner 2026-12-30): the escape scene (logic/puppuppingEscape.js on the game clock: Koy's stick locked, the arena drawing the views; the
// fades as main.js) -> the empty stage, castleDone + riverClean saved -> Koy walks to the replay star in the stage's middle (in range, on the
// floor) -> the walk back to the dock balloon (now untied).
// Run "still": dev &act=2, she stands still on the stage: the moon balls take all 3 hearts -> back at the theatre entrance (checkpoint 2) with
// full hearts, the show idle; she walks onto the stage again -> Act 1 round 1 (no story).
// T164: the "win" bot watches each Act 1 pose 6 s (poseWait) so the posing figures' star bolts fly at her and she steps out of every red zone;
// run "still1": she stands still in Act 1: the star bolts take all 3 hearts -> the entrance -> Act 1 round 1 again.
// T165: the clue box before each act (main.js without dev Skip story: setPuppIntro on): the player reads it CLUE_READ s (standing still, no
// shots) and taps it shut (closePuppIntro); while it is open nothing in the fight may move (out.heldMoves).
// Run: npm run test:stages
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../../src/world/collision.js";
import { createController, step } from "../../src/logic/controller.js";
import { createLoop } from "../../src/core/loop.js";
import { closestOnRail } from "../../src/logic/rail.js";
import { createHealth, hit, refill, grantInvuln } from "../../src/logic/health.js";
import { castleDoorPieces, castleBalloon, atCastleBalloon, castleSpireTop, castleReplaySpot, nearCastleReplay } from "../../src/world/dessert/castlePlan.js";
import { ESCAPE, escapeInsideAt, escapeOutsideAt, escapeEvents } from "../../src/logic/puppuppingEscape.js";
import { PUPP, createPuppBoss, startPuppBoss, updatePuppBoss, damagePuppBoss, resetPuppBoss, puppBar, setPuppHand, setPuppIntro, closePuppIntro, puppIntroOpen } from "../../src/logic/puppuppingBoss.js";
import { wolfCameraInit, stepPuppCamera, puppCameraSpec, PUPP_CAMERA } from "../../src/logic/camera.js";
import { createProgress, getCastleFlag, setCastleFlag, getDessertRiverClean, setDessertRiverClean } from "../../src/logic/progress.js";
import { loadMikoyEnv } from "../babylon-node.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../../src/config.json"), json = read("../../public/stages/candy-castle.json"), L = json.castle, A = json.arena;
const P = cfg.player, DT = 1 / 60, ASPECT = 844 / 390;
const KNOCK = { speed: 5.5, hop: 4.0, time: 0.35 }, SOLID = 0.85; // main.js PUPP_KNOCK, PUPP_SOLID
const CLUE_READ = 2.5; // T165: s the player reads a clue box before the tap
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

// Is the world point q on a 844 x 390 screen of a camera at c looking at l (vertical fov in degrees)?
function onScreen(c, l, q, fovDeg) {
  let fx = l.x - c.x, fy = l.y - c.y, fz = l.z - c.z; const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz); rx /= rl; rz /= rl; // right = forward x up (y up)
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy; // up' = right x forward
  const dx = q.x - c.x, dy = q.y - c.y, dz = q.z - c.z, depth = dx * fx + dy * fy + dz * fz;
  if (depth <= 0.1) return false;
  const t = Math.tan((fovDeg * Math.PI) / 360);
  const sx = (dx * rx + dz * rz) / depth / (t * ASPECT), sy = (dx * ux + dy * uy + dz * uz) / depth / t;
  return Math.abs(sx) <= 1 && Math.abs(sy) <= 1;
}

async function run(mode, { maxTime = 900 } = {}) {
  const env = await loadMikoyEnv();
  const { totemSpot, totemPiece } = await import("../../src/world/pieces.js");
  const { createPuppArena, createPuppDemoBot } = await import("../../src/actors/boss/puppuppingArena.js");
  const engine = new env.NullEngine(), scene = new env.Scene(engine);
  const arena = createPuppArena(scene, A, { sparkles: { burst() {} }, seats: json.seats });
  const RAIL = json.rail.map((p) => [p.x, p.y || 0, p.z]);
  const totems = json.checkpoints.map((c) => totemPiece(totemSpot(c, RAIL)));
  const cum = [0];
  for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
  const railAt = (t) => { t = Math.max(0, Math.min(cum[cum.length - 1], t)); let i = 1; while (i < RAIL.length - 1 && cum[i] < t) i++; const a = RAIL[i - 1], b = RAIL[i], f = Math.max(0, Math.min(1, (t - cum[i - 1]) / (cum[i] - cum[i - 1] || 1))); return { x: a[0] + (b[0] - a[0]) * f, z: a[2] + (b[2] - a[2]) * f }; };
  const progress = createProgress(memStore());
  const b = createPuppBoss(A), bot = createPuppDemoBot(b, mode === "slow3" ? { poseWait: 6, shotEvery: 1.5, think: 1.5 } : { poseWait: 6 }); // (T167 "slow3": a slow player)
  setPuppIntro(b, true); // T165 (main.js beginPuppFight: on unless dev Skip story)
  const still = mode === "still" || mode === "still1";
  const health = createHealth(), ctrl = createController(cfg), loop = createLoop();
  const balloon = castleBalloon(L), replay = castleReplaySpot(L);
  let done = false, world = null;
  const rebuild = () => { world = createWorld({ player: P, pieces: json.pieces.concat(totems, castleDoorPieces(L, true)), movers: [] }); }; // (T166: the same world after the show: no friend)
  rebuild();
  const cp2 = json.checkpoints[1];
  const start = still || mode === "slow3" ? { x: A.stage.x, y: A.groundY, z: A.stage.z - 4.5 } : { x: json.spawn.x, y: json.spawn.y, z: json.spawn.z };
  const pos = { x: start.x, y: start.y + 0.05, z: start.z };
  const out = { escape: null, replayReached: false, hits: 0, depleted: 0, starts: [], acts: new Set(), maxR: 0, outside: 0, maxCamRate: 0, camOut: 0, figSamples: 0, figOnScreen: 0, herSamples: 0, herOnScreen: 0, barMax: 0, barDrops: 0, fightTime: 0, t: 0, tied: null, home: false, fell: false, events: {}, restart: null, wandStarts: 0, throws: 0, clues: [], heldMoves: 0, heldTime: 0 };
  // the arrival (main.js: the scene plays at the first dock visit, then the saved flag; her ribbon ties the balloon until the show is won)
  if (mode === "win") { setCastleFlag(progress, "castleArrived", true); out.tied = !getCastleFlag(progress, "castleDone"); }
  let t = 0, starting = false, esc = null, fightT0 = 0, prevYaw = null, knock = { x: 0, z: 0, t: 0 }, zonesPrev = [], lastBar = 0, startAct = mode === "still" ? 2 : mode === "slow3" ? 3 : 1, back = false;
  let cam = wolfCameraInit(0), camPos = null, camLook = null, clueT = 0, heldSnap = "";
  const snapFight = () => JSON.stringify([b.phase, b.act, b.round, b.step, b.t, b.time, b.her, b.zones, b.ball.active, b.star.active]);
  const fighting = () => !done && ["act1", "act2", "act3", "pause", "defeated"].includes(b.phase);
  while (t < maxTime) {
    // ---- the stick: where she wants to go (camera-relative, as main.js physicsStep) ----
    let want = null, shots = [];
    if (done && !out.replayReached) { // T166: first to the replay star in the stage's middle (it must be reachable: no collider there)
      if (nearCastleReplay(L, { x: pos.x, y: pos.y, z: pos.z }) && world.groundedAt(pos) && Math.hypot(pos.x - replay.x, pos.z - replay.z) < 0.6) out.replayReached = true;
      want = { x: replay.x, z: replay.z };
    } else if (done) { // back to the balloon: the rail backwards, then into the basket
      if (atCastleBalloon(balloon, pos) && world.groundedAt(pos)) { out.home = true; break; }
      const c = closestOnRail(RAIL, pos);
      want = c.t < 3 ? { x: balloon.x, z: balloon.z } : railAt(c.t - 1.2);
    } else if (esc) { // T166: the escape scene: Koy's controls are locked (main.js talkIdx)
      want = null;
    } else if (b.phase === "idle") {
      if (still && out.depleted === 0) want = null;
      else { const c = closestOnRail(RAIL, pos); want = railAt(c.t + 1.2); } // the rail: down the aisle and onto the stage
    } else if (puppIntroOpen(b)) { // T165: the clue box is open: Koy stands still (main.js talkIdx), the player reads, then taps
      want = null;
      if (clueT === 0) heldSnap = snapFight();
      else if (snapFight() !== heldSnap) out.heldMoves++;
      clueT += DT; out.heldTime += DT;
      if (clueT >= CLUE_READ) { closePuppIntro(b); clueT = 0; }
    } else if (mode === "win" || mode === "slow3") { const r = bot.step(DT, { x: pos.x, y: pos.y, z: pos.z }); want = r.feet; shots = r.shots; }
    let mx = 0, mz = 0;
    if (want) { const dx = want.x - pos.x, dz = want.z - pos.z, d = Math.hypot(dx, dz); if (d > 0.05) { const m = Math.min(1, d / (P.walkSpeed * DT * 2)); mx = (dx / d) * m; mz = (dz / d) * m; } }
    let fx = 0, fz = 1;
    if (camPos) { fx = camLook.x - camPos.x; fz = camLook.z - camPos.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; }
    const sy = mx * fx + mz * fz, sx = mx * fz - mz * fx; // the stick a player would push
    const moveX = fx * sy + fz * sx, moveY = fz * sy - fx * sx; // main.js: back to the world
    // ---- physics (main.js physicsStep) ----
    loop.frame(DT, { moveX, moveY }, (inp, dt) => {
      const grounded = world.groundedAt(pos);
      let push = null;
      if (knock.t > 0) { const f = knock.t / KNOCK.time; push = { x: knock.x * f, z: knock.z * f }; knock.t = Math.max(0, knock.t - dt); }
      const o = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: false, jumpHeld: false, sprint: false }, dt, grounded, null, push);
      world.move(pos, o.vx, o.vy, o.vz, dt);
      if (!done) {
        const S = A.stage, dx = pos.x - S.x, dz = pos.z - S.z, d = Math.hypot(dx, dz);
        if (fighting() || starting) {
          const lim = S.r - P.radius;
          if (d > lim) { pos.x = S.x + (dx / d) * lim; pos.z = S.z + (dz / d) * lim; }
          if (b.phase === "act3") for (const pu of b.puppets) { if (pu.freed) continue; const ex = pos.x - pu.x, ez = pos.z - pu.z, e = Math.hypot(ex, ez), mn = SOLID + P.radius; if (e < mn && e > 1e-6) { pos.x = pu.x + (ex / e) * mn; pos.z = pu.z + (ez / e) * mn; } }
        } else if (b.phase === "idle" && !starting && d < S.r - 0.4 && pos.y > A.groundY - 0.06 && world.groundedAt(pos)) {
          starting = true; // main.js beginPuppFight: the story (first time per load), then the fight
          startPuppBoss(b, startAct); startAct = 1; arena.show(); starting = false;
          out.starts.push({ t, act: b.act, round: b.round, phase: b.phase, x: pos.x, z: pos.z });
          if (out.starts.length === 1) fightT0 = t;
        }
      }
    });
    if (pos.y < json.killY) { out.fell = true; break; }
    // ---- combat (main.js updatePuppFight / puppShot) ----
    if (!done && b.phase !== "idle") {
      if (b.phase === "act2") { const w = arena.wandPoint(); setPuppHand(b, w); } else setPuppHand(b, null);
      for (const tg of shots) damagePuppBoss(b, tg);
      for (const ev of updatePuppBoss(b, DT, pos, P.radius)) {
        out.events[ev.type] = (out.events[ev.type] || 0) + 1;
        if (ev.type === "actStart" && ev.act === 3) out.act3At = t; // T167: Act 3's length, its hits and his bolts
        if (ev.type === "defeated" && out.act3At !== undefined) out.act3Time = t - out.act3At;
        if (b.act === 3 && ev.type === "starWindup") out.a3bolts = (out.a3bolts || 0) + 1;
        if (b.act === 3 && ev.type === "stompWindup") out.a3stomps = (out.a3stomps || 0) + 1;
        if (ev.type === "actIntro") out.clues.push({ act: ev.act, t: +t.toFixed(2), afterLoss: out.depleted });
        if (ev.type === "roundStart" && out.depleted > 0 && !out.restart) out.restart = { act: b.act, round: b.round, step: b.step, figures: b.nFigures };
        if (ev.type === "throw") { out.throws++; if (b.hand && (ev.kind === "sour" ? b.sour : b.ball).fx === b.hand.x) out.wandStarts++; }
        if (ev.type === "hit") {
          const r = hit(health, t);
          if (r === "hurt" || r === "depleted") { out.hits++; if (b.act === 3) out.a3hits = (out.a3hits || 0) + 1; }
          if (r === "hurt") {
            const z = zonesPrev.find((q) => q.source === ev.source);
            let dx = z ? pos.x - z.x : pos.x - b.her.x, dz = z ? pos.z - z.z : pos.z - b.her.z, d = Math.hypot(dx, dz) || 1;
            knock = { x: (dx / d) * KNOCK.speed, z: (dz / d) * KNOCK.speed, t: KNOCK.time };
            if (world.groundedAt(pos)) ctrl.vy = KNOCK.hop;
          }
          if (r === "depleted") { // main.js puppAllLost: fade, the show idle, back at the theatre entrance with full hearts
            out.depleted++;
            refill(health); resetPuppBoss(b); setPuppHand(b, null);
            pos.x = cp2.x; pos.y = cp2.y + 0.05; pos.z = cp2.z; ctrl.vx = ctrl.vy = ctrl.vz = 0; knock.t = 0;
            grantInvuln(health, t); camPos = null; cam = wolfCameraInit(0);
            break;
          }
        }
        if (ev.type === "defeated") { // main.js startPuppEscape
          out.fightTime = t - fightT0;
          esc = { part: "inside", t: 0, fade: 0, ctx: { her: { x: b.her.x, z: b.her.z, heading: b.her.heading }, koy: { x: pos.x, z: pos.z }, groundY: A.groundY, ceiling: L.hall.h, bounds: PUPP_CAMERA.bounds, from: null }, top: castleSpireTop(L), koy0: { x: pos.x, z: pos.z }, events: [], herMaxY: 0, outsideMaxY: 0, time: 0 };
        }
      }
      zonesPrev = b.zones.map((z) => ({ ...z }));
    }
    if (esc) { // main.js updatePuppEscape: the timeline on the game clock (the fades: ESCAPE.fade s each way between the parts)
      esc.time += DT;
      if (esc.part === "fade") { esc.fade += DT; if (esc.fade >= 2 * ESCAPE.fade) { esc.part = "outside"; esc.t = 0; } }
      else {
        const t0 = esc.t; esc.t += DT;
        const c = esc.part === "inside" ? esc.ctx : { top: esc.top };
        const v = esc.part === "inside" ? escapeInsideAt(esc.t, c) : escapeOutsideAt(esc.t, c);
        arena.escape(v);
        for (const e of escapeEvents(esc.part, t0, esc.t, c)) esc.events.push(`${esc.part}:${e.type}`);
        if (v.her.show) { if (esc.part === "inside") esc.herMaxY = Math.max(esc.herMaxY, v.her.y); else esc.outsideMaxY = Math.max(esc.outsideMaxY, v.her.y); }
        if (v.done && esc.part === "inside") esc.part = "fade";
        else if (v.done) { // main.js endPuppFight: the outro, then the empty stage, saved
          out.escape = { time: esc.time, events: esc.events, herMaxY: esc.herMaxY, outsideMaxY: esc.outsideMaxY, koyMoved: Math.hypot(pos.x - esc.koy0.x, pos.z - esc.koy0.z), figures: arena.info().figures[0].shown };
          esc = null; done = true; arena.finish();
          setCastleFlag(progress, "castleDone", true); setDessertRiverClean(progress, true); rebuild();
          pos.x = A.stage.x; pos.y = A.groundY + 0.05; pos.z = A.stage.z - 4.5; ctrl.vx = ctrl.vy = ctrl.vz = 0;
          out.afterInfo = arena.info();
        }
      }
    }
    arena.update(DT, b, pos);
    // ---- checks while the show runs ----
    if (fighting()) {
      out.acts.add(b.act);
      const bar = puppBar(b); if (bar < lastBar - 1e-9 && out.depleted === 0) out.barDrops++; lastBar = bar; out.barMax = Math.max(out.barMax, bar);
      const r = Math.hypot(pos.x - A.stage.x, pos.z - A.stage.z);
      out.maxR = Math.max(out.maxR, r);
      if (r > A.stage.r) out.outside++;
      // the fight camera (main.js updatePuppCamera)
      const interest = [];
      if (b.step === "dizzy" || b.phase === "pause" || b.phase === "defeated") interest.push({ x: b.her.x, z: b.her.z, w: 1 });
      else if (b.phase === "act1") { for (const f of b.figures) if (f.active && f.shown && !f.popped) interest.push({ x: f.x, z: f.z, w: 1 }); }
      else if (b.phase === "act2") { interest.push({ x: b.her.x, z: b.her.z, w: 1 }); for (const z of b.zones) interest.push({ x: z.x, z: z.z, w: 0.5 }); }
      else if (b.phase === "act3") { interest.push({ x: b.her.x, z: b.her.z, w: 1 }); for (const pu of b.puppets) if (!pu.freed) interest.push({ x: pu.x, z: pu.z, w: 0.4 }); }
      if (!interest.length) interest.push({ x: A.home.x, z: A.home.z, w: 1 });
      const res = stepPuppCamera(cam, { player: pos, interest }, DT, puppCameraSpec(b.phase));
      cam = res.state;
      if (prevYaw !== null) out.maxCamRate = Math.max(out.maxCamRate, Math.abs(wrap(res.yaw - prevYaw)) / DT);
      prevYaw = res.yaw;
      const k = 1 - Math.exp(-cfg.camera.smoothing * DT);
      if (!camPos) { camPos = { ...res.position }; camLook = { ...res.lookAt }; }
      for (const a of ["x", "y", "z"]) { camPos[a] += (res.position[a] - camPos[a]) * k; camLook[a] += (res.lookAt[a] - camLook[a]) * k; }
      const B = PUPP_CAMERA.bounds;
      if (camPos.x < B.x0 - 0.01 || camPos.x > B.x1 + 0.01 || camPos.z < B.z0 - 0.01 || camPos.z > B.z1 + 0.01 || camPos.y > L.hall.h - 0.5) out.camOut++;
      if (b.phase === "act1" && b.step === "pose") { // every figure (feet and head) on the phone screen
        out.figSamples++;
        if (b.figures.filter((f) => f.active && f.shown).every((f) => onScreen(camPos, camLook, { x: f.x, y: A.groundY + 0.05, z: f.z }, PUPP_CAMERA.fov) && onScreen(camPos, camLook, { x: f.x, y: A.groundY + PUPP.bodyHeight, z: f.z }, PUPP_CAMERA.fov))) out.figOnScreen++;
      }
      if (b.phase === "act2" || b.phase === "act3") { out.herSamples++; if (onScreen(camPos, camLook, { x: b.her.x, y: b.her.y + PUPP.bodyHeight + 0.3, z: b.her.z }, PUPP_CAMERA.fov) && onScreen(camPos, camLook, { x: b.her.x, y: b.her.y, z: b.her.z }, PUPP_CAMERA.fov) && onScreen(camPos, camLook, { x: pos.x, y: pos.y, z: pos.z }, PUPP_CAMERA.fov)) out.herOnScreen++; }
    } else {
      prevYaw = null;
      const c = closestOnRail(RAIL, pos), tg = c.tangent || { x: 0, z: 1 }, yaw = Math.atan2(done ? -tg.x : tg.x, done ? -tg.z : tg.z);
      camPos = { x: pos.x - Math.sin(yaw) * 4, y: pos.y + 2.2, z: pos.z - Math.cos(yaw) * 4 }; camLook = { x: pos.x + Math.sin(yaw) * 2.5, y: pos.y, z: pos.z + Math.cos(yaw) * 2.5 };
      cam = wolfCameraInit(yaw);
    }
    t += DT;
    if (still && out.restart) break;
    if (mode === "slow3" && (esc || out.depleted > 0)) break; // (T167: Act 3 only)
  }
  out.t = t; out.phase = b.phase; out.done = done;
  out.saved = { castleDone: getCastleFlag(progress, "castleDone"), riverClean: getDessertRiverClean(progress), castleArrived: getCastleFlag(progress, "castleArrived") };

  arena.dispose(); engine.dispose();
  return out;
}

test("the Magic Show: arrival -> the walk to the theatre -> the bot wins acts 1-3 (keep-in, camera, hearts) -> the escape -> the replay star -> the walk to the untied balloon", async () => {
  const r = await run("win");
  console.log(`# castle fight bot: fight ${r.fightTime.toFixed(1)} s game time (${(r.fightTime / 60).toFixed(1)} min), at the balloon after ${r.t.toFixed(1)} s, hits ${r.hits}, all hearts lost ${r.depleted}x, acts ${[...r.acts].join(",")}, max r ${r.maxR.toFixed(2)} m, camera max ${r.maxCamRate.toFixed(2)} rad/s, camera out of the hall ${r.camOut}, Act 1 figures all on screen ${r.figOnScreen}/${r.figSamples}, her (feet to over her head) + Koy's feet on screen (acts 2-3) ${r.herOnScreen}/${r.herSamples}, balls from the wand ${r.wandStarts}/${r.throws}`);
  console.log(`# events: ${JSON.stringify(r.events)}`);
  console.log(`# T167 Act 3: ${r.act3Time.toFixed(1)} s, his bolts ${r.a3bolts || 0}, stomps ${r.a3stomps || 0}, hits ${r.a3hits || 0}`);
  assert.ok(!r.fell, "never falls");
  assert.ok((r.a3bolts || 0) >= 1 && (r.a3hits || 0) <= 2, `T167: he shot in Act 3 (${r.a3bolts}); the good bot took 0-2 hits there (${r.a3hits || 0})`);
  assert.equal(r.tied, true, "after the arrival the balloon is tied (no flight home before the show is won)");
  assert.equal(r.starts.length, 1, "the show starts once (stepping onto the stage)");
  assert.equal(r.starts[0].act, 1);
  assert.equal(r.phase, "defeated");
  assert.deepEqual([...r.acts].sort(), [1, 2, 3]);
  assert.ok(r.barMax >= 0.999 && r.barDrops === 0, `the bar fills and never drops (${r.barMax}, ${r.barDrops})`);
  assert.equal(r.outside, 0, "she stays on the stage during the show");
  assert.ok(r.maxR <= A.stage.r - P.radius + 1e-6, `max r ${r.maxR}`);
  assert.ok(r.maxCamRate <= PUPP_CAMERA.turnRate + 1e-6, `camera turn ${r.maxCamRate}`);
  assert.equal(r.camOut, 0, "the camera stays inside the hall");
  assert.ok(r.figSamples > 0 && r.figOnScreen / r.figSamples >= 0.95, `Act 1: every figure on the 844 x 390 screen ${r.figOnScreen} / ${r.figSamples}`);
  assert.ok(r.herOnScreen / r.herSamples >= 0.9, `acts 2-3: Puppupping and Koy on screen ${r.herOnScreen} / ${r.herSamples}`);
  assert.ok(r.throws > 0 && r.wandStarts === r.throws, `every ball leaves the drawn wand (${r.wandStarts} / ${r.throws})`);
  assert.ok(r.fightTime > 100 && r.fightTime < 420, `fight ${r.fightTime.toFixed(1)} s`);
  assert.equal(r.depleted, 0, "the bot never loses all hearts");
  assert.ok((r.events.starLand || 0) >= 3 && r.hits === 0, `T164: the Act 1 star bolts flew (${r.events.starLand}) and she stepped out of every red zone (hits ${r.hits})`);
  assert.deepEqual(r.clues.map((c) => c.act), [1, 2, 3], `T165: a clue box before each act (${JSON.stringify(r.clues)})`);
  assert.equal(r.heldMoves, 0, "T165: nothing in the fight moved while a clue box was open");
  assert.ok(Math.abs(r.heldTime - 3 * CLUE_READ) < 0.1, `T165: the boxes held the fight ${r.heldTime.toFixed(2)} s`);
  console.log(`# escape: ${r.escape && r.escape.time.toFixed(2)} s (${r.escape && r.escape.events.join(", ")}), Koy moved ${r.escape && r.escape.koyMoved.toFixed(3)} m`);
  assert.ok(r.escape, "T166: the escape scene played");
  assert.deepEqual(r.escape.events, ["inside:shake", "inside:giggle", "inside:rise", "inside:giggle", "inside:zoom", "inside:poof", "inside:end", "outside:pop", "outside:giggle", "outside:away", "outside:twinkle", "outside:end"]);
  assert.ok(r.escape.time > 9 && r.escape.time < 13, `about 10 s in all (${r.escape.time.toFixed(2)})`);
  assert.ok(r.escape.koyMoved < 0.05, `Koy's controls locked during the escape (moved ${r.escape.koyMoved} m)`);
  assert.ok(r.escape.herMaxY > L.hall.h - 1.5 && r.escape.outsideMaxY > L.hall.h + 20, "up through the ceiling, then high over the castle");
  assert.ok(r.done && r.afterInfo && r.afterInfo.finished && !r.afterInfo.figures.some((f) => f.shown) && !r.afterInfo.tangle && !r.afterInfo.strings, "T166: the stage is empty afterwards (no friend, no strings)");
  assert.ok(r.replayReached, "T166: Koy walks onto the replay star in the stage's middle (in range, on the floor)");
  assert.deepEqual(r.saved, { castleDone: true, riverClean: true, castleArrived: true });
  assert.ok(r.home, "she walks back from the theatre to the (untied) dock balloon");
});

test("losing all hearts (dev &act=2, standing still): back at the theatre entrance (checkpoint 2), full hearts, the show starts again at Act 1 round 1", async () => {
  const r = await run("still", { maxTime: 240 });
  console.log(`# standing still in Act 2: hits ${r.hits}, all hearts lost ${r.depleted}x, restart ${JSON.stringify(r.restart)} after ${r.t.toFixed(1)} s`);
  assert.ok(!r.fell);
  assert.equal(r.starts[0].act, 2, "the dev start at Act 2");
  assert.ok(r.depleted === 1 && r.hits >= 3, `3 hits, all hearts lost once (${r.hits}, ${r.depleted})`);
  assert.deepEqual(r.restart, { act: 1, round: 1, step: "split", figures: 3 });
  assert.equal(r.starts.length, 2);
  assert.deepEqual(r.clues.map((c) => [c.act, c.afterLoss]), [[2, 0], [1, 1]], "T165: the Act 2 box at the dev start, the Act 1 box after the restart");
});

test("T164: standing still in Act 1: the posing figures' star bolts take all 3 hearts -> the theatre entrance, full hearts -> Act 1 round 1 again", async () => {
  const r = await run("still1", { maxTime: 240 });
  console.log(`# standing still in Act 1: hits ${r.hits}, all hearts lost ${r.depleted}x, restart ${JSON.stringify(r.restart)} after ${r.t.toFixed(1)} s, star events ${r.events.starLand || 0}`);
  assert.ok(!r.fell);
  assert.equal(r.starts[0].act, 1);
  assert.ok(r.depleted === 1 && r.hits >= 3 && r.events.starLand >= 3, `3 star hits, all hearts lost once (${r.hits}, ${r.depleted})`);
  assert.deepEqual(r.restart, { act: 1, round: 1, step: "split", figures: 3 });
  assert.equal(r.starts.length, 2);
  assert.deepEqual(r.clues.map((c) => [c.act, c.afterLoss]), [[1, 0], [1, 1]], "T165: the Act 1 box at the start and again after the restart");
});

test("T167: a slow player (a shot every 1.5 s, 1.5 s to react; dev &act=3) wins Act 3 on the real stage without losing all hearts, dodging his star bolts and the faster stomps", async () => {
  const r = await run("slow3", { maxTime: 400 });
  console.log(`# T167 slow player, Act 3 only: ${r.act3Time !== undefined ? r.act3Time.toFixed(1) : "-"} s, his bolts ${r.a3bolts || 0}, stomps ${r.a3stomps || 0}, hits ${r.a3hits || 0}, all hearts lost ${r.depleted}x`);
  assert.ok(!r.fell);
  assert.equal(r.starts[0].act, 3, "the dev start at Act 3");
  assert.equal(r.phase, "defeated", "Act 3 won");
  assert.equal(r.depleted, 0, "never lost all hearts");
  assert.ok((r.a3bolts || 0) >= 2 && (r.a3stomps || 0) >= 2, `bolts ${r.a3bolts}, stomps ${r.a3stomps}`);
  assert.ok(r.outside === 0 && r.camOut === 0, "on the stage, the camera in the hall");
  assert.deepEqual(r.clues.map((c) => c.act), [3], "the Act 3 clue box first");
});
