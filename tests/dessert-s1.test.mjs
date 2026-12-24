// T136: Spoke 1 Caramel Riverbank (public/stages/candy-s1.json, the look in src/world/dessert/riverbank.js + spokeDecor.js).
//   - the path follows the approved spoke map (team/plans/dessert-spoke-maps.html SPOKES[0]): station lengths (+-10 %), turns, heights, the
//     total, CP1 after the far bank, the key 8 m before the end; every step <= 1.0 m, every gap <= 1.8 m (rafts docked at their ends);
//   - a bot walks from the spawn to the end gate in the real collision world (rafts included), past CP1 and the key, with no fall;
//   - T136b: the river is a three-leg raft relay (leg 1 raft -> macaron island -> leg 2: rafts A and B passing alongside each other with
//     drifting candy logs -> leg 3: the soggy raft -> the stepping stones); the bot waits for its timing on every leg;
//   - the look: decor cells stay inside the triangle budget, no NaN, palette colours from biome row 2, the river crosses the path once;
//   - T136d: harder beats B and C: 3 canal breaks with side streams (station 7), biscuit logs rolling down the debris lane with side niches
//     (station 9), rock-candy pillar hops over a catch floor (station 13), a crystal lift up to the overlook (station 14); the bot waits for
//     the lift and jumps the logs.
// Run: node --test tests/dessert-s1.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { SETPIECES_V2 } from "../src/world/setpieces/index.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createLoop } from "../src/core/loop.js";
import { closestOnRail } from "../src/logic/rail.js";
import { platformAt, platformProgress, travelDistance, createRoller, stepRoller, rollerTouches, ROLL } from "../src/logic/movers.js";
import { attachSoggies, stepSoggy, SOGGY } from "../src/logic/soggy.js";
import { createSafeGround, noteGrounded, safePoint } from "../src/logic/safeGround.js";
import { gatePieces, nearGate } from "../src/logic/gate.js";
import { keySpot, touchesKey } from "../src/logic/dessertKeys.js";
import { loadMikoyEnv } from "./babylon-node.mjs"; // T136c: hazards.js needs the Babylon import hook

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const json = read("../public/stages/candy-s1.json");
const stage = assembleStage(json);
const DEG = Math.PI / 180;

// The map (SPOKES[0].segs): [length m, turn deg (+ = left), rise m]. T136b: stations 4 + 5 (36 m + 14 m on the map) are now the raft relay
// (35 m: jetty, leg 1 raft, macaron island, legs 2 + 3 over open water) and four stepping stones + the turn onto the far bank (18 m).
// T136d: the climb is shared out anew (the top stays 10.6): the pillar hops +2.0 (was 3.0), the crystal lift + overlook +3.4 (was 0.6), the last
// ledges +0.6 (was 2.4).
const MAP = [[30, 0, 0], [50, 25, 0], [12, 0, -0.6], [35, 0, 0], [18, -20, 0], [12, 0, 0.6], [40, -30, 0], [30, 0, 1.0], [40, 40, 0], [10, 90, 0],
  [24, 0, 2.4], [16, -60, 1.2], [24, 0, 2.0], [16, 70, 3.4], [20, 0, 0.6], [18, 0, 0]];
const liftDef = () => stage.movers.find((m) => m.elevator);
// T136d: the lift's shaft (its footprint and the gap to the upper ledge), in its own frame: along = metres forward of its centre, lat = to the right
const liftLocal = (m, p) => { const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), dx = p.x - m.from.x, dz = p.z - m.from.z; return { along: dx * fx + dz * fz, lat: dx * fz - dz * fx }; };
const inShaft = (p) => { const m = liftDef(); if (!m) return false; const q = liftLocal(m, p); return Math.abs(q.lat) < m.w / 2 + 2 && q.along > -m.d / 2 - 0.3 && q.along < m.d / 2 + 1.0; };
const solidPieces = () => stage.pieces.filter((p) => !p.catch); // the walking surfaces without the catch floor under the pillar hops
const MAP_TOTAL = MAP.reduce((s, m) => s + m[0], 0);
const railLen = (r) => { let L = 0; for (let i = 1; i < r.length; i++) L += Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z); return L; };

// Re-runs the section list (as assemble.js does) and sums each map station's rail length, heading change and rise.
function stations() {
  let cur = { x: json.start.x, y: json.start.y, z: json.start.z, yaw: json.start.yaw };
  const st = {};
  for (const s of json.sections) {
    const out = SETPIECES_V2[s.type](s, cur);
    const o = st[s.station] || (st[s.station] = { len: 0, yaw0: cur.yaw, y0: cur.y, types: [] });
    o.len += railLen(out.rail); o.yaw1 = out.exit.yaw; o.y1 = out.exit.y; o.types.push(s.type);
    o.out = (o.out || []).concat([out]);
    cur = out.exit;
  }
  const pad = SETPIECES_V2.straight({ length: json.goalPad.length, width: cur.w }, cur);
  st[16].len += railLen(pad.rail);
  return st;
}

test("S1 file: spoke 1 of Dessert Town, the riverbank look, dessert walkers (T149), a quick respawn from the river, key 1, back to gate S1", () => {
  assert.equal(json.id, "candy-s1");
  assert.equal(json.name, "Caramel Riverbank");
  assert.equal(json.theme, "dessert");
  assert.equal(json.spokeLook, "riverbank");
  assert.equal(json.enemyDensity, 0, "no forest roadside patrols");
  // T149: dessert walkers (raw enemies) on the plain stretches (the rules: tests/dessert-enemies.test.mjs); was 0 before T149
  assert.equal(stage.enemies.length, 8);
  assert.deepEqual([...new Set(stage.enemies.map((e) => e.kind))].sort(), ["candycorn", "gummy"].sort());
  assert.equal(json.fallCostsHeart, undefined, "falls as on every stage (T131 owner rule: a fall costs a heart; tests/t131-hazards.test.mjs)");
  assert.ok(json.killY > -3 && json.killY < -1.5, "falling into the caramel respawns at once (killY just under the water)");
  assert.deepEqual(json.returnTo, { stage: "candy", spawn: "gate1" });
  assert.deepEqual(json.key, { n: 1, color: "caramel" });
  const hub = read("../public/stages/candy.json");
  assert.deepEqual(json.fog, hub.fog, "the hub's pastel fog");
  assert.deepEqual(json.sky, hub.sky, "the hub's sky colours");
  assert.deepEqual(json.light, hub.light, "the hub's light");
});

test("S1 path: the 16 map stations in order, lengths within 10 %, the turns, the heights, total about 390 m", () => {
  const st = stations();
  assert.deepEqual(Object.keys(st).map(Number), MAP.map((_, i) => i + 1), "stations 1..16 in walking order");
  let total = 0;
  MAP.forEach(([len, turn, rise], i) => {
    const o = st[i + 1];
    total += o.len;
    assert.ok(Math.abs(o.len / len - 1) <= 0.1, `station ${i + 1}: ${o.len.toFixed(1)} m vs map ${len} m`);
    const dTurn = -(o.yaw1 - o.yaw0) / DEG; // game yaw + = right; the map's + = left
    assert.ok(Math.abs(dTurn - turn) < 0.5, `station ${i + 1}: turn ${dTurn.toFixed(1)} vs map ${turn}`);
    assert.ok(Math.abs(o.y1 - o.y0 - rise) < 0.01, `station ${i + 1}: rise ${(o.y1 - o.y0).toFixed(2)} vs map ${rise}`);
  });
  assert.ok(Math.abs(total - MAP_TOTAL) / MAP_TOTAL < 0.03, `total ${total.toFixed(1)} vs map ${MAP_TOTAL}`);
  assert.ok(Math.abs(railLen(stage.rail) - MAP_TOTAL) / MAP_TOTAL < 0.03, "the assembled rail too");
  const ys = stage.rail.map((p) => p.y);
  assert.equal(Math.min(...ys), -0.6, "the jetty and the rafts are the low point");
  assert.ok(Math.abs(Math.max(...ys) - 10.6) < 0.01, "the grotto top at 10.6 m");
  // the kinds the map asks for
  assert.ok(stage.movers.filter((m) => !m.relay && !m.elevator).length === 1 && stage.movers.find((m) => !m.relay && !m.elevator).tight, "the leg 1 raft (T137c: a raw tight mover)");
  assert.ok(stage.pieces.some((p) => p.type === "disc" && p.stone && p.r >= 3 && p.tight), "the macaron island (T137c: a raw tight disc; its section is an air straight)");
  const relay = (k) => json.movers.filter((m) => m.relay === k).length;
  assert.deepEqual([relay("A"), relay("B"), relay("soggy"), relay("log")], [1, 1, 1, 4], "legs 2 + 3: rafts A and B, the soggy raft, 4 candy logs");
  assert.equal(stage.pieces.filter((p) => p.type === "disc" && p.stone && p.r < 3 && p.tight).length, 4, "4 stepping stones (T137c: raw tight discs, the section is an air straight)");
  for (const n of [11, 15]) assert.ok(st[n].out.some((o) => o.pieces.some((p) => p.stair)), `station ${n}: ledges`);
  assert.ok(st[13].out.some((o) => o.pieces.filter((p) => p.pillar).length === 5), "station 13: rock-candy pillar hops (T136d)");
  assert.ok(st[14].out.some((o) => (o.movers || []).some((m) => m.elevator)), "station 14: the crystal lift (T136d)");
  assert.ok(st[7].types.includes("gapRun") && st[7].out.some((o) => (o.brooks || []).length === 3), "station 7: 3 canal breaks with side streams (T136d)");
  assert.ok(st[9].types.includes("rollingLane") && st[9].out.some((o) => (o.rollers || []).length === 3), "station 9: rolling logs (T136d)");
  assert.ok(st[9].types.includes("sideNook"), "the debris lane's side nook");
});

test("S1 path: gentle S-bends on every run of 20 m or more (except the raft and stone crossings), the sharp 90 degree turn north", () => {
  const st = stations();
  MAP.forEach(([len], i) => {
    const n = i + 1, o = st[n];
    if (len < 20 || n === 4) return;
    // the swing: the largest heading change away from the straight line between the station's own start and end headings
    let sway = 0;
    for (const out of o.out) {
      const r = out.rail;
      for (let k = 1; k < r.length; k++) {
        const h = Math.atan2(r[k].x - r[k - 1].x, r[k].z - r[k - 1].z);
        const d = Math.abs(((h - o.yaw0 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI), e = Math.abs(((h - o.yaw1 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
        sway = Math.max(sway, Math.min(d, e));
      }
    }
    assert.ok(sway > 12 * DEG, `station ${n}: an S-bend (${(sway / DEG).toFixed(0)} deg swing)`);
  });
  const t10 = json.sections.find((s) => s.station === 10);
  assert.equal(t10.type, "bend"); assert.equal(t10.dir, "left"); assert.equal(t10.angle, 90);
  assert.ok(t10.radius <= 7, "a sharp turn (radius about 6 m)");
});

test("S1 path: CP1 after the far bank, the key 8 m before the end, the stone gate at the end", () => {
  assert.equal(stage.checkpoints.length, 2, "two checkpoints (T147: CP1 + CP1b after the crystal lift)");
  const cp = stage.checkpoints[0];
  const cum = [0];
  for (let i = 1; i < stage.rail.length; i++) cum.push(cum[i - 1] + Math.hypot(stage.rail[i].x - stage.rail[i - 1].x, stage.rail[i].z - stage.rail[i - 1].z));
  const dOf = (p) => { const c = closestOnRail(stage.rail.map((q) => [q.x, q.y, q.z]), p); return c.t; };
  const farBankEnd = MAP.slice(0, 6).reduce((s, m) => s + m[0], 0); // 154 m
  const dCp = dOf(cp);
  assert.ok(dCp > farBankEnd - 12 && dCp <= farBankEnd + 1, `CP1 at ${dCp.toFixed(1)} m, on the far bank (map station 6 ends at ${farBankEnd} m)`);
  assert.ok(Math.abs(cp.y - 0) < 0.01, "on top of the bank");
  const total = cum[cum.length - 1];
  const spot = keySpot(stage.goal, json.key);
  const dKey = dOf(spot);
  assert.ok(Math.abs(total - dKey - 8) < 0.6, `the key ${(total - dKey).toFixed(2)} m before the end`);
  assert.ok(Math.abs(spot.floor - 10.6) < 0.01, "on the grotto top");
  assert.ok(Math.abs(total - dOf(stage.goal) - 3) < 0.6, "the gate 3 m before the end of the pad");
});

// T147 (owner 2026-12-25): one extra checkpoint right after the hardest challenge. S1's hardest is beat C, the rock-candy pillar hops
// (6 hops of 1.64-1.70 m onto 2.8 m tops) straight into the timed crystal lift; the raft relay already has CP1 right after it.
test("S1 path (T147): CP1b on the overlook ledge right after the pillar hops and the crystal lift, on flat static ground, before the last ledges", () => {
  const cp = stage.checkpoints[1], rr = stage.rail.map((q) => [q.x, q.y, q.z]), dOf = (p) => closestOnRail(rr, p).t;
  const lift = liftDef(), dLift = dOf(lift.from);
  const st = stations(), padOut = st[15].out[0];
  assert.equal(json.sections.find((s) => s.station === 15).type, "checkpointPad", "station 15 starts with the pad");
  assert.equal(padOut.checkpoints.length, 1);
  assert.ok(Math.hypot(padOut.checkpoints[0].x - cp.x, padOut.checkpoints[0].z - cp.z) < 1e-6, "CP1b is that pad's checkpoint");
  const dCp = dOf(cp), dStep = dOf(stage.pieces.filter((p) => p.stair && Math.abs(p.y + p.h / 2 - 10.2) < 0.01)[0]);
  assert.ok(dCp > dLift + 8 && dCp < dLift + 25, `CP1b ${(dCp - dLift).toFixed(1)} m after the lift`);
  assert.ok(dCp < dStep, "before the last ledges");
  assert.ok(Math.abs(cp.y - 10) < 0.01, "on the overlook ledge (10.0, the lift's top)");
  const world = createWorld({ player: cfg.player, pieces: solidPieces(), movers: [] });
  const [a, b] = padOut.path[0].points, hw = padOut.path[0].width / 2 - 0.4, L = Math.hypot(b.x - a.x, b.z - a.z), nx = (b.z - a.z) / L, nz = -(b.x - a.x) / L;
  for (let f = 0.05; f < 0.7; f += 0.1) for (const s of [-hw, 0, hw]) { // (the first swayed step block and its side wall reach back over the pad's last ~1.5 m, as over any ribbon before a flight)
    const x = a.x + (b.x - a.x) * f + nx * s, z = a.z + (b.z - a.z) * f + nz * s;
    assert.ok(Math.abs(world.groundHeight(x, z, 11) - 10) < 0.01, "flat static ground under the whole pad (no mover, no step)");
  }
  for (const m of stage.movers) assert.ok(Math.hypot((m.from.x + m.to.x) / 2 - cp.x, (m.from.z + m.to.z) / 2 - cp.z) > 6, "no mover near the pad");
});

test("S1 path: every step is at most 1.0 m; every slope is gentle", () => {
  // the ledge blocks: each one at most 1.0 m above the floor before it
  // T136d: ledge blocks and rock-candy pillars; the catch floor under the pillars is not a step (a missed hop lands there); the lift's shaft is
  // checked in its own test (a 0.4 m step on at the bottom, level at the top)
  const stairs = stage.pieces.filter((p) => p.stair || p.pillar);
  assert.ok(stairs.length >= 15, `${stairs.length} ledge blocks and pillars`);
  let worst = 0;
  const world = createWorld({ player: cfg.player, pieces: solidPieces(), movers: [] });
  for (let i = 0; i < stage.rail.length - 1; i++) {
    const a = stage.rail[i], b = stage.rail[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    let prev = null;
    for (let k = 0; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n, z = a.z + ((b.z - a.z) * k) / n;
      if (inShaft({ x, z })) { prev = null; continue; }
      const g = world.groundHeight(x, z, Math.max(a.y, b.y) + 1.2);
      if (g === -Infinity) { prev = null; continue; }
      if (prev !== null) worst = Math.max(worst, g - prev);
      prev = g;
    }
  }
  assert.ok(worst <= 1.0 + 1e-6, `largest step up along the path ${worst.toFixed(2)} m`);
  assert.ok(worst >= 0.39, "the ledges are real steps");
  for (const p of stage.pieces) if (p.type === "ribbon") for (let i = 1; i < p.points.length; i++) {
    const run = Math.hypot(p.points[i].x - p.points[i - 1].x, p.points[i].z - p.points[i - 1].z);
    if (run > 0.05) assert.ok(Math.abs(p.elev[i] - p.elev[i - 1]) / run <= 0.31, "slope <= ~0.3");
  }
});

// ---- the raft relay frame (T136b): f = metres along the path from the macaron island's far edge, r = metres to the right (downstream) ----
const RELAY = (() => {
  const I = json.island, A = json.movers.find((m) => m.relay === "A"), yaw = A.yaw;
  const fw = { x: Math.sin(yaw), z: Math.cos(yaw) }, rt = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const O = { x: I.x + fw.x * I.r, z: I.z + fw.z * I.r };
  const toF = (p) => { const dx = p.x - O.x, dz = p.z - O.z; return { f: dx * fw.x + dz * fw.z, r: dx * rt.x + dz * rt.z }; };
  const fromF = (f, r) => ({ x: O.x + fw.x * f + rt.x * r, z: O.z + fw.z * f + rt.z * r });
  const after = json.sections.find((s) => s.island).after;
  return { I, O, toF, fromF, after, yaw };
})();
// Edge-to-edge gap between two same-yaw rectangles { f, r, d (along f), w (along r) }.
const rectGap = (a, b) => Math.hypot(Math.max(0, Math.abs(a.f - b.f) - (a.d + b.d) / 2), Math.max(0, Math.abs(a.r - b.r) - (a.w + b.w) / 2));
const rectAt = (m, t) => ({ ...RELAY.toF(platformAt(m, t)), d: m.d, w: m.w });
// Edge-to-edge gap from the island (a disc) to a rectangle.
const islandGap = (b) => { const c = RELAY.toF(RELAY.I); const ff = Math.max(0, Math.abs(c.f - b.f) - b.d / 2), rr = Math.max(0, Math.abs(c.r - b.r) - b.w / 2); return Math.max(0, Math.hypot(ff, rr) - RELAY.I.r); };
const relayDef = (k) => json.movers.find((m) => m.relay === k);

test("S1 path: every gap is at most 1.8 m; the leg 1 raft touches the jetty at one end and the island at the other", () => {
  const world = createWorld({ player: cfg.player, pieces: solidPieces(), movers: [] });
  const movers = stage.movers.filter((m) => !m.relay && !m.elevator); // (T136d: the lift has its own test)
  assert.equal(movers.length, 1, "the leg 1 raft (the relay rafts are checked in the relay tests below)");
  const underMover = (x, z) => movers.some((m) => {
    const yaw = m.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
    for (const k of [0, 0.5, 1]) {
      const p = { x: m.from.x + (m.to.x - m.from.x) * k, z: m.from.z + (m.to.z - m.from.z) * k };
      const dx = x - p.x, dz = z - p.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) <= m.w / 2 && Math.abs(lz) <= m.d / 2 + Math.hypot(m.to.x - m.from.x, m.to.z - m.from.z) / 2) return true;
    }
    return false;
  });
  let run = 0, worst = 0;
  for (let i = 0; i < stage.rail.length - 1; i++) {
    const a = stage.rail[i], b = stage.rail[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let k = 0; k < n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n, z = a.z + ((b.z - a.z) * k) / n, y = a.y + ((b.y - a.y) * k) / n;
      const g = world.groundHeight(x, z, y + 1.2), q = RELAY.toF({ x, z });
      if (q.f > -0.01 && q.f < RELAY.after + 0.01) { run = 0; continue; } // the relay's open water (legs 2 + 3): tested below
      if (g === -Infinity && !underMover(x, z)) { run += Math.hypot(b.x - a.x, b.z - a.z) / n; worst = Math.max(worst, run); } else run = 0;
    }
  }
  assert.ok(worst <= 1.8, `widest gap along the path ${worst.toFixed(2)} m`);
  assert.ok(worst >= 0.8, `the stepping-stone gaps are there (1.2 m edge to edge; less along the centre line): widest ${worst.toFixed(2)} m`);
  // the leg 1 raft at `from` reaches back to the jetty, at `to` on to the island (0.8 m short of it: a small hop)
  for (const m of movers) {
    const fwd = { x: (m.to.x - m.from.x), z: (m.to.z - m.from.z) }, L = Math.hypot(fwd.x, fwd.z);
    const u = { x: fwd.x / L, z: fwd.z / L };
    const back = { x: m.from.x - u.x * (m.d / 2 + 0.15), z: m.from.z - u.z * (m.d / 2 + 0.15) };
    const ahead = { x: m.to.x + u.x * (m.d / 2 + 0.15), z: m.to.z + u.z * (m.d / 2 + 0.15) };
    assert.ok(Math.abs(world.groundHeight(back.x, back.z, m.from.y + 1) - m.from.y) < 0.01, "near dock right behind the raft at its start");
    const isl = { x: m.to.x + u.x * (m.d / 2 + 0.8 + 0.2), z: m.to.z + u.z * (m.d / 2 + 0.8 + 0.2) };
    assert.ok(Math.abs(world.groundHeight(isl.x, isl.z, m.to.y + 1) - m.to.y) < 0.01, "the island 0.8 m ahead of the raft at its end");
    assert.ok(m.period >= 6 && L / (m.period / 2 - m.pause) <= 1.5 + 1e-6, "a slow loop (<= 1.5 m/s)");
  }
});

test("S1: 12 sugar drops, each on walkable ground near the map's spots", () => {
  assert.equal(stage.gems.length, 12);
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: [] });
  const rail = stage.rail.map((q) => [q.x, q.y, q.z]);
  const ds = [];
  for (const g of stage.gems) {
    assert.ok(Math.abs(world.groundHeight(g.x, g.z, g.y + 1) - g.y) < 0.05, `drop at (${g.x}, ${g.z}) stands on the floor`);
    ds.push(closestOnRail(rail, g).t);
  }
  const A0 = 80, B1 = MAP_TOTAL - 12, scale = railLen(stage.rail) / MAP_TOTAL;
  ds.forEach((d, k) => {
    const want = (A0 + ((k + 0.5) / 12) * (B1 - A0)) * scale;
    assert.ok(Math.abs(d - want) <= 12, `drop ${k}: ${d.toFixed(1)} m along the path, map spot ${want.toFixed(1)} m`);
  });
  const nook = stage.pieces.find((p) => p.type === "ribbon" && p.side && !p.niche); // (T136d: not a lane niche)
  assert.ok(stage.gems.some((g) => Math.hypot(g.x - (nook.points[0].x + nook.points[1].x) / 2, g.z - (nook.points[0].z + nook.points[1].z) / 2) < 0.5), "a drop in the side nook");
  assert.equal(stage.gems.filter((g) => Math.hypot(g.x - json.island.x, g.z - json.island.z) < json.island.r).length, 1, "leg 1: a drop on the macaron island");
});

// ---- the bot: the forest stage-run rules (tests/stages/forest-v2-bots.mjs) plus the stone gate's slabs ----
// T136b: on the river it plays the relay like a careful child: on the macaron island it waits by lane A until raft A has just docked, rides
// A on its downstream side until raft B is alongside, steps over onto B, rides B until it docks at the soggy raft (afloat), steps onto the
// soggy raft and goes straight on to the stepping stones. A candy log about to reach her on a raft: she jumps it. Every other part follows
// the rail as before (the leg 1 raft: wait at the jetty, ride, step off onto the island). The soggy raft is stepped like main.js does.
// T136d: the canal breaks and the pillar hops are jumped like every gap (the rail follower); the rolling biscuit logs are stepped like main.js
// does (createRoller / stepRoller with her feet; they start t0 s into their loops) and jumped when one is about to reach her (a touch is
// counted: there must be none); at the crystal lift she waits 1 m before its shaft until it is down, steps on, rides to the top, steps off.
function runBot(t0 = 0) {
  const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const cum = [0];
  for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
  const RAIL_LEN = cum[cum.length - 1];
  const movers = stage.movers.map((m) => ({ ...m })); // own copies: the live soggy state
  const soggies = attachSoggies(movers);
  const leg1 = movers.filter((m) => !m.relay);
  const A = movers.find((m) => m.relay === "A"), B = movers.find((m) => m.relay === "B"), S = movers.find((m) => m.relay === "soggy");
  const logs = movers.filter((m) => m.relay === "log");
  const { I, toF, fromF } = RELAY;
  const leg1Only = leg1.filter((m) => !m.elevator), LF = movers.find((m) => m.elevator);
  const rollDefs = stage.rollers, rolls = rollDefs.map((d) => createRoller(d));
  for (let k = 0; k < Math.round(t0 * 60); k++) rolls.forEach((r, i) => stepRoller(r, rollDefs[i], 1 / 60, null));
  let liftState = "off", liftRides = 0, hits = 0, touching = false, rollJumps = 0, pitFrames = 0;
  const pits = stage.pieces.filter((p) => p.catch), pillarsAll = stage.pieces.filter((p) => p.pillar);
  const railAhead = (pos, dist) => {
    const c = closestOnRail(RAIL, pos), t = Math.min(RAIL_LEN, c.t + dist);
    let i = 1; while (i < RAIL.length - 1 && cum[i] < t) i++;
    const a = RAIL[i - 1], b = RAIL[i], len = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (t - cum[i - 1]) / len));
    return { x: a[0] + (b[0] - a[0]) * f, z: a[2] + (b[2] - a[2]) * f, t: c.t };
  };
  const world = createWorld({ player: cfg.player, pieces: stage.pieces.concat(gatePieces(stage.goal)), movers });
  const ctrl = createController(cfg), loop = createLoop();
  const pos = { x: stage.spawn.x, y: stage.spawn.y + 0.05, z: stage.spawn.z };
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true, sprint: false };
  const spot = keySpot(stage.goal, json.key);
  const front = { x: stage.goal.x - Math.sin(stage.goal.yaw) * 0.55, z: stage.goal.z - Math.cos(stage.goal.yaw) * 0.55 };
  const cycle = (d, t) => (((t + d.phase) % d.period) + d.period) % d.period;
  const onDef = (d, t) => { const p = platformAt(d, t), q = toF(pos), c = toF(p); return Math.abs(q.f - c.f) <= d.d / 2 + 0.05 && Math.abs(q.r - c.r) <= d.w / 2 + 0.05 && Math.abs(pos.y - p.y) < 0.1; };
  const sg = createSafeGround();
  const cps = stage.checkpoints.map(() => null); // T147
  let simT = t0, outcome = "timeout", note = "", cp = null, key = null, rides = 0, wasOn = false, bestT = -Infinity, bestAt = t0, jumps = 0;
  let relay = "off", logJumps = 0, safeOnIsland = false;
  const legs = [];
  while (simT - t0 < 900) {
    for (const d of soggies) stepSoggy(d.sog, d, 1 / 60, pos, platformAt(d, simT));
    world.update(simT, pos);
    const grounded = world.groundedAt(pos);
    const q = toF(pos);
    let aim = null, jump = false, hold = false;
    if (relay === "off" && grounded && Math.hypot(pos.x - I.x, pos.z - I.z) < I.r - 0.3) { relay = "island"; legs.push("island"); }
    if (relay !== "off" && relay !== "done") {
      const pa = toF(platformAt(A, simT)), pb = toF(platformAt(B, simT)), ps = toF(platformAt(S, simT));
      if (relay === "island") {
        aim = fromF(-1.2, -1.9);
        hold = Math.hypot(q.f + 1.2, q.r + 1.9) < 0.4;
        if (hold && grounded && platformProgress(A, simT) === 0 && cycle(A, simT) < 0.3) relay = "toA";
      }
      if (relay === "toA") { aim = fromF(pa.f, pa.r + 0.6); if (onDef(A, simT) && Math.abs(q.f - pa.f) < 0.6) { relay = "A"; legs.push("A"); } }
      if (relay === "A") { aim = fromF(pa.f, pa.r + 0.9); if (Math.abs(pa.f - pb.f) <= 2.6 && onDef(A, simT)) relay = "toB"; }
      if (relay === "toB") { aim = fromF(pb.f, pb.r - 0.2); if (onDef(B, simT) && Math.abs(q.r - pb.r) < 0.6) { relay = "B"; legs.push("B"); } }
      if (relay === "B") {
        aim = fromF(pb.f + 1.2, pb.r - 0.6);
        if (platformProgress(B, simT) === 0 && cycle(B, simT) < 0.3 && S.sog.phase === "idle" && onDef(B, simT)) relay = "toS";
      }
      if (relay === "toS") { aim = fromF(ps.f, ps.r - 0.4); if (onDef(S, simT) && Math.abs(q.f - ps.f) < 1) { relay = "done"; legs.push("soggy"); } }
      if (grounded) for (const L of logs) { // a candy log about to reach her: jump it
        const lp = platformAt(L, simT), p = toF(lp);
        if (lp.y < pos.y + 0.15) continue;
        const gap = q.r - p.r; // the logs drift toward +r
        if (Math.abs(q.f - p.f) < L.d / 2 + 0.4 && gap > 0 && gap < L.w / 2 + cfg.player.radius + 0.45) { jump = true; logJumps++; }
      }
    }
    rolls.forEach((r, i) => stepRoller(r, rollDefs[i], 1 / 60, pos)); // T136d: like main.js (rollers.update(dt, feet))
    let rollJump = false;
    if (grounded) for (let i = 0; i < rolls.length; i++) { // a biscuit log about to reach her: jump it
      const r = rolls[i], d = rollDefs[i];
      if (r.phase !== "roll") continue;
      const L = Math.hypot(d.to.x - d.from.x, d.to.z - d.from.z), ux = (d.to.x - d.from.x) / L, uz = (d.to.z - d.from.z) / L;
      const along = (pos.x - r.x) * ux + (pos.z - r.z) * uz, across = (pos.z - r.z) * ux - (pos.x - r.x) * uz;
      if (Math.abs(across) < d.length / 2 + 0.4 && along > 1.0 && along < 1.9 && Math.abs(pos.y - r.y) < 0.5) { rollJump = true; rollJumps++; }
    }
    let liftHold = false, liftAim = null;
    if (LF) { // T136d: the crystal lift
      const q = liftLocal(LF, pos), lp = platformAt(LF, simT), floorY = LF.from.y - LF.h;
      const fx = Math.sin(LF.yaw), fz = Math.cos(LF.yaw), P = (al) => ({ x: LF.from.x + fx * al, z: LF.from.z + fz * al });
      const onLift = Math.abs(q.along) <= LF.d / 2 + 0.05 && Math.abs(q.lat) <= LF.w / 2 + 0.05 && Math.abs(pos.y - lp.y) < 0.1;
      if (liftState === "off" && Math.abs(q.lat) < 2.5 && q.along > -LF.d / 2 - 3 && q.along < -LF.d / 2 - 0.3 && Math.abs(pos.y - floorY) < 0.1) liftState = "wait";
      if (liftState === "wait") {
        liftAim = P(-LF.d / 2 - 1.0); liftHold = true;
        if (grounded && platformProgress(LF, simT) === 0 && cycle(LF, simT) < 0.4) liftState = "board";
      }
      if (liftState === "board") { liftAim = P(LF.d / 2 - 0.8); if (onLift) { liftState = "ride"; liftRides++; } }
      if (liftState === "ride") { liftAim = P(LF.d / 2 - 0.8); liftHold = true; if (platformProgress(LF, simT) === 1 && onLift) liftState = "top"; }
      if (liftState === "top" && pos.y > floorY + 1 && q.along > LF.d / 2 + 0.3) liftState = "done";
    }
    if (liftAim) aim = liftAim;
    if (!aim) aim = closestOnRail(RAIL, pos).t > RAIL_LEN - 9 ? front : railAhead(pos, 1.2);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const dist = Math.hypot(dx, dz), len = dist || 1; dx /= len; dz /= len;
    let moveX = dx, moveY = dz;
    const ahead = world.groundHeight(pos.x + dx * 0.4, pos.z + dz * 0.4, pos.y + 1);
    const hazard = ahead === -Infinity || ahead < pos.y - 0.3 || ahead > pos.y + 0.12;
    if (relay !== "off" && relay !== "done") {
      if (dist < 0.15 || (hold && dist < 0.4)) { moveX = 0; moveY = 0; } else if (dist < 0.6) { moveX *= dist / 0.6; moveY *= dist / 0.6; }
      input.jumpPressed = grounded && (jump || (ahead === -Infinity && dist > 0.6));
    } else if (liftAim) { // T136d: waiting for / riding the lift (a step up onto it when it is down)
      if (dist < 0.15 || (liftHold && dist < 0.4)) { moveX = 0; moveY = 0; } else if (dist < 0.6) { moveX *= dist / 0.6; moveY *= dist / 0.6; }
      input.jumpPressed = grounded && liftState === "board" && ahead > pos.y + 0.12;
    } else {
      const gapAhead = ahead === -Infinity, onPlatform = world.onMover(pos);
      if (onPlatform && !wasOn) rides++;
      wasOn = onPlatform;
      const farX = pos.x + dx * 1.5, farZ = pos.z + dz * 1.5;
      const platformNear = leg1Only.some((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - farX, p.z - farZ) < 6; });
      // T137c: the island is `tight` (it holds only over its drawn disc), so a 0.3 m dead zone can open just past the raft's far end: she does not wait there for the raft, she walks on
      const dockedFar = leg1Only.some((d) => platformProgress(d, simT) >= 0.999 && Math.hypot(platformAt(d, simT).x - pos.x, platformAt(d, simT).z - pos.z) < 4.5);
      const wait = grounded && !onPlatform && gapAhead && platformNear && !dockedFar;
      const ridden = leg1Only.find((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - pos.x, p.z - pos.z) < 3.2; });
      const parkedFar = !!ridden && platformProgress(ridden, simT) >= 0.999;
      const staticAhead = [0.3, 0.6, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8].some((d) => { // the biscuit rafts are 6 m long (T137c: the tight island holds only over its drawn disc, so look 1.5 m further)
        const gx = pos.x + dx * d, gz = pos.z + dz * d, g = world.groundHeight(gx, gz, pos.y + 1);
        return g !== -Infinity && Math.abs(g - pos.y) <= 0.05 && !world.onMover({ x: gx, y: g, z: gz });
      });
      const ride = relay === "off" && onPlatform && !(parkedFar && staticAhead);
      const arrived = closestOnRail(RAIL, pos).t > RAIL_LEN - 9 && Math.hypot(front.x - pos.x, front.z - pos.z) < 0.4;
      if (wait || ride || arrived) { moveX = 0; moveY = 0; }
      input.jumpPressed = (grounded && hazard && !wait && !ride && !(onPlatform && gapAhead && relay === "off" && !dockedFar)) || rollJump; // T137c: the docked leg 1 raft -> island is now a small hop (jump at the raft's end)
    }
    input.moveX = moveX; input.moveY = moveY;
    if (input.jumpPressed) jumps++;
    loop.frame(1 / 60, input, (inp, dt) => {
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: false }, dt, world.groundedAt(pos));
      world.move(pos, out.vx, out.vy, out.vz, dt);
    });
    simT += 1 / 60;
    { const t = rolls.some((r, i) => rollerTouches(r, rollDefs[i], pos, cfg.player)); if (t && !touching) hits++; touching = t; } // T136d: a log reaching her
    if (world.groundedAt(pos) && pits.some((p) => Math.abs(pos.y - p.elev[0]) < 0.02) && pillarsAll.some((p) => Math.hypot(pos.x - p.x, pos.z - p.z) < 6)) pitFrames++; // T136d: a missed pillar hop
    if (world.groundedAt(pos) && noteGrounded(sg, pos, world.distanceToEdge(pos), world.onMover(pos), simT) && Math.hypot(pos.x - I.x, pos.z - I.z) < I.r) safeOnIsland = true;
    if (pos.y < stage.killY) { outcome = "fell"; note = `fell at (${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}), relay ${relay}`; break; }
    stage.checkpoints.forEach((c, i) => { if (cps[i] === null && Math.hypot(pos.x - c.x, pos.z - c.z) < 3 && Math.abs(pos.y - c.y) < 2) cps[i] = simT - t0; }); // T147: every checkpoint, in order
    cp = cps[0];
    if (key === null && touchesKey(spot, pos, cfg.player.radius)) key = simT - t0;
    const near = closestOnRail(RAIL, pos);
    if (near.t > bestT + 0.5) { bestT = near.t; bestAt = simT; }
    if (simT - bestAt > 30) { outcome = "stuck"; note = `stuck at (${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}), rail ${bestT.toFixed(1)} of ${RAIL_LEN.toFixed(1)} m, relay ${relay}`; break; }
    if (nearGate(pos, stage.goal) && grounded) { outcome = "gate"; break; }
  }
  return { outcome, note, simT: simT - t0, cp, cps, key, rides, jumps, legs, logJumps, safeOnIsland, liftRides, hits, rollJumps, pitFrames };
}

test("S1 bot: spawn -> raft relay (leg 1 raft, island, rafts A + B, soggy raft) -> stones -> CP1 -> floodgate -> grotto climb -> key -> end gate, no fall", () => {
  for (const t0 of [0, 2.5, 7.1, 11.3]) { // four different start times (the rafts, logs and the lift at other points of their loops)
    const r = runBot(t0);
    console.log(`# S1 bot (start at t ${t0} s): ${r.outcome} in ${r.simT.toFixed(1)} s, legs ${r.legs.join(" > ")}, leg 1 rides ${r.rides}, jumps ${r.jumps} (${r.logJumps} over candy logs, ${r.rollJumps} frames jumping biscuit logs), lift rides ${r.liftRides}, log touches ${r.hits}, CP1 at ${r.cp && r.cp.toFixed(1)} s, CP1b at ${r.cps[1] && r.cps[1].toFixed(1)} s, key at ${r.key && r.key.toFixed(1)} s ${r.note}`);
    assert.equal(r.outcome, "gate", r.note);
    assert.equal(r.hits, 0, "no rolling log touched her (T136d)");
    assert.equal(r.liftRides, 1, "rode the crystal lift once (T136d)");
    assert.equal(r.pitFrames, 0, "no missed pillar hop (T136d)");
    assert.deepEqual(r.legs, ["island", "A", "B", "soggy"], "all three legs, in order");
    assert.ok(r.rides >= 1, "rode the leg 1 raft");
    assert.ok(r.safeOnIsland, "the island is safe ground (a fall in legs 2 + 3 comes back there)");
    assert.ok(r.cp !== null && r.key !== null && r.cp < r.key, "CP1, then the key");
    assert.ok(r.cps.every((c) => c !== null) && r.cps[0] < r.cps[1] && r.cps[1] < r.key, "T147: CP1, CP1b, then the key (every checkpoint in order)");
  }
});

// ---- the relay (T136b) ----
test("S1 relay: leg 2 rafts pass alongside each other (<= 1.2 m) in every 6 s cycle; every hop <= 1.8 m at its best (soggy raft -> first stone <= 2.0 m, T137b); no shortcut", () => {
  const A = relayDef("A"), B = relayDef("B"), S = relayDef("soggy"), L1 = stage.movers.find((m) => !m.relay && !m.elevator);
  assert.notEqual(A.period, B.period, "different periods");
  for (const m of [A, B, S]) { assert.equal(m.yaw, RELAY.yaw); assert.ok(travelDistance(m) / (m.period / 2 - m.pause) <= 1.5 + 0.01, "<= 1.5 m/s"); }
  const P = A.period * B.period; // one joint loop
  for (let c = 0; c < P / A.period; c++) {
    let best = Infinity, side = 0;
    for (let t = c * A.period; t < (c + 1) * A.period; t += 0.02) {
      const a = rectAt(A, t), b = rectAt(B, t);
      best = Math.min(best, rectGap(a, b));
      side = Math.max(side, (a.d + b.d) / 2 - Math.abs(a.f - b.f)); // metres side by side
    }
    assert.ok(best <= 1.2, `cycle ${c}: closest ${best.toFixed(2)} m`);
    assert.ok(side >= 1.5, `cycle ${c}: side by side ${side.toFixed(2)} m`);
  }
  // they also drift apart (the timing matters): at times further than a jump (2.6 m)
  let far = 0;
  for (let t = 0; t < P; t += 0.05) if (rectGap(rectAt(A, t), rectAt(B, t)) > 2.6) far++;
  assert.ok(far > 0, "A and B are sometimes out of reach");
  // the hops at their best timing
  const hop = (fn) => { let best = Infinity; for (let t = 0; t < P; t += 0.02) best = Math.min(best, fn(t)); return best; };
  const sRect = rectAt(S, 0), stone = stage.pieces.filter((p) => p.type === "disc" && p.r < 3).map((p) => ({ ...RELAY.toF(p), r: p.r })).sort((a, b) => a.f - b.f)[0];
  const hops = {
    "leg 1 raft -> island": hop((t) => islandGap({ ...RELAY.toF(platformAt(L1, t)), d: L1.d, w: L1.w })),
    "island -> A": hop((t) => islandGap(rectAt(A, t))),
    "A -> B": hop((t) => rectGap(rectAt(A, t), rectAt(B, t))),
    "B -> soggy": hop((t) => rectGap(rectAt(B, t), sRect)),
    "soggy -> first stone": stone.f - stone.r - (sRect.f + sRect.d / 2),
  };
  // T137b/c: the soggy raft -> the first stone is a hop that needs a jump: its real gap after both catches (tight pieces: 0.12 m each) is >= 1.0 m
  for (const [k, g] of Object.entries(hops)) assert.ok(g <= (k === "soggy -> first stone" ? 2.0 + 1e-6 : 1.8), `${k}: ${g.toFixed(2)} m`);
  // T137c: both are `tight` (collision.js: the centre must be over the drawn shape + 0.12 m), so each catches 0.12 m
  assert.ok(hops["soggy -> first stone"] - 0.24 >= 1.0 - 1e-6, `soggy -> first stone: real gap ${(hops["soggy -> first stone"] - 0.24).toFixed(2)} m`);
  console.log(`# S1 relay hops at best: ${Object.entries(hops).map(([k, g]) => `${k} ${g.toFixed(2)}`).join(", ")}`);
  // no way round a leg: the island never comes near B, A never near the soggy raft (both further than any jump, 2.6 m)
  assert.ok(hop((t) => islandGap(rectAt(B, t))) > 2.6, "island -> B is out of reach");
  assert.ok(hop((t) => rectGap(rectAt(A, t), sRect)) > 2.6, "A -> soggy is out of reach");
});

test("S1 relay: candy logs drift down the river across leg 2 at a steady speed (never stopping), a few seconds apart, under water at both ends", () => {
  const logs = json.movers.filter((m) => m.relay === "log");
  const lanes = new Set(logs.map((L) => RELAY.toF(L.from).f.toFixed(1)));
  assert.equal(lanes.size, 2, "2 lanes");
  const crossings = [];
  for (const L of logs) {
    assert.ok(L.drift && L.look === "candyLog" && /^#[0-9a-f]{6}$/i.test(L.color), "a drifting candy log");
    const a = RELAY.toF(L.from), b = RELAY.toF(L.to);
    assert.ok(b.r - a.r > 25, "downstream (left to right), well past the path both ways");
    assert.ok(a.f > 0.5 && a.f + L.d / 2 < RELAY.toF(platformAt(relayDef("soggy"), 0)).f - 2, "its lane is inside leg 2 (clear of the island and the soggy raft)");
    const v = travelDistance(L) / L.period;
    assert.ok(v >= 1 && v <= 2.5, `gentle speed ${v.toFixed(2)} m/s`);
    let prev = null;
    for (let t = 0; t < L.period; t += 0.05) { // never stops: it moves the same distance every step
      const p = platformAt(L, t);
      if (prev) { const d = Math.hypot(p.x - prev.x, p.z - prev.z); if (d < 5) assert.ok(Math.abs(d - v * 0.05) < 1e-3, "steady drift"); }
      prev = p;
    }
    const ends = [platformAt(L, -L.phase + 0.001), platformAt(L, -L.phase + L.period * 0.2)];
    assert.ok(ends[0].y < L.from.y - 1.2 && Math.abs(ends[1].y - L.from.y) < 1e-6, "under the caramel at the ends, afloat in the middle");
    // when (in its loop) it crosses the path centre line
    crossings.push(((L.period * (0 - a.r) / (b.r - a.r) - L.phase) % L.period + L.period) % L.period);
  }
  crossings.sort((x, y) => x - y);
  const P = logs[0].period, gaps = crossings.map((c, i) => ((crossings[(i + 1) % crossings.length] - c) + P) % P || P);
  assert.ok(Math.max(...gaps) <= 6 && Math.min(...gaps) >= 2, `a log crosses the path every ${gaps.map((g) => g.toFixed(1)).join(" / ")} s`);
  // over a raft it rolls up onto the deck (its collision top stays above her feet, so it nudges her; she can jump it: 1.6 m)
  const L = logs[0], A = relayDef("A");
  let lifted = 0;
  for (let t = 0; t < L.period * 3; t += 0.05) { const p = platformAt(L, t); if (p.y > L.from.y + L.lift - 1e-6) lifted++; }
  assert.ok(lifted > 0, "rolls up onto raft A");
  assert.ok(L.from.y - 0.15 > A.from.y && L.from.y + L.lift - A.from.y <= 1.0, "a nudge, low enough to jump");
});

// Raft A held still at its island dock (from = to), one candy log of its lane rolling over it: she stands in the log's lane on A's upstream
// half (or jumps it as it reaches her). Reports whether she ends in the river.
function logNudge(jumpIt) {
  const A0 = relayDef("A"), A = { ...A0, to: A0.from };
  const L0 = json.movers.find((m) => m.relay === "log" && Math.abs(RELAY.toF(m.from).f - RELAY.toF(A.from).f) < 2.5), L = { ...L0, over: [A] };
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: [A, L] });
  const ctrl = createController(cfg);
  const a = rectAt(A, 0), lane = RELAY.toF(L.from).f, herR = a.r - 0.6;
  let t = 0;
  while (RELAY.toF(platformAt(L, t)).r > herR - 4 || RELAY.toF(platformAt(L, t)).r < herR - 4.1) t += 0.005; // 2 s before it reaches her
  const c = RELAY.fromF(lane, herR), pos = { x: c.x, y: A.from.y, z: c.z };
  let fell = false, jumped = false;
  for (let k = 0; k < 60 * 6; k++, t += 1 / 60) {
    world.update(t, pos);
    const g = world.groundedAt(pos), l = RELAY.toF(platformAt(L, t)), q = RELAY.toF(pos);
    const press = jumpIt && g && !jumped && q.r - l.r > 0 && q.r - l.r < L.w / 2 + cfg.player.radius + 0.45;
    if (press) jumped = true;
    const out = step(ctrl, { moveX: 0, moveY: 0, jumpPressed: press, jumpHeld: true, sprint: false }, 1 / 60, g);
    world.move(pos, out.vx, out.vy, out.vz, 1 / 60);
    if (pos.y < stage.killY) { fell = true; break; }
  }
  return { fell, jumped, end: RELAY.toF(pos), y: pos.y };
}

test("S1 relay: a candy log reaching the raft she stands on nudges her off into the river, unless she jumps it", () => {
  assert.equal(logNudge(false).fell, true, "standing still: pushed off");
  const j = logNudge(true);
  assert.ok(j.jumped && !j.fell, "jumping it: not in the river");
  console.log(`# S1 log nudge: jumping it she ends at r ${j.end.r.toFixed(2)} (raft A r ${rectAt(relayDef("A"), 0).r.toFixed(2)} +- 1.5), y ${j.y.toFixed(2)}`);
  assert.ok(Math.abs(j.end.r - rectAt(relayDef("A"), 0).r) < 1.5 && Math.abs(j.y - relayDef("A").from.y) < 0.05, "jumping it: back on the raft deck");
});

test("S1 relay: the soggy raft wobbles about 2 s after she lands, sinks with her (back to the last safe spot), and always comes back up", () => {
  const movers = stage.movers.map((m) => ({ ...m }));
  const [S] = attachSoggies(movers);
  assert.ok(S && S.relay === "soggy" && movers.filter((m) => m.soggy).length === 1, "one soggy raft");
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers });
  const ctrl = createController(cfg);
  const top = platformAt(S, 0), pos = { x: top.x, y: top.y, z: top.z };
  const seen = [];
  let t = 0, fellAt = null;
  for (let k = 0; k < 60 * 20; k++, t += 1 / 60) {
    const ev = stepSoggy(S.sog, S, 1 / 60, fellAt === null ? pos : null, platformAt(S, t));
    if (ev) seen.push([ev, +t.toFixed(2)]);
    world.update(t, pos);
    if (fellAt === null) {
      const out = step(ctrl, { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false }, 1 / 60, world.groundedAt(pos));
      world.move(pos, out.vx, out.vy, out.vz, 1 / 60);
      if (pos.y + cfg.player.height / 2 < stage.killY) fellAt = t; // main.js: the player's centre under killY
    }
  }
  const at = (e) => (seen.find((s) => s[0] === e) || [])[1];
  assert.ok(Math.abs(at("wobble") - SOGGY.calm) < 0.05, `wobbles ${at("wobble")} s after she lands`);
  assert.ok(Math.abs(at("sink") - at("wobble") - SOGGY.wobble) < 0.05, "then sinks");
  assert.ok(fellAt !== null && fellAt > at("sink") && fellAt < at("sink") + SOGGY.sink + 0.2, `she goes under with it (${fellAt && fellAt.toFixed(2)} s): below killY = back to the last safe spot`);
  assert.ok(Math.abs(at("rise") - at("sink") - SOGGY.sink - SOGGY.under) < 0.05 && Math.abs(at("up") - at("rise") - SOGGY.rise) < 0.05, "stays under, then bobs back up");
  assert.ok(Math.abs(platformAt(S, t).y - S.from.y) < 1e-9 && S.sog.phase === "idle", "afloat again, and waits for her next landing");
});

// ---- the look (src/world/dessert/riverbank.js; Babylon side spokeDecor.js) ----
import { riverbankPlan, buildRiverbankCell, groundAt, nearestOnLine, flowImage, RB } from "../src/world/dessert/riverbank.js";
import { PALETTE_HEX } from "../src/world/dessert/kit.js";
import { resolveTheme } from "../src/world/themes.js";

const lookStage = { ...stage, key: json.key };
const plan = riverbankPlan(lookStage);
const cells = new Map([...plan.cells.keys()].map((k) => [k, buildRiverbankCell(plan, k)]));
const BUILD_R = 130; // spokeDecor.js: cells within this many metres of Mikoy are built

test("S1 look: every cell within budget (<= 15,000 tris), the worst build window <= 45,000 tris and <= 32 meshes, no NaN", () => {
  let worstCell = 0;
  for (const [k, c] of cells) {
    worstCell = Math.max(worstCell, c.tris);
    for (const g of [c.opaque, c.glaze, c.recv, c.sugar]) {
      assert.ok(g.positions.every(Number.isFinite) && g.normals.every(Number.isFinite) && g.colors.every(Number.isFinite), `cell ${k}: finite`);
      assert.ok(g.indices.every((i) => i < g.positions.length / 3), `cell ${k}: indices in range`);
      if (g.uvs) assert.ok(g.uvs.every(Number.isFinite) && g.uvs.length / 2 === g.positions.length / 3, `cell ${k}: uvs`);
    }
  }
  assert.ok(worstCell <= 15000, `largest cell ${worstCell} tris`);
  let worst = 0, meshes = 0;
  for (const p of stage.rail) {
    let n = 0, m = 0;
    for (const [k, c] of cells) {
      const [i, j] = k.split(",").map(Number), cx = (i + 0.5) * RB.cell, cz = (j + 0.5) * RB.cell;
      if (Math.hypot(Math.max(0, Math.abs(cx - p.x) - RB.cell / 2), Math.max(0, Math.abs(cz - p.z) - RB.cell / 2)) <= BUILD_R) { n += c.tris; m += (c.opaque.indices.length ? 1 : 0) + (c.glaze.indices.length ? 1 : 0) + (c.recv.indices.length ? 1 : 0) + (c.sugar.indices.length ? 1 : 0); }
    }
    worst = Math.max(worst, n); meshes = Math.max(meshes, m);
  }
  console.log(`# S1 look: largest cell ${worstCell} tris, worst build window ${worst} tris in ${meshes} meshes`);
  assert.ok(worst <= 45000, `worst build window ${worst} tris`);
  assert.ok(meshes <= 32, `worst build window ${meshes} meshes (draw calls)`);
});

test("S1 look: only palette colours; the river, its banks, curbs and logs are biome row 2 (caramel, light caramel, toasted, crust, biscuit)", () => {
  const ROW2 = ["caramel", "caramelL", "toasted", "crust", "biscuit"].map((n) => PALETTE_HEX[n].toLowerCase());
  const allowed = new Set(Object.values(PALETTE_HEX).map((h) => h.toLowerCase()));
  const hexOf = (g, v) => "#" + [0, 1, 2].map((c) => Math.round(g.colors[v * 4 + c] * 255).toString(16).padStart(2, "0")).join("");
  const byPart = {};
  for (const c of cells.values()) for (const g of [c.opaque, c.glaze, c.recv]) { // (the sugar mesh's glaze tints are palette colours mixed toward white)
    for (let v = 0; v < g.positions.length / 3; v++) {
      const h = hexOf(g, v);
      if (!allowed.has(h)) assert.fail(`colour ${h} is not in the biome palette`);
    }
  }
  // the row-2 parts, re-built one item at a time so each item's colours are known
  for (const it of plan.items) {
    if (!["water", "curb", "log", "jetty", "dam"].includes(it.kind)) continue;
    const g = { positions: [], normals: [], colors: [], indices: [], counts: {}, part: it.kind }, gl = { ...g, positions: [], normals: [], colors: [], indices: [], uvs: [], uvAt: null };
    it.build(g, gl, { ...g, positions: [], normals: [], colors: [], indices: [] });
    for (const q of [g, gl]) for (let v = 0; v < q.positions.length / 3; v++) (byPart[it.kind] = byPart[it.kind] || new Set()).add(hexOf(q, v));
  }
  for (const [k, set] of Object.entries(byPart)) for (const h of set) assert.ok(ROW2.includes(h), `${k}: ${h} is a biome row-2 colour`);
  assert.ok(byPart.water && byPart.curb && byPart.log && byPart.jetty, "river, curbs, logs and jetty faces are drawn");
});

test("S1 look: the river crosses the path once, from the jetty past the stepping stones (about 50 m wide there)", () => {
  const rail = [], cum = [];
  for (let i = 0; i < stage.rail.length - 1; i++) { // the rail every 0.25 m
    const a = stage.rail[i], b = stage.rail[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.25));
    for (let k = 0; k < n; k++) { rail.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }); cum.push((cum.length ? cum[cum.length - 1] : 0) + (rail.length > 1 ? L / n : 0)); }
  }
  const wet = rail.map((p) => { const n = nearestOnLine(plan.river, p.x, p.z); return n.d < n.hw; });
  const runs = [];
  wet.forEach((w, i) => { if (w && !wet[i - 1]) runs.push([i, i]); if (w) runs[runs.length - 1][1] = i; });
  assert.equal(runs.length, 1, `one river crossing (${JSON.stringify(runs)})`);
  const [a, b] = runs[0], width = cum[b] - cum[a];
  assert.ok(width > 44 && width < 56, `the crossing is ${width.toFixed(1)} m of water (T136b: about 50 m)`);
  const m = stage.movers;
  for (const d of m.filter((q) => !q.elevator)) { const n = nearestOnLine(plan.river, (d.from.x + d.to.x) / 2, (d.from.z + d.to.z) / 2); assert.ok(n.d < n.hw, "each raft and log floats on the river"); }
  for (const p of stage.pieces.filter((q) => q.type === "disc" && !q.pillar)) { const n = nearestOnLine(plan.river, p.x, p.z); assert.ok(n.d < n.hw - p.r, "the island and each stepping stone stand in the river (T136b)"); }
  assert.ok(plan.river.pts[0].s === 0 && plan.river.pts[plan.river.pts.length - 1].s > 380, "the river runs on out of sight both ways");
  for (const q of plan.samples) { // the water never runs over the path anywhere else (allow the crossing span itself; T136d: the side streams cut the canal path on purpose, tested below)
    const d = closestOnRail(stage.rail.map((p) => [p.x, p.y, p.z]), q).t;
    if (d > cum[a] - 6 && d < cum[b] + 20) continue;
    for (const w of plan.waters.filter((o) => !o.stream)) { const n = nearestOnLine(w, q.x, q.z); assert.ok(n.d > n.hw + q.hw - 0.5 || (w === plan.channel && d < cum[b] + 40), `${w.name} clear of the path at ${d.toFixed(0)} m`); }
  }
  const sp = keySpot(stage.goal, json.key), g = groundAt(plan, sp.x, sp.z);
  assert.ok(g.y < sp.floor - 1, "the ground stays under the grotto top");
});

test("S1 look: curbs, crystal walls, reeds and logs stand off the walkable path; the floor bits lie on it", () => {
  const offPath = ["curb", "crystalWall", "reeds", "log", "floodgate", "waterfall", "reservoir"];
  const world = createWorld({ player: cfg.player, pieces: stage.pieces.concat(gatePieces(stage.goal)), movers: [] });
  const bad = [];
  for (const it of plan.items) {
    if (!offPath.includes(it.kind)) continue;
    if (world.groundHeight(it.x, it.z, 60) > -Infinity) bad.push(`${it.kind} at (${it.x.toFixed(1)}, ${it.z.toFixed(1)})`);
  }
  assert.deepEqual(bad.slice(0, 10), [], `${bad.length} items on the path`);
  const bits = plan.items.filter((it) => it.kind === "bits");
  assert.ok(bits.length > 280, `${bits.length} floor-bit groups`); // T136b: less bank path by the river (was > 300)
  assert.ok(bits.every((it) => plan.edgeDist(it.x, it.z, 5) < 0), "floor bits on the path");
  const kinds = new Set(plan.items.map((it) => it.kind));
  for (const k of ["curb", "jetty", "macaron", "water", "streak", "reeds", "log", "reservoir", "dam", "floodgate", "plate", "crystalWall", "arch", "waterfall", "pedestal", "wafer", "bits"]) assert.ok(kinds.has(k), `has ${k}`);
  assert.equal(plan.items.filter((it) => it.kind === "plate").length, 2, "2 pressure plates on the dam");
});

test("S1 look: the theme draws no hedge / log edging (the look's curbs do), the trail takes the row-2 palette; the flow texture tiles", () => {
  const src = readFileSync(new URL("../src/world/stage.js", import.meta.url), "utf8");
  assert.ok(/spokeLook/.test(src) && /noEdging: true/.test(src), "stage.js: a spoke look turns the edging off");
  assert.ok(/createSpokeDecor\(/.test(src), "stage.js builds the spoke decor");
  assert.equal(resolveTheme("dessert").noEdging, undefined, "the dessert theme itself is unchanged (spokes 2-5 keep their greybox edging)");
  for (const v of Object.values(json.trail)) assert.ok(/^#[0-9a-f]{6}$/i.test(v));
  const img = flowImage();
  assert.equal(img.data.length, img.w * img.h * 4);
  let seam = 0;
  for (let y = 0; y < img.h; y++) seam = Math.max(seam, Math.abs(img.data[(y * img.w) * 4] - img.data[(y * img.w + img.w - 1) * 4]));
  assert.ok(seam < 40, `tiles across u (${seam})`);
  const deco = readFileSync(new URL("../src/world/dessert/spokeDecor.js", import.meta.url), "utf8");
  assert.ok(!/\.clone\(/.test(deco), "no clone");
  assert.equal((deco.match(/new StandardMaterial\(/g) || []).length, (deco.match(/seeThrough\(/g) || []).length - 0, "every material gets the light plugin at creation");
  assert.ok((deco.match(/warmSample\(/g) || []).length >= 1 && /spoke-warm-opaque/.test(deco) && /spoke-warm-glaze/.test(deco) && /spoke-warm-sky/.test(deco), "a warm sample per material");
});

// ---- T136c: shadow on the wafer, glossy island / stones, solid candy logs ----
test("T136c: the wafer tiles are in the shadow-receiving mesh (not in the plain opaque one), the island / stones are glossy sugar meshes", () => {
  let wafer = 0, sugar = 0;
  for (const c of cells.values()) { wafer += c.recv.counts.wafer || 0; sugar += c.sugar.indices.length / 3; }
  assert.ok(wafer > 50, `wafer tiles drawn in recv (${wafer} tris)`);
  assert.ok(sugar > 100, `sugar island / stone tris (${sugar})`);
  // no wafer item writes to the plain opaque / glaze meshes
  for (const it of plan.items) {
    if (it.kind !== "wafer" && it.kind !== "macaron") continue;
    const mk = (uv) => ({ positions: [], normals: [], colors: [], indices: [], counts: {}, part: it.kind, ...(uv ? { uvs: [], uvAt: null } : {}) });
    const o = mk(), gl = mk(true), x = mk();
    it.build(o, gl, x);
    assert.equal(o.indices.length + gl.indices.length, 0, `${it.kind} draws only into its own mesh`);
    assert.ok(x.indices.length > 0, `${it.kind} draws`);
  }
});

test("T136c: the spoke look's receiver meshes receive shadows (spokeDecor.js), the sugar material is warmed as a receiver", () => {
  const src = readFileSync(new URL("../src/world/dessert/spokeDecor.js", import.meta.url), "utf8");
  assert.ok(/shadowReceiver\(m\)/.test(src), "recv / sugar meshes are receivers");
  assert.ok(/shadowReceiver\(warm\[3\]\); shadowReceiver\(warm\[4\]\)/.test(src), "warm samples receive too");
  assert.ok(/seeThrough\(sugarMat\)/.test(src), "the sugar material gets the light plugin at creation");
});

test("T136c: the candy log is a closed solid (every edge in exactly two faces, outward normals), both caps drawn, stripes wrap the whole log", async () => {
  await loadMikoyEnv();
  const { candyLogData } = await import("../src/actors/hazards.js");
  const g = candyLogData(0.36, 4, "#FF9EC7");
  const key = (i) => [0, 1, 2].map((c) => (Math.round(g.positions[i * 3 + c] * 1e4) / 1e4 + 0).toFixed(4)).join(",");
  const edges = new Map();
  for (let t = 0; t < g.indices.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = key(g.indices[t + e]), b = key(g.indices[t + (e + 1) % 3]), k = a < b ? a + "|" + b : b + "|" + a;
    const d = a < b ? 1 : -1; // direction: a closed, consistently wound surface uses each edge once each way
    const v = edges.get(k) || { n: 0, dir: 0 }; v.n++; v.dir += d; edges.set(k, v);
  }
  for (const [k, v] of edges) { assert.equal(v.n, 2, `edge ${k} in exactly two faces`); assert.equal(v.dir, 0, `edge ${k} wound consistently`); }
  // outward: every face normal points away from the log's axis (sides) or along +-z (caps)
  let capsPlus = 0, capsMinus = 0;
  for (let t = 0; t < g.indices.length; t += 3) {
    const P = [0, 1, 2].map((e) => [0, 1, 2].map((c) => g.positions[g.indices[t + e] * 3 + c]));
    const u = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], w = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const m = [0, 1, 2].map((c) => (P[0][c] + P[1][c] + P[2][c]) / 3);
    if (Math.abs(n[2]) > 1e-9 && Math.abs(n[0]) + Math.abs(n[1]) < 1e-9) { // a cap face
      assert.ok(n[2] * m[2] > 0, "cap faces outward");
      if (m[2] > 0) capsPlus++; else capsMinus++;
    } else assert.ok(n[0] * m[0] + n[1] * m[1] > 0, "side faces outward");
  }
  assert.ok(capsPlus >= 12 && capsMinus >= 12, `both end caps drawn (${capsPlus} / ${capsMinus} faces)`);
  // stripes: both colours on the side wall and on each cap
  const cols = new Set();
  for (let v = 0; v < g.positions.length / 3; v++) cols.add([0, 1, 2].map((c) => g.colors[v * 4 + c].toFixed(2)).join(","));
  assert.ok(cols.size >= 2, "two stripe colours");
});

// ---- T136d: harder beats B and C (canal breaks, rolling biscuit logs, pillar hops, the crystal lift) ----
const jumpReach = () => { // Mikoy's jump: peak height and the distance she covers at walking speed (controller rules)
  const P = cfg.player, v0 = Math.sqrt(2 * P.gravity * P.jumpHeight), up = v0 / P.gravity, down = Math.sqrt((2 * P.jumpHeight) / (P.gravity * P.fallGravityMultiplier));
  return { height: P.jumpHeight, dist: P.walkSpeed * (up + down) };
};
// a body dropped from (x, y, z) with no input: where it ends after `secs` (or when it goes under killY)
function dropFrom(x, y, z, secs = 3) {
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: [] }), ctrl = createController(cfg), pos = { x, y, z };
  for (let k = 0; k < secs * 60; k++) {
    const out = step(ctrl, { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false }, 1 / 60, world.groundedAt(pos));
    world.move(pos, out.vx, out.vy, out.vz, 1 / 60);
    if (pos.y < stage.killY) return { ...pos, fell: true };
  }
  return { ...pos, fell: false, grounded: world.groundedAt(pos) };
}

test("T136d canal path: 3 breaks of 1.5-1.8 m where side streams cut it, wafer edges on both lips, the streams flow into the channel, a fall lands in the stream", () => {
  const st = stations(), brooks = st[7].out.flatMap((o) => o.brooks || []);
  assert.equal(brooks.length, 3, "3 breaks");
  assert.deepEqual(stage.brooks.map((b) => b.x), brooks.map((b) => b.x), "(the only brooks of the stage)");
  const reach = jumpReach();
  for (const b of brooks) {
    assert.ok(b.gap >= 1.5 && b.gap <= 1.8, `gap ${b.gap} m`);
    assert.ok(b.gap < reach.dist - 0.6, "an easy jump");
    const d = dropFrom(b.x, b.y + 0.05, b.z);
    assert.ok(d.fell, "nothing under the break: a fall goes into the stream (below killY: a heart, back to the last safe spot)");
  }
  assert.equal(plan.streams.length, 3, "a stream per break");
  const left = (b) => ({ x: -Math.cos(b.yaw), z: Math.sin(b.yaw) });
  for (const w of plan.streams) {
    const b = w.brook, n = nearestOnLine(w, b.x, b.z), a = w.pts[0], z = w.pts[w.pts.length - 1], L = left(b);
    assert.ok(n.d < 0.3 && n.hw > b.gap / 2, "it runs under its break, wider than the gap");
    assert.ok((a.x - b.x) * L.x + (a.z - b.z) * L.z > 10, "from the dunes on the left of the path");
    const c = nearestOnLine(plan.channel, z.x, z.z);
    assert.ok(c.d < c.hw, "into the floodgate channel (the same flow look: glaze water, the channel's flow rate)");
    assert.equal(w.k, plan.channel.k);
    for (const q of plan.samples) { // it crosses the path only at its own break
      if (Math.hypot(q.x - b.x, q.z - b.z) < 4.5) continue;
      const m = nearestOnLine(w, q.x, q.z);
      assert.ok(m.d > m.hw + q.hw - 0.5, `${w.name} clear of the path away from its break`);
    }
  }
  const lips = plan.items.filter((it) => it.kind === "waferLip");
  assert.equal(lips.length, 6, "wafer edges on both lips of every break");
  for (const it of lips) {
    const mk = (uv) => ({ positions: [], normals: [], colors: [], indices: [], counts: {}, part: it.kind, ...(uv ? { uvs: [], uvAt: null } : {}) });
    const o = mk(), gl = mk(true), x = mk();
    it.build(o, gl, x);
    assert.ok(o.indices.length + gl.indices.length === 0 && x.indices.length > 0, "drawn in the shadow-receiving mesh");
  }
  let lipTris = 0; for (const c of cells.values()) lipTris += c.recv.counts.waferLip || 0;
  assert.ok(lipTris >= 6 * 18, `wafer edge tris ${lipTris}`);
});

test("T136d debris lane: biscuit logs roll down the lane toward her a few seconds apart, gently; always a safe rhythm (jumpable, short, side niches)", () => {
  const R = stage.rollers, P = cfg.player, reach = jumpReach();
  assert.equal(R.length, 3, "3 logs taking turns");
  const lane = R[0];
  for (const d of R) {
    assert.equal(d.look, "biscuit");
    assert.deepEqual([d.from, d.to], [lane.from, lane.to], "one lane");
    assert.ok(d.speed >= 1 && d.speed <= 2.5, `gentle ${d.speed} m/s`);
    assert.ok(d.radius * 1.7 < reach.height - 0.5, "low enough to jump over");
  }
  assert.deepEqual(R.map((d) => d.delay), [0, 5, 10], "released 5 s apart");
  const len = Math.hypot(lane.to.x - lane.from.x, lane.to.z - lane.from.z);
  assert.ok(Math.abs(lane.rest + ROLL.warn + ROLL.pop + len / lane.speed - 15) < 0.01, "one log's loop is 15 s: the turns stay 5 s apart");
  // rolling toward her: the log goes from the lane's far end to its near end (against the walking direction along the rail)
  const t = (p) => closestOnRail(stage.rail.map((q) => [q.x, q.y, q.z]), p).t;
  assert.ok(t(lane.from) > t(lane.to) + 20, "down the lane toward her");
  // the rhythm: every 0.5 m along the lane, when a log covers that spot; each pass is short (well under 1 s) and the passes are >= 4 s apart
  const rolls = R.map((d) => createRoller(d)), dt = 1 / 60, ux = (lane.to.x - lane.from.x) / len, uz = (lane.to.z - lane.from.z) / len;
  const spots = []; for (let a = 0.5; a < len; a += 0.5) spots.push({ a, on: false, since: 0, passes: [] });
  for (let k = 0; k < 90 * 60; k++) {
    rolls.forEach((r, i) => stepRoller(r, R[i], dt, null));
    const time = k * dt;
    for (const sp of spots) {
      const on = rolls.some((r) => r.phase === "roll" && Math.abs(((r.x - lane.from.x) * ux + (r.z - lane.from.z) * uz) - sp.a) < lane.radius + P.radius * 0.7);
      if (on && !sp.on) sp.since = time;
      if (!on && sp.on) sp.passes.push([sp.since, time]);
      sp.on = on;
    }
  }
  for (const sp of spots) {
    assert.ok(sp.passes.length >= 4, `logs pass ${sp.a} m (${sp.passes.length})`);
    for (const [a, b] of sp.passes) assert.ok(b - a < 1.0, `a pass blocks a spot ${(b - a).toFixed(2)} s`);
    for (let i = 1; i < sp.passes.length; i++) assert.ok(sp.passes[i][0] - sp.passes[i - 1][1] >= 4, "never two logs close together");
  }
  // the side niches: off the lane's edge, out of every log's reach
  const niches = stage.pieces.filter((p) => p.niche);
  assert.equal(niches.length, 2, "2 side niches");
  for (const n of niches) {
    const c = n.points[n.points.length - 1], dx = c.x - lane.from.x, dz = c.z - lane.from.z, across = Math.abs(dz * ux - dx * uz);
    assert.ok(across - 0.6 > lane.length / 2 + P.radius, `a niche ${across.toFixed(2)} m to the side (logs reach ${lane.length / 2} m)`);
    const along = dx * ux + dz * uz;
    assert.ok(along > 2 && along < len - 2, "along the lane");
  }
  // the rule (main.js: a touching log costs a heart): standing in its way she is touched; walking at it and jumping as it comes she is clear
  // (as on the forest's rolling lane: a jump on the spot is too short for a log rolling at her); standing in a side niche she is never touched
  const play = (mode) => {
    const d = { ...lane, delay: 0 }, r = createRoller(d), world = createWorld({ player: P, pieces: stage.pieces, movers: [] }), ctrl = createController(cfg);
    const mid = len / 2, niche = niches[0].points[niches[0].points.length - 1], nb = niches[0].points[0];
    const pos = mode === "niche" ? { x: (niche.x * 2 + nb.x) / 3, y: lane.from.y, z: (niche.z * 2 + nb.z) / 3 } : { x: lane.from.x + ux * mid, y: lane.from.y, z: lane.from.z + uz * mid };
    let touched = false, jumped = false;
    for (let k = 0; k < 20 * 60; k++) {
      stepRoller(r, d, dt, pos);
      const along = (pos.x - r.x) * ux + (pos.z - r.z) * uz, g = world.groundedAt(pos), coming = r.phase === "roll" && along > 0;
      const walk = mode === "jump" && coming && along < 5 && !jumped; // she walks at it (against its roll) and jumps when it is 1.9 m away
      const press = mode === "jump" && g && !jumped && coming && along < 1.9;
      if (press) jumped = true;
      const out = step(ctrl, { moveX: walk || (jumped && !g) ? -ux : 0, moveY: walk || (jumped && !g) ? -uz : 0, jumpPressed: press, jumpHeld: true, sprint: false }, dt, g);
      world.move(pos, out.vx, out.vy, out.vz, dt);
      if (rollerTouches(r, d, pos, P)) touched = true;
      if (r.phase === "pop") break;
    }
    return { touched, jumped };
  };
  assert.equal(play("stand").touched, true, "standing in its way: touched (a heart, the existing rolling-lane rule)");
  const j = play("jump");
  assert.ok(j.jumped && !j.touched, "walking at it and jumping it: clear");
  assert.equal(play("niche").touched, false, "standing in a side niche: never touched");
});

test("T136d pillar hops: separate rock-candy pillars (tops >= 2.2 m across), gaps <= 1.8 m, rises <= 1.0 m; a miss lands on the catch floor one step down", () => {
  const st = stations(), out = st[13].out.find((o) => o.pieces.some((p) => p.pillar));
  const pillars = out.pieces.filter((p) => p.pillar), pit = out.pieces.find((p) => p.catch), land = out.pieces.find((p) => p.landing);
  assert.equal(pillars.length, 5);
  const start = out.rail[0], exit = { ...out.exit }, top = (p) => p.y + p.h / 2;
  const fwd = (yaw) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });
  const f0 = fwd(st[13].yaw0), f1 = fwd(exit.yaw);
  const hops = [];
  { const q = pillars[0]; hops.push({ gap: (q.x - start.x) * f0.x + (q.z - start.z) * f0.z - q.r, rise: top(q) - start.y }); }
  for (let i = 1; i < pillars.length; i++) { const a = pillars[i - 1], b = pillars[i]; hops.push({ gap: Math.hypot(b.x - a.x, b.z - a.z) - a.r - b.r, rise: top(b) - top(a) }); }
  { const q = pillars[pillars.length - 1]; hops.push({ gap: (exit.x - q.x) * f1.x + (exit.z - q.z) * f1.z - q.r, rise: exit.y - top(q) }); }
  for (const p of pillars) assert.ok(2 * p.r >= 2.2, `pillar top ${(2 * p.r).toFixed(1)} m across`);
  for (const h of hops) { assert.ok(h.gap > 0.5 && h.gap <= 1.8 + 1e-6, `gap ${h.gap.toFixed(2)} m`); assert.ok(h.rise > 0 && h.rise <= 1.0, `rise ${h.rise.toFixed(2)} m`); }
  console.log(`# S1 pillar hops: ${hops.map((h) => `${h.gap.toFixed(2)} / +${h.rise.toFixed(2)}`).join(", ")}`);
  assert.ok(land && Math.abs(top(land) - exit.y) < 1e-6, "the last hop lands on the next ledge's block");
  // the catch floor: under every gap, one step under the shelf; pillar 1 is the way back up (<= 1.0 m)
  const pitY = pit.elev[0];
  assert.ok(pit.elev.every((y) => Math.abs(y - pitY) < 1e-6) && Math.abs(start.y - pitY - 0.6) < 1e-6, "0.6 m under the shelf");
  assert.ok(top(pillars[0]) - pitY <= 1.0, "pillar 1 is a step up from the catch floor");
  for (let i = 1; i < pillars.length; i++) {
    const a = pillars[i - 1], b = pillars[i], dir = { x: (b.x - a.x), z: (b.z - a.z) }, L = Math.hypot(dir.x, dir.z);
    const g = { x: a.x + (dir.x / L) * (a.r + (L - a.r - b.r) / 2), z: a.z + (dir.z / L) * (a.r + (L - a.r - b.r) / 2) };
    const d = dropFrom(g.x, top(a) + 0.3, g.z);
    assert.ok(!d.fell && d.grounded && Math.abs(d.y - pitY) < 0.01, `a miss between pillars ${i} and ${i + 1} lands on the catch floor (${d.y.toFixed(2)})`);
  }
  const back = dropFrom(start.x + f0.x * 0.8, start.y + 0.3, start.z + f0.z * 0.8);
  assert.ok(!back.fell && Math.abs(back.y - pitY) < 0.01, "a miss at the first hop too");
});

test("T136d crystal lift: about 3 m up and down slowly between the lower and the upper ledge, looping; the hop on and off <= 1.2 m at the right moment", () => {
  const lifts = stage.movers.filter((m) => m.elevator);
  assert.equal(lifts.length, 1);
  const m = lifts[0], travel = m.to.y - m.from.y;
  assert.equal(m.look, "crystalLift");
  assert.ok(Math.abs(m.to.x - m.from.x) < 1e-9 && Math.abs(m.to.z - m.from.z) < 1e-9 && travel >= 3 && travel <= 4, `straight up ${travel.toFixed(2)} m`);
  const v = travel / (m.period / 2 - m.pause);
  assert.ok(v <= 1.1, `slow: ${v.toFixed(2)} m/s`);
  assert.ok(m.pause >= 1.2, "waits at both stops");
  // loops forever: the same place a period later, at the bottom and at the top once in every period
  for (let c = 0; c < 5; c++) {
    let lo = false, hi = false;
    for (let t = c * m.period; t < (c + 1) * m.period; t += 0.05) { const k = platformProgress(m, t); lo ||= k === 0; hi ||= k === 1; assert.ok(Math.abs(platformAt(m, t).y - platformAt(m, t + m.period).y) < 1e-9); }
    assert.ok(lo && hi, `cycle ${c}: down and up`);
  }
  const world = createWorld({ player: cfg.player, pieces: solidPieces(), movers: [] });
  const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), at = (al) => ({ x: m.from.x + fx * al, z: m.from.z + fz * al });
  const low = m.from.y - m.h;
  const g0 = at(-m.d / 2 - 0.3);
  assert.ok(Math.abs(world.groundHeight(g0.x, g0.z, low + 1) - low) < 1e-6, "the lower ledge right before it");
  const onHop = Math.hypot(0, m.from.y - low); // at the bottom it rests on the lower floor: a step up, no gap
  let upper = null; // the upper ledge's start (first ground at the top height past the lift)
  for (let al = m.d / 2; al < m.d / 2 + 3; al += 0.01) { const p = at(al); if (Math.abs(world.groundHeight(p.x, p.z, m.to.y + 0.5) - m.to.y) < 1e-6) { upper = al; break; } }
  assert.ok(upper !== null, "the upper ledge past it");
  const offHop = upper - m.d / 2; // at the top: level, across the gap
  assert.ok(onHop <= 1.2 && m.from.y - low <= 1.0 && offHop <= 1.2, `hop on ${onHop.toFixed(2)} m (a step up), hop off ${offHop.toFixed(2)} m`);
  const gp = at(m.d / 2 + offHop / 2);
  assert.ok(Math.abs(world.groundHeight(gp.x, gp.z, m.to.y + 1) - low) < 1e-6, "a missed hop off lands on the lower floor (not out of the level)");
  // she rides it up in the real collision world: on at the bottom, carried to the top, still standing on it
  const W2 = createWorld({ player: cfg.player, pieces: solidPieces(), movers: [m] }), ctrl = createController(cfg);
  let t = -m.phase; const pos = { x: m.from.x, y: m.from.y, z: m.from.z };
  for (let k = 0; k < Math.round((m.period / 2) * 60); k++, t += 1 / 60) {
    W2.update(t, pos);
    const out = step(ctrl, { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false }, 1 / 60, W2.groundedAt(pos));
    W2.move(pos, out.vx, out.vy, out.vz, 1 / 60);
  }
  assert.ok(Math.abs(pos.y - m.to.y) < 0.02 && W2.onMover(pos), `carried to the top (${pos.y.toFixed(2)} of ${m.to.y})`);
});

test("T136d look: the crystal lift slab stays inside its footprint (top flat at 0), one shared glowing lift material with the light plugin; biscuit logs", async () => {
  await loadMikoyEnv();
  const { crystalLiftData, candyLogData, flipWinding } = await import("../src/actors/hazards.js");
  const m = stage.movers.find((q) => q.elevator), g = crystalLiftData(m.w, m.d, m.h);
  let maxY = -Infinity;
  for (let i = 0; i < g.positions.length; i += 3) {
    assert.ok(Math.abs(g.positions[i]) <= m.w / 2 + 1e-9 && Math.abs(g.positions[i + 2]) <= m.d / 2 + 1e-9, "inside the collision footprint");
    maxY = Math.max(maxY, g.positions[i + 1]);
  }
  assert.ok(maxY <= 0.005, "nothing stands above the walking surface (the inlay sits 4 mm on it)");
  // drawn from outside: every face stored like kit.js / trail.js faces ((b - a) x (c - a) into the solid; Babylon draws that side from outside),
  // the normals outward. The slab is convex round (0, -h / 2, 0); the biscuit log round its axis (sides) or along it (caps).
  const facing = (geo, out) => {
    let into = 0, nOut = 0;
    for (let t = 0; t < geo.indices.length; t += 3) {
      const P = [0, 1, 2].map((e) => [0, 1, 2].map((c) => geo.positions[geo.indices[t + e] * 3 + c]));
      const u = [0, 1, 2].map((i) => P[1][i] - P[0][i]), w = [0, 1, 2].map((i) => P[2][i] - P[0][i]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], o = out([0, 1, 2].map((c) => (P[0][c] + P[1][c] + P[2][c]) / 3));
      if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) into++;
      const vn = [0, 1, 2].map((c) => geo.normals[geo.indices[t] * 3 + c]);
      if (vn[0] * o[0] + vn[1] * o[1] + vn[2] * o[2] > 0) nOut++;
    }
    return { into, nOut, n: geo.indices.length / 3 };
  };
  const lf = facing(g, (c) => [c[0], c[1] + m.h / 2, c[2]]);
  assert.ok(lf.into === lf.n && lf.nOut === lf.n, `the lift slab is drawn from outside (${lf.into} / ${lf.nOut} of ${lf.n})`);
  const R = stage.rollers[0], log = flipWinding(candyLogData(R.radius, R.length, "#D9A45B", "#F3D9A8"));
  const bf = facing(log, (c) => (Math.abs(c[2]) > R.length / 2 - 1e-6 ? [0, 0, c[2]] : [c[0], c[1], 0]));
  assert.ok(bf.into === bf.n && bf.nOut === bf.n, `the biscuit log is drawn from outside, closed with both caps (${bf.into} / ${bf.nOut} of ${bf.n})`);
  const src = readFileSync(new URL("../src/actors/hazards.js", import.meta.url), "utf8");
  assert.ok(/liftMat = new StandardMaterial\("crystal-lift-mat", scene\)/.test(src) && /seeThrough\(liftMat\)/.test(src), "one material, the light plugin at creation");
  assert.ok(!/\.clone\(/.test(src), "no clone");
  assert.ok(/def\.look === "biscuit"/.test(src) && /flipWinding\(candyLogData\(def\.radius, def\.length, BISCUIT\.band, BISCUIT\.cream\)\)/.test(src), "the biscuit log look: a closed roll (candyLogData)");
  const kinds = new Set(plan.items.map((it) => it.kind));
  for (const k of ["waferLip", "pillar", "liftShaft"]) assert.ok(kinds.has(k), `has ${k}`);
  let pillarTris = 0; for (const c of cells.values()) pillarTris += c.recv.counts.pillar || 0;
  assert.ok(pillarTris > 0, "the pillar tops' sugar rims receive her shadow");
});

// ---- T137b: a hop that needs a jump cannot be walked across (the harness: team/reports/T137b-shots/tools/walkoff.mjs) ----
function walkKit(world, cfg) {
  const topOf = (o, t) => (o.from ? platformAt(o, t).y : o.y + o.h / 2);
  const cen = (o, t) => (o.from ? platformAt(o, t) : { x: o.x, z: o.z });
  const inside = (o, x, z, t) => {
    if (o.type === "disc") return Math.hypot(x - o.x, z - o.z) <= o.r + 1e-6;
    const c = o.from ? platformAt(o, t) : o, yaw = o.yaw || 0, dx = x - c.x, dz = z - c.z;
    return Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) <= o.w / 2 + 1e-6 && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) <= o.d / 2 + 1e-6;
  };
  // mode "walk" | "sprint" (never jumps) | "jump" (walks, jumps when she is `jumpAt` m before A's edge). { landed } = standing on B afterwards.
  function run(A, B, t0, mode, jumpAt = 0.3) {
    world.update(t0, null); // every mover to t0 before she is placed
    const ca = cen(A, t0), cb = cen(B, t0);
    let dx = cb.x - ca.x, dz = cb.z - ca.z; const L = Math.hypot(dx, dz); dx /= L; dz /= L;
    let edge = 0; while (inside(A, ca.x + dx * (edge + 0.02), ca.z + dz * (edge + 0.02), t0)) edge += 0.02;
    const s0 = Math.max(0, edge - 0.5);
    const pos = { x: ca.x + dx * s0, y: topOf(A, t0) + 0.001, z: ca.z + dz * s0 };
    const ctrl = createController(cfg), low = Math.min(topOf(A, t0), topOf(B, t0)) - 2.5;
    let t = t0, jumped = false;
    for (let i = 0; i < 60 * 3 && pos.y > low; i++) {
      world.update(t, pos);
      const gr = world.groundedAt(pos);
      let jp = false;
      if (mode === "jump" && !jumped && gr) { const c = cen(A, t); if ((pos.x - c.x) * dx + (pos.z - c.z) * dz >= edge - jumpAt) { jp = true; jumped = true; } }
      const out = step(ctrl, { moveX: dx, moveY: dz, jumpPressed: jp, jumpHeld: true, sprint: mode === "sprint" }, 1 / 60, gr);
      world.move(pos, out.vx, out.vy, out.vz, 1 / 60);
      t += 1 / 60;
      if (world.groundedAt(pos) && inside(B, pos.x, pos.z, t) && Math.abs(pos.y - topOf(B, t)) < 0.1) return { landed: true, jumped };
    }
    return { landed: false, jumped };
  }
  return { run, topOf };
}

const endPad = (rb, i) => { // a path end as a 2 m box on the path
  const j = i ? i - 1 : 1, a = rb.points[i], b = rb.points[j], L = Math.hypot(a.x - b.x, a.z - b.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
  return { type: "obox", x: a.x + tx, z: a.z + tz, y: rb.elev[i] - 0.5, h: 1, w: rb.width, d: 2, yaw: Math.atan2(tx, tz) };
};
const discGap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;

test("T137b S1: the stepping stones, the canal breaks and the pillar hops cannot be walked or sprinted across; a jump at a walk lands", () => {
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: stage.movers });
  const K = walkKit(world, cfg);
  const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const along = (o) => closestOnRail(RAIL, o).t;
  const ribbons = stage.pieces.filter((p) => p.type === "ribbon" && !p.side && !p.catch && !p.liftLow);
  const pairs = [];
  // the macaron stepping stones: the soggy raft -> stone 1 -> ... -> stone 4 -> the far bank (the path's next ribbon)
  const stones = stage.pieces.filter((p) => p.type === "disc" && p.stone && p.r < 2).sort((a, b) => along(a) - along(b));
  assert.equal(stones.length, 4);
  const soggy = stage.movers.find((m) => m.soggy);
  const bank = ribbons.map((rb) => ({ rb, d: Math.hypot(rb.points[0].x - stones[3].x, rb.points[0].z - stones[3].z) })).sort((u, v) => u.d - v.d)[0].rb;
  pairs.push([soggy, stones[0], "soggy raft -> stone 1", 0.6 + 0.35], ...[1, 2, 3].map((k) => [stones[k - 1], stones[k], `stone ${k} -> ${k + 1}`, 0.7]), [stones[3], endPad(bank, 0), "stone 4 -> far bank", 0.35]);
  // the canal breaks: a path end -> the next path piece 1.0 .. 2.0 m on
  const breaks = [];
  for (const r of ribbons) if (r.openEnd) for (const q of ribbons) if (q !== r && q.openStart) { const g = Math.hypot(q.points[0].x - r.points[r.points.length - 1].x, q.points[0].z - r.points[r.points.length - 1].z); if (g > 1.0 && g < 2.2) breaks.push([r, q]); }
  assert.equal(breaks.length, 3, "3 canal breaks");
  breaks.forEach(([r, q], k) => pairs.push([endPad(r, r.points.length - 1), endPad(q, 0), `canal break ${k + 1}`, 0]));
  // the pillar hops: the shelf (pit face) -> pillar 1 ... pillar 5 -> the landing block
  const pillars = stage.pieces.filter((p) => p.pillar).sort((a, b) => along(a) - along(b));
  const pit = stage.pieces.find((p) => p.pitFace), landing = stage.pieces.find((p) => p.landing);
  assert.equal(pillars.length, 5);
  [pit, ...pillars, landing].slice(0, -1).forEach((a, k, all) => pairs.push([a, [...pillars, landing][k], `pillar hop ${k + 1}`, 0.7]));
  // geometry: the stones' real gaps (drawn gap - both catches) are >= 1.0 m
  assert.ok(discGap(stones[0], stones[1]) - 0.24 >= 1.0 - 1e-6, "stone gaps (T137c: tight discs catch 0.12 m each)");
  const STEP = 0.5;
  for (const [a, b, name] of pairs) {
    const moving = !!(a.from || b.from);
    for (let t = 0; t < (moving ? 6 : STEP); t += STEP) {
      assert.ok(!K.run(a, b, t, "walk").landed, `${name}: a walk crossed`);
      assert.ok(!K.run(a, b, t, "sprint").landed, `${name}: a sprint crossed`);
    }
    let canJump = false;
    for (let t = 0; t < (moving ? 6 : STEP); t += STEP) for (const ja of [0.3, 0.0]) if (!canJump && K.run(a, b, t, "jump", ja).landed) canJump = true;
    assert.ok(canJump, `${name}: no walking jump lands`);
  }
  assert.ok(pairs.length >= 14, `${pairs.length} hops`);
});
