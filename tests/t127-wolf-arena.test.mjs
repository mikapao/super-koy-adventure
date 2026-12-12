// T127: the Ice Wolf summit arena: the summit lake set piece (src/world/setpieces/wolfLake.js), the fight layout on the real snow stage,
// the summit decor (decorSnowPlan.js), the wolf poses (src/actors/boss/wolfPose.js) and the arena visuals (src/actors/boss/wolfArena.js, in a
// Babylon NullEngine scene). Run: node --test tests/t127-wolf-arena.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { wolfLake, wolfArenaLayout, snap45, LAKE, WOLF_ARENA_DEFAULT } from "../src/world/setpieces/wolfLake.js";
import { WOLF, createWolfBoss, startWolfBoss, updateWolfBoss, damageWolfBoss, lampShotClear } from "../src/logic/wolfBoss.js";
import { snowDecorPlan, buildCell, summitRimY, CELL } from "../src/world/decorSnowPlan.js";
import { moonGeometry } from "../src/world/decorSnowPlan.js";
import { createWorld } from "../src/world/collision.js";
import { closestOnRail } from "../src/logic/rail.js";
import * as WP from "../src/actors/boss/wolfPose.js";
import { buildWolf } from "../src/actors/boss/wolfModel.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const lake = stage.wolfLake;
const layout = wolfArenaLayout(lake, json.wolfArena);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test("wolfLake set piece: one wide plateau ribbon, the rail through the middle, a bank ring of colliders with two openings, the frame on 45 degrees", () => {
  const out = wolfLake({ radius: 18, plateau: 22, width: 7 }, { x: 10, y: 2, z: -5, yaw: Math.PI / 2 + 0.05 });
  const L = out.wolfLake;
  assert.equal(L.yaw, Math.round(snap45(Math.PI / 2 + 0.05) * 1e6) / 1e6);
  assert.equal(out.path.length, 1);
  const rb = out.path[0];
  assert.equal(rb.width, 44);
  assert.ok(rb.summit && rb.summit.r === 18, "the ribbon carries the summit for the decor");
  assert.ok(Math.abs(dist(rb.points[0], { x: 10, z: -5 })) < 1e-6 && Math.abs(dist(rb.points.at(-1), { x: 54, z: -5 })) < 1e-4, "44 m along +x");
  assert.ok(Math.abs(dist(L, { x: 32, z: -5 })) < 1e-4, "lake centre in the middle");
  assert.equal(out.exit.w, 7);
  assert.ok(out.pieces.length >= 30, `bank pieces ${out.pieces.length}`);
  for (const p of out.pieces) {
    assert.equal(p.type, "obox"); assert.ok(p.barrier && p.wall, "invisible solid walls (not drawn, not ground)");
    const d = dist(p, L);
    assert.ok(d > L.r && d < L.bank.r1, `bank piece at ${d.toFixed(2)} m`);
    assert.ok(p.y + p.h / 2 >= L.y + 2.5, "taller than a jump");
    const h = Math.atan2(p.x - L.x, p.z - L.z);
    for (const g of L.gaps) assert.ok(Math.abs(Math.atan2(Math.sin(h - g.heading), Math.cos(h - g.heading))) * d > g.half, "nothing in an opening");
  }
  assert.equal(L.seal.length, 2, "one blocker per opening, for the fight wiring");
  assert.ok(L.seal.every((p) => p.barrier && !out.pieces.includes(p)));
  // the bank keeps her on the lake: from the centre she cannot walk past r + bankW except through the openings
  const world = createWorld({ player: cfg.player, pieces: [rb, ...out.pieces] });
  assert.ok(world, "collision world builds");
});

test("snow.json: the summit lake ends the stage after a climb, with its checkpoint before it and the gate beyond its far side", () => {
  assert.ok(lake, "the assembled stage has a wolfLake");
  assert.equal(lake.r, 18);
  assert.equal(Math.abs(lake.yaw / (Math.PI / 4) - Math.round(lake.yaw / (Math.PI / 4))) < 1e-6, true, "the frame is on a multiple of 45 degrees");
  const cps = stage.checkpoints, cp = cps.at(-1);
  assert.equal(cps.length, 6, "5 checkpoints + the summit checkpoint");
  const dCp = dist(cp, lake);
  assert.ok(dCp > lake.r + 4 && dCp < lake.plateau + 8, `summit checkpoint ${dCp.toFixed(1)} m from the lake centre`);
  assert.ok(Math.abs(cp.y - lake.y) < 0.01, "the checkpoint is on the summit level");
  const cp5 = cps[4];
  assert.ok(lake.y - cp5.y >= 5, `a climb out onto the summit (${(lake.y - cp5.y).toFixed(1)} m)`);
  const g = stage.goal, dG = dist(g, lake);
  assert.ok(dG > lake.bank.r1 + 2, `the gate stands beyond the far side (${dG.toFixed(1)} m)`);
  const fwd = { x: Math.sin(lake.yaw), z: Math.cos(lake.yaw) };
  assert.ok((g.x - lake.x) * fwd.x + (g.z - lake.z) * fwd.z > lake.r, "on the far side");
  // nothing else of the stage comes near the summit
  const tLake = closestOnRail(stage.rail.map((p) => [p.x, p.y, p.z]), lake).t;
  let near = Infinity;
  for (const p of stage.rail) { const t = closestOnRail(stage.rail.map((q) => [q.x, q.y, q.z]), p).t; if (tLake - t > 200) near = Math.min(near, dist(p, lake)); }
  assert.ok(near > 120, `other paths ${near.toFixed(0)} m away`);
});

test("summit fight layout: the T125 def in world space; pillars on a 7 m ring, the lamps round the edge (T130), every spot inside the lake", () => {
  const d = layout.def;
  assert.deepEqual(d.arena, { x: lake.x, z: lake.z, r: 18 });
  assert.equal(d.groundY, lake.y);
  assert.equal(d.pillars.length, 6);
  for (const p of d.pillars) { assert.ok(Math.abs(dist(p, lake) - 7) < 0.01); assert.equal(p.r, 1.2); }
  assert.equal(d.lamps1.length, 3, "3 lamps in round 3");
  assert.equal(d.lamps2.length, 4, "4 lamps in round 4");
  assert.equal(d.moon, undefined, "no moonstone any more");
  assert.equal(d.mirrors1, undefined);
  for (const p of [d.wolfHome, d.wolfSpot1, d.wolfSpot2, ...d.lamps1, ...d.lamps2]) assert.ok(dist(p, lake) < 16.5, "inside the lake, off the bank");
  for (const l of [...d.lamps1, ...d.lamps2]) {
    assert.ok(dist(l, lake) > 12, "round the edge");
    assert.ok(dist(l, lake.entry) > 5 && dist(l, lake.exit) > 5, "not in an opening");
  }
  for (const [set, spot] of [[d.lamps1, d.wolfSpot1], [d.lamps2, d.wolfSpot2]]) for (const l of set) assert.ok(dist(l, spot) > 6, "away from the wolf");
  // the moon hangs over the far side, high up
  assert.ok(layout.moonSky.y - lake.y > 60);
});

// T130: sample points on the lake (where Mikha can stand during the fight) on a 0.5 m grid
function lakePoints() {
  const out = [], lim = lake.r - cfg.player.radius;
  for (let x = -lim; x <= lim; x += 0.5) for (let z = -lim; z <= lim; z += 0.5) if (Math.hypot(x, z) <= lim) out.push({ x: lake.x + x, z: lake.z + z });
  return out;
}
const blockers = (d, set) => ({ wolf: set === d.lamps1 ? d.wolfSpot1 : d.wolfSpot2, lamps: set, pillars: [] }); // the pillars are gone in the lamp rounds
const reach = (p, l, d, set) => dist(p, l) <= WOLF.lampReach && dist(p, l) > 1.2 && dist(p, blockers(d, set).wolf) > WOLF.bodyRadius + 0.5 && lampShotClear(p, l, blockers(d, set));

test("T130 lamps: every lamp has a clear shot line from some point on the lake (the wolf does not hide it from every side)", () => {
  const d = layout.def, pts = lakePoints();
  for (const set of [d.lamps1, d.lamps2]) for (const l of set) {
    const n = pts.filter((p) => reach(p, l, d, set)).length;
    assert.ok(n > 200, `lamp at ${l.x}, ${l.z}: ${n} spots with a clear shot`);
    // and even with a standing pillar ring (should they ever stay), a clear spot exists
    const withPillars = pts.filter((p) => reach(p, l, d, set) && lampShotClear(p, l, { pillars: d.pillars.map((q) => ({ ...q, alive: true })) })).length;
    assert.ok(withPillars > 50, `lamp with pillars: ${withPillars}`);
  }
});

test("T130 lamps: spread out, not all shootable from one spot (she walks round the lake: one lamp per spot)", () => {
  const d = layout.def, pts = lakePoints();
  for (const set of [d.lamps1, d.lamps2]) {
    let most = 0;
    for (const p of pts) most = Math.max(most, set.filter((l) => reach(p, l, d, set)).length);
    assert.ok(most < set.length, `at most ${most} of ${set.length} from one spot`);
    assert.equal(most, 1, "one lamp per spot");
    for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) assert.ok(dist(set[i], set[j]) > 2 * WOLF.lampReach, "more than 2 x the shot reach apart");
  }
});

test("summit decor: the round ice, the bank ring and the moon; rocks and pines round the rim, none on the ice or in the openings", () => {
  const rail = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const plan = snowDecorPlan({ pieces: stage.pieces, rail, checkpoints: stage.checkpoints, seed: 5 });
  assert.ok(plan.summit, "the plan knows the summit");
  const key = `${Math.floor(lake.x / CELL)},${Math.floor(lake.z / CELL)}`, cell = plan.cells.get(key);
  assert.ok(cell && cell.summit.length === 1);
  const g = buildCell(cell);
  const ice = g.summitIce, n = ice.positions.length / 3;
  assert.ok(ice.indices.length / 3 >= 64 * 5, `ice tris ${ice.indices.length / 3}`);
  assert.equal(ice.uvs.length / 2, n);
  for (let i = 0; i < n; i++) {
    assert.ok(Math.hypot(ice.positions[i * 3] - lake.x, ice.positions[i * 3 + 2] - lake.z) <= lake.r + 1e-6);
    assert.ok(Math.abs(ice.positions[i * 3 + 1] - lake.y) < 1e-6, "flat at the lake level");
  }
  for (let t = 0; t < ice.indices.length; t += 3) { // every ice face looks up (Babylon winding, like the decor's tri())
    const [a, b, c] = [0, 1, 2].map((k) => ice.indices[t + k] * 3), P = ice.positions;
    const cy = (P[c] - P[a]) * (P[b + 2] - P[a + 2]) - (P[c + 2] - P[a + 2]) * (P[b] - P[a]);
    assert.ok(cy < 1e-9, "faces up");
  }
  // the bank: low in the openings, up to ~0.7 m elsewhere, never below the ice
  const sm = plan.summit;
  for (let a = 0; a < Math.PI * 2; a += 0.05) for (const dr of [-1, 0.5, 1.5, 3, 6]) assert.ok(summitRimY(sm, a, sm.r + dr) >= 0);
  assert.ok(summitRimY(sm, Math.PI, sm.r + 1.5) < 0.1, "the arrival opening is flat");
  assert.ok(summitRimY(sm, 0, sm.r + 1.5) < 0.1, "the far opening is flat");
  assert.ok(summitRimY(sm, Math.PI / 2, sm.r + 1.5) > 0.6, "a bank at the sides");
  // items: on the plateau, off the ice, out of the openings
  const items = [...plan.cells.values()].flatMap((c) => c.items).filter((it) => dist(it, lake) < lake.plateau * 1.5);
  const pines = items.filter((it) => it.kind === "pine"), rocks = items.filter((it) => it.kind === "rock");
  assert.ok(pines.length >= 6 && rocks.length >= 4, `pines ${pines.length}, rocks ${rocks.length}`);
  for (const it of items) {
    assert.ok(dist(it, lake) > lake.r + 1.5, `${it.kind} ${dist(it, lake).toFixed(1)} m from the centre`);
    assert.ok(Math.abs(it.y - lake.y) < 0.01, "standing on the plateau");
    for (const gp of lake.gaps) { const h = Math.atan2(it.x - lake.x, it.z - lake.z); assert.ok(Math.abs(Math.atan2(Math.sin(h - gp.heading), Math.cos(h - gp.heading))) * lake.r > gp.half, "not in an opening"); }
  }
  // the moon: a disc of the right size high over the far side
  const m = moonGeometry(sm);
  assert.ok(m.indices.length / 3 > 100 && m.indices.length / 3 < 600);
  assert.ok(sm.moon.y - lake.y > 60 && dist(sm.moon, lake) > 150);
});

test("the speed-run bot's way: the rail crosses the lake through both openings (no bank piece on it)", () => {
  const banks = stage.pieces.filter((p) => p.summitBank);
  assert.ok(banks.length >= 30);
  const R = stage.rail;
  for (const b of banks) for (const p of R) if (Math.abs(p.y - lake.y) < 1) assert.ok(dist(p, b) > b.w / 2 + b.d / 2 + 0.2 || dist(p, lake) < lake.r - 1, "rail clear of the bank");
});

// ---- poses ----
const MODEL = buildWolf();
function lowestVertex(pose) {
  const g = WP.groundOffset(pose);
  let lo = Infinity;
  for (let i = 0; i < MODEL.positions.length / 3; i++) {
    const b = MODEL.bones[MODEL.boneOf[i]].name, pv = WP.PIVOTS[b];
    lo = Math.min(lo, WP.wolfPoint(pose, b, [MODEL.positions[i * 3] - pv[0], MODEL.positions[i * 3 + 1] - pv[1], MODEL.positions[i * 3 + 2] - pv[2]])[1] + g);
  }
  return lo;
}

test("wolfPose: pivots match the T124 model, every fight state has a pose", () => {
  for (const b of MODEL.bones) {
    assert.ok(WP.PIVOTS[b.name], b.name);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(WP.PIVOTS[b.name][k] - b.pivot[k]) < 0.006, `${b.name} pivot`);
    assert.equal(WP.PARENT[b.name] ?? null, b.parent ?? null, `${b.name} parent`);
  }
  assert.equal(WP.BONES.length, 28);
  for (const s of ["idle", "watch", "crouch", "charge", "slide", "crash", "dizzy", "recover", "armoured", "breathWindup", "breath", "defeated"]) assert.ok(WP.STATES.includes(s), s);
});

test("wolfPose: in every state and moment the wolf stands on the ice (lowest vertex within 0.16 m, never floating more than 0.3 m outside a gallop leap)", () => {
  for (const st of WP.STATES) for (const time of [0, 0.21, 0.47, 0.8, 1.3]) for (const t of [0, 0.3, 1]) {
    const pose = WP.wolfPose({ state: st, t, time, look: 0.4 });
    const lo = lowestVertex(pose);
    assert.ok(lo > -0.16, `${st} t=${t} time=${time}: ${lo.toFixed(2)} under the ice`);
    assert.ok(lo < (st === "charge" ? 0.4 * 0.7 : 0.12), `${st} t=${t} time=${time}: floating ${lo.toFixed(2)}`); // T129: the leap 0.7x (smaller wolf)
  }
});

test("wolfPose: the poses read as asked (crouch low in front, sit low behind, breath jaw open, head looks toward Mikha, defeated tail wags)", () => {
  const P = (state, extra = {}) => WP.wolfPose({ state, t: 1, time: 0.3, ...extra });
  const y = (p, b, l = [0, 0, 0]) => WP.wolfPoint(p, b, l)[1] + WP.groundOffset(p);
  const stand = P("idle"), crouch = P("crouch"), sit = P("dizzy"), breath = P("breath"), windup = P("breathWindup");
  const S = 0.7; // T129: the wolf is 0.7x its T124 size (heights below are the T127 ones times S)
  assert.ok(y(crouch, "Spine2") < y(stand, "Spine2") - 0.2 * S, "crouch: chest low");
  assert.ok(crouch.bones.Ear_L.x < -0.3 && crouch.bones.Ear_R.x < -0.3, "crouch: ears back");
  assert.ok(y(sit, "Pelvis") < y(stand, "Pelvis") - 1.2 * S, "sit: hips down");
  assert.ok(y(sit, "Head") > 3 * S, "sit: head up");
  assert.ok(breath.bones.Jaw.x > 0.4, "breath: jaw open");
  assert.ok(WP.wolfPoint(windup, "Head", [0, 0, 1])[2] < WP.wolfPoint(breath, "Head", [0, 0, 1])[2] - 0.5 * S, "windup head back, breath head forward");
  const look = P("watch", { look: 0.6 });
  assert.ok(look.bones.Head.y + look.bones.Neck.y > 0.5, "watch: the head turns toward her");
  const w0 = P("defeated", { time: 0 }).bones.Tail1.y, w1 = P("defeated", { time: 0.17 }).bones.Tail1.y;
  assert.ok(Math.abs(w1 - w0) > 0.3, "defeated: tail wag");
  const c0 = P("charge", { time: 0 }), c1 = P("charge", { time: 0.1 });
  assert.ok(Math.abs(c0.bones.FrontLeg_L_UpperArm.x - c1.bones.FrontLeg_L_UpperArm.x) > 0.5, "charge: the legs gallop");
});

// ---- T129: the gallop and the 0.7x size ----
test("T129 gallop: rotary footfalls (hind L, hind R, front R, front L, then a flight), paws flat on the ice moving back at the charge speed (no skating)", () => {
  const G = WP.GALLOP, rate = G.rate, N = 240, h = 1e-4;
  assert.ok(rate >= 2 && rate <= 2.5, "2-2.5 strides a second");
  assert.equal(G.speed, WOLF.chargeSpeed);
  const soles = { HindLeg_L: "HindLeg_L_Paw", HindLeg_R: "HindLeg_R_Paw", FrontLeg_R: "FrontLeg_R_Paw", FrontLeg_L: "FrontLeg_L_Paw" };
  const sole = (pose, n) => { const c = WP.CONTACTS.find((k) => k[0] === soles[n]); const p = WP.wolfPoint(pose, c[0], c[1]); return [p[1] + WP.groundOffset(pose), p[2]]; };
  const down = {}, flight = [];
  for (const n of Object.keys(soles)) down[n] = [];
  for (let i = 0; i < N; i++) {
    const time = i / N / rate, a = WP.gallop(WP.emptyPose(), time), b = WP.gallop(WP.emptyPose(), time + h);
    let any = false;
    for (const n of Object.keys(soles)) {
      const [y, z] = sole(a, n), [, z2] = sole(b, n);
      const on = y < 0.02;
      down[n].push(on);
      any ||= on;
      assert.ok(y > -0.03, `${n} at ${i}: sole ${y.toFixed(3)} under the ice`);
      if (on) { // planted: moving back under the body at the charge speed (the root moves forward at it)
        const u = (i / N - G.feet[n].land + 1) % 1;
        if (u > 0.02 && u < G.feet[n].duty - 0.02) assert.ok(Math.abs((z2 - z) / h + WOLF.chargeSpeed) < 0.3, `${n} at ${i}: skates ${((z2 - z) / h).toFixed(2)} m/s`);
      }
    }
    if (!any) flight.push(i / N);
  }
  // the order the paws land in, starting from hind L
  const lands = Object.keys(soles).map((n) => [n, down[n].findIndex((on, i) => on && !down[n][(i + N - 1) % N]) / N]).sort((x, y) => x[1] - y[1]);
  const order = lands.map((x) => x[0]), k = order.indexOf("HindLeg_L"); // the stride is a loop: read it from hind L on
  assert.deepEqual(order.slice(k).concat(order.slice(0, k)), ["HindLeg_L", "HindLeg_R", "FrontLeg_R", "FrontLeg_L"]);
  assert.ok(flight.length >= N * 0.15 && flight.length <= N * 0.4, `a short flight phase: ${(flight.length / N).toFixed(2)} of the stride`);
  assert.ok(flight.every((f) => f > 0.6), "the flight comes after the front paws (gathered)");
  // the spine flexes with the stride, the head is steadier than the body
  const pitch = (p, n) => { let a = p.tilt; for (let b = n; b; b = WP.PARENT[b]) a += p.bones[b].x; return a; };
  const range = (f) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < 48; i++) { const v = f(WP.gallop(WP.emptyPose(), i / 48 / rate)); lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
  assert.ok(range((p) => p.bones.Spine1.x) > 0.15, "the spine flexes and extends");
  assert.ok(range((p) => pitch(p, "Head")) < range((p) => pitch(p, "Spine2")), "the head pitches less than the chest");
  const ear = WP.gallop(WP.emptyPose(), 0.1).bones;
  assert.ok(ear.Ear_L.x < -0.5 && ear.Ear_R.x < -0.5 && ear.Tail1.x > 0.4, "ears back, tail streaming");
});

test("T129 size: the wolf is 0.7x (ears 4.2 m), the rule sizes follow it, the crystal target sits on the forehead crystal in the dizzy sit", () => {
  assert.ok(Math.abs(Math.max(...Array.from({ length: MODEL.positions.length / 3 }, (_, i) => MODEL.positions[i * 3 + 1])) - 4.2) < 0.03);
  assert.ok(Math.abs(WOLF.laneWidth - 2.6 * 0.7) < 1e-9 && Math.abs(WOLF.noseReach - 2.0 * 0.7) < 1e-9); // T130: wolfBeamRadius went with the mirrors
  for (let time = 0; time < 6; time += 0.1) {
    const p = WP.wolfPose({ state: "dizzy", t: time, time }), c = WP.wolfPoint(p, "Head", WP.CROWN.at), y = c[1] + WP.groundOffset(p);
    assert.ok(Math.hypot(c[0], c[2] - WOLF.crystalAhead) <= WOLF.crystalRadius, `crown ${c[0].toFixed(2)}, ${c[2].toFixed(2)} off the target`);
    assert.ok(y >= WOLF.crystalY && y <= WOLF.crystalY + WOLF.crystalHeight, `crown at ${y.toFixed(2)} m`);
  }
  // and in a real fight: the dizzy wolf's target follows its heading
  const b = createWolfBoss(layout.def);
  b.wolf.heading = 1.1; b.phase = "matador"; b.wolf.state = "dizzy";
  updateWolfBoss(b, 0.016, { x: 1e3, y: lake.y, z: 1e3 }, 0.35);
  if (b.wolf.state === "dizzy") assert.ok(Math.abs(Math.hypot(b.crystalTarget.x - b.wolf.x, b.crystalTarget.z - b.wolf.z) - WOLF.crystalAhead) < 1e-6);
});

test("T129: a slide's recover stands up from the slide (no sit in between), the poser's root height never jumps", () => {
  const poser = WP.createWolfPoser();
  let time = 0, prev = null, worst = 0;
  for (const [st, d] of [["crouch", 0.5], ["charge", 0.9], ["slide", 0.8], ["recover", 1.0], ["watch", 0.4]]) for (let i = 0; i < d * 60; i++) {
    time += 1 / 60;
    const g = WP.groundOffset(poser.step(1 / 60, st, 0, time));
    if (prev !== null && st !== "charge") worst = Math.max(worst, Math.abs(g - prev));
    prev = g;
  }
  assert.ok(worst < 0.1, `root height step ${worst.toFixed(3)} m in one frame`);
  const r = WP.wolfPose({ state: "recover", t: 0, prev: "slide" }), sl = WP.wolfPose({ state: "slide", t: 0.8, time: 0 });
  assert.ok(Math.abs(r.tilt - sl.tilt) < 1e-9, "recover after a slide starts from the slide pose");
});

test("wolfPose: the poser crossfades (no jump at a state change), turnToward is rate limited", () => {
  const poser = WP.createWolfPoser();
  let prev = null, worst = 0, time = 0;
  const seq = ["watch", "crouch", "charge", "crash", "dizzy", "recover", "watch", "armoured", "breathWindup", "breath", "armoured", "defeated"];
  for (const st of seq) for (let i = 0; i < 40; i++) {
    time += 1 / 60;
    const p = WP.copyPose(WP.emptyPose(), poser.step(1 / 60, st, 0, time));
    if (prev && st !== "charge") for (const n of WP.BONES) worst = Math.max(worst, Math.abs(p.bones[n].x - prev.bones[n].x));
    prev = p;
  }
  assert.ok(worst < 0.35, `largest change in one frame ${worst.toFixed(3)} rad`);
  const y = WP.turnToward(0, 3, 0.1);
  assert.ok(Math.abs(y - WP.TURN_RATE * 0.1) < 1e-9);
  assert.ok(Math.abs(WP.turnToward(0, 0.05, 1) - 0.05) < 1e-9);
});

// ---- the arena visuals (Babylon NullEngine) ----
test("wolfArena: builds hidden, draws a whole demo-bot fight on the real layout (pillars break and regrow, lane, lamps light, beams, breath, armour, sit)", async () => {
  const env = await loadMikoyEnv();
  const engine = new env.NullEngine(), scene = new env.Scene(engine);
  const { createWolf } = await import("../src/actors/boss/wolf.js");
  const { createWolfArena, createWolfDemoBot, laneGeometry, pillarGeometry, lampGeometry } = await import("../src/actors/boss/wolfArena.js");
  const wolf = createWolf(scene);
  const sparkles = { n: 0, burst() { this.n++; } };
  const matsBefore = scene.materials.length;
  const arena = createWolfArena(scene, layout, { wolf, sparkles });
  const newMats = scene.materials.slice(matsBefore);
  assert.ok(newMats.length <= 8, `${newMats.length} new materials`);
  assert.equal(new Set(newMats.map((m) => m.name)).size, newMats.length, "each made once, never cloned");
  assert.equal(arena.root.isEnabled(), false, "hidden until the fight starts");
  assert.ok(arena.extras.tris > 100 && arena.extras.tris < 700, `extras ${arena.extras.tris} tris`);
  assert.ok(pillarGeometry(0).indices.length / 3 < 160);
  assert.ok(laneGeometry(30, 2.6).indices.length / 3 < 80);
  { const lg = lampGeometry(); assert.ok((lg.post.indices.length + lg.dark.indices.length) / 3 < 160, "a lamp is small"); assert.equal(lg.dark.indices.length, lg.lit.indices.length); }
  assert.equal(arena.lampViews.length, 7, "3 + 4 lamps");
  assert.ok(arena.lampViews.every((v) => !v.node.isEnabled()), "lamps hidden until their round");
  const b = createWolfBoss(layout.def), bot = createWolfDemoBot(b);
  startWolfBoss(b); arena.show();
  assert.equal(arena.root.isEnabled(), true);
  let feet = { x: lake.entry.x, y: lake.y, z: lake.entry.z };
  const seen = new Set(), pillarOff = new Set();
  let hits = 0, laneOn = false, beamOn = false, zoneOn = false, coneOn = false, armourOn = false, sparkOn = false, starsOn = false, lits = 0, keyChanges = new Set(), maxBeams = 0;
  let litDrawn = true, darkDrawn = true;
  const dt = 1 / 30;
  for (let i = 0; i < 30 * 400 && b.phase !== "defeated"; i++) {
    const r = bot.step(dt, feet);
    feet = r.feet;
    for (const tg of r.shots) if (damageWolfBoss(b, tg) === "lit") lits++;
    for (const e of updateWolfBoss(b, dt, feet, cfg.player.radius)) if (e.type === "hit") hits++;
    arena.update(dt, b, feet);
    seen.add(b.wolf.state);
    keyChanges.add(arena.colliderKey(b));
    const on = (name) => scene.getMeshByName(name) && scene.getMeshByName(name).isEnabled();
    laneOn ||= on("wolf-lane"); beamOn ||= on("wolf-beam-0") && on("wolf-beam-1"); zoneOn ||= on("wolf-breath-zone"); coneOn ||= on("wolf-breath-cone");
    armourOn ||= arena.extras.armour.isEnabled(); sparkOn ||= on("wolf-beam-spark");
    if (b.phase === "lamps") {
      maxBeams = Math.max(maxBeams, [0, 1, 2, 3].filter((k) => on("wolf-beam-" + k)).length);
      assert.ok([0, 1, 2, 3].filter((k) => on("wolf-beam-" + k)).length <= b.beams.length, "no more beams than lit lamps");
      for (const v of arena.lampViews.filter((v) => v.shown && v.grow >= 1)) {
        const l = b.lampSets[v.set][v.i];
        litDrawn &&= v.lit.isEnabled() === l.lit && v.glow.isEnabled() === l.lit;
        darkDrawn &&= v.dark.isEnabled() === !l.lit;
      }
    }
    starsOn ||= scene.meshes.some((m) => m.name.startsWith("bear-dizzy-star") && m.isEnabled());
    arena.pillars.forEach((p, k) => { if (!p.mesh.isEnabled() && b.phase === "matador") pillarOff.add(k); });
    const cols = arena.colliders(b);
    assert.equal(cols.filter((c) => c.wolfPillar).length, b.pillars.filter((p) => p.alive).length, "pillar colliders follow alive");
  }
  assert.equal(b.phase, "defeated", "the demo bot finishes the fight on the real layout");
  assert.equal(hits, 0, "the bot steps aside and out of the breath zone: no hits");
  for (const s of ["watch", "crouch", "charge", "crash", "dizzy", "recover", "armoured", "breathWindup", "breath", "defeated"]) assert.ok(seen.has(s), `state ${s} drawn`);
  assert.ok(laneOn && beamOn && zoneOn && coneOn && armourOn && sparkOn && starsOn, JSON.stringify({ laneOn, beamOn, zoneOn, coneOn, armourOn, sparkOn, starsOn }));
  assert.equal(lits, 7, "every lamp lit once");
  assert.ok(litDrawn && darkDrawn, "lit lamps drawn lit, unlit ones dark");
  assert.equal(maxBeams, 4, "four beams with four lit lamps");
  assert.ok(pillarOff.size >= 3, "broken pillars are gone");
  assert.ok(keyChanges.size >= 4, "the collider key changes with the pillars and the lamp rounds");
  for (let i = 0; i < 60; i++) arena.update(dt, b, feet);
  assert.equal(arena.extras.armour.isEnabled(), false, "no armour at the end");
  assert.ok(sparkles.n > 20);
  assert.ok(arena.lampViews.every((v) => !v.node.isEnabled()), "the lamps are gone after the fight");
  arena.finish();
  assert.equal(arena.root.isEnabled(), false);
  arena.dispose(); wolf.dispose();
  engine.dispose();
});

test("WOLF_ARENA_DEFAULT is the stage file's layout (the decor's moon and the fight agree)", () => {
  for (const k of ["wolfHome", "lamps1", "lamps2", "wolfSpot1", "wolfSpot2", "sky"]) assert.deepEqual(json.wolfArena[k], WOLF_ARENA_DEFAULT[k], k);
  assert.equal(json.wolfArena.moon, undefined);
  assert.equal(json.wolfArena.mirrors1, undefined);
  assert.equal(LAKE.r, 18);
});
