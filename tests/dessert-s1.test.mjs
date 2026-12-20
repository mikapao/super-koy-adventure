// T136: Spoke 1 Caramel Riverbank (public/stages/candy-s1.json, the look in src/world/dessert/riverbank.js + spokeDecor.js).
//   - the path follows the approved spoke map (team/plans/dessert-spoke-maps.html SPOKES[0]): station lengths (+-10 %), turns, heights, the
//     total, CP1 after the far bank, the key 8 m before the end; every step <= 1.0 m, every gap <= 1.8 m (rafts docked at their ends);
//   - a bot walks from the spawn to the end gate in the real collision world (rafts included), past CP1 and the key, with no fall;
//   - the look: decor cells stay inside the triangle budget, no NaN, palette colours from biome row 2, the river crosses the path once.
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
import { platformAt, platformProgress } from "../src/logic/movers.js";
import { gatePieces, nearGate } from "../src/logic/gate.js";
import { keySpot, touchesKey } from "../src/logic/dessertKeys.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const json = read("../public/stages/candy-s1.json");
const stage = assembleStage(json);
const DEG = Math.PI / 180;

// The map (SPOKES[0].segs): [length m, turn deg (+ = left), rise m]
const MAP = [[30, 0, 0], [50, 25, 0], [12, 0, -0.6], [36, 0, 0], [14, -20, 0], [12, 0, 0.6], [40, -30, 0], [30, 0, 1.0], [40, 40, 0], [10, 90, 0],
  [24, 0, 2.4], [16, -60, 1.2], [24, 0, 3.0], [16, 70, 0.6], [20, 0, 2.4], [18, 0, 0]];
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

test("S1 file: spoke 1 of Dessert Town, the riverbank look, no enemies, a quick respawn from the river, key 1, back to gate S1", () => {
  assert.equal(json.id, "candy-s1");
  assert.equal(json.name, "Caramel Riverbank");
  assert.equal(json.theme, "dessert");
  assert.equal(json.spokeLook, "riverbank");
  assert.equal(json.enemyDensity, 0);
  assert.equal(stage.enemies.length, 0);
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
  assert.ok(st[4].types.filter((t) => t === "movingPlatform").length === 2, "2 rafts");
  assert.ok(st[5].types.includes("steppingStones"), "stepping stones");
  for (const n of [11, 13, 15]) assert.ok(st[n].out.some((o) => o.pieces.some((p) => p.stair)), `station ${n}: ledges`);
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
  assert.equal(stage.checkpoints.length, 1, "one checkpoint");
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

test("S1 path: every step is at most 1.0 m; every slope is gentle", () => {
  // the ledge blocks: each one at most 1.0 m above the floor before it
  const stairs = stage.pieces.filter((p) => p.stair);
  assert.ok(stairs.length >= 15, `${stairs.length} ledge blocks`);
  let worst = 0;
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: [] });
  for (let i = 0; i < stage.rail.length - 1; i++) {
    const a = stage.rail[i], b = stage.rail[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    let prev = null;
    for (let k = 0; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n, z = a.z + ((b.z - a.z) * k) / n;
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

test("S1 path: every gap is at most 1.8 m; the rafts touch the jetty at one end and the far side at the other", () => {
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: [] });
  const movers = stage.movers;
  assert.equal(movers.length, 2, "2 rafts");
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
      const g = world.groundHeight(x, z, y + 1.2);
      if (g === -Infinity && !underMover(x, z)) { run += Math.hypot(b.x - a.x, b.z - a.z) / n; worst = Math.max(worst, run); } else run = 0;
    }
  }
  assert.ok(worst <= 1.8, `widest gap along the path ${worst.toFixed(2)} m`);
  assert.ok(worst >= 0.8, `the stepping-stone gaps are there (1.2 m edge to edge; less along the centre line): widest ${worst.toFixed(2)} m`);
  // each raft at `from` reaches back to its near dock, at `to` on to its far dock (the gap between is 0)
  for (const m of movers) {
    const fwd = { x: (m.to.x - m.from.x), z: (m.to.z - m.from.z) }, L = Math.hypot(fwd.x, fwd.z);
    const u = { x: fwd.x / L, z: fwd.z / L };
    const back = { x: m.from.x - u.x * (m.d / 2 + 0.15), z: m.from.z - u.z * (m.d / 2 + 0.15) };
    const ahead = { x: m.to.x + u.x * (m.d / 2 + 0.15), z: m.to.z + u.z * (m.d / 2 + 0.15) };
    assert.ok(Math.abs(world.groundHeight(back.x, back.z, m.from.y + 1) - m.from.y) < 0.01, "near dock right behind the raft at its start");
    assert.ok(Math.abs(world.groundHeight(ahead.x, ahead.z, m.to.y + 1) - m.to.y) < 0.01, "far dock right ahead of the raft at its end");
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
  const nook = stage.pieces.find((p) => p.type === "ribbon" && p.side);
  assert.ok(stage.gems.some((g) => Math.hypot(g.x - (nook.points[0].x + nook.points[1].x) / 2, g.z - (nook.points[0].z + nook.points[1].z) / 2) < 0.5), "a drop in the side nook");
});

// ---- the bot: the forest stage-run rules (tests/stages/forest-v2-bots.mjs) plus the stone gate's slabs ----
function runBot() {
  const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const cum = [0];
  for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
  const RAIL_LEN = cum[cum.length - 1];
  const movers = stage.movers;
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
  let simT = 0, outcome = "timeout", note = "", cp = null, key = null, rides = 0, wasOn = false, bestT = -Infinity, bestAt = 0, jumps = 0;
  while (simT < 900) {
    world.update(simT, pos);
    const grounded = world.groundedAt(pos);
    const nearEnd = closestOnRail(RAIL, pos).t > RAIL_LEN - 9;
    const aim = nearEnd ? front : railAhead(pos, 1.2);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    const ahead = world.groundHeight(pos.x + dx * 0.4, pos.z + dz * 0.4, pos.y + 1);
    const hazard = ahead === -Infinity || ahead < pos.y - 0.3 || ahead > pos.y + 0.12;
    const gapAhead = ahead === -Infinity, onPlatform = world.onMover(pos);
    if (onPlatform && !wasOn) rides++;
    wasOn = onPlatform;
    const farX = pos.x + dx * 1.5, farZ = pos.z + dz * 1.5;
    const platformNear = movers.some((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - farX, p.z - farZ) < 6; });
    const wait = grounded && !onPlatform && gapAhead && platformNear;
    const ridden = movers.find((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - pos.x, p.z - pos.z) < 3.2; });
    const parkedFar = !!ridden && platformProgress(ridden, simT) >= 0.999;
    const staticAhead = [0.3, 0.6, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5].some((d) => { // the biscuit rafts are 6 m long
      const gx = pos.x + dx * d, gz = pos.z + dz * d, g = world.groundHeight(gx, gz, pos.y + 1);
      return g !== -Infinity && Math.abs(g - pos.y) <= 0.05 && !world.onMover({ x: gx, y: g, z: gz });
    });
    const hold = wait || (onPlatform && !(parkedFar && staticAhead));
    const arrived = nearEnd && Math.hypot(front.x - pos.x, front.z - pos.z) < 0.4;
    input.moveX = hold || arrived ? 0 : dx; input.moveY = hold || arrived ? 0 : dz;
    input.jumpPressed = grounded && hazard && !hold && !(onPlatform && gapAhead);
    if (input.jumpPressed) jumps++;
    loop.frame(1 / 60, input, (inp, dt) => {
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: false }, dt, world.groundedAt(pos));
      world.move(pos, out.vx, out.vy, out.vz, dt);
    });
    simT += 1 / 60;
    if (pos.y < stage.killY) { outcome = "fell"; note = `fell at (${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)})`; break; }
    const c = stage.checkpoints[0];
    if (cp === null && Math.hypot(pos.x - c.x, pos.z - c.z) < 3 && Math.abs(pos.y - c.y) < 2) cp = simT;
    if (key === null && touchesKey(spot, pos, cfg.player.radius)) key = simT;
    const near = closestOnRail(RAIL, pos);
    if (near.t > bestT + 0.5) { bestT = near.t; bestAt = simT; }
    if (simT - bestAt > 10) { outcome = "stuck"; note = `stuck at (${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}), rail ${bestT.toFixed(1)} of ${RAIL_LEN.toFixed(1)} m`; break; }
    if (nearGate(pos, stage.goal) && grounded) { outcome = "gate"; break; }
  }
  return { outcome, note, simT, cp, key, rides, jumps };
}

test("S1 bot: spawn -> raft crossing -> CP1 -> floodgate -> grotto climb -> key -> end gate, no fall (real collision world, rafts moving)", () => {
  const r = runBot();
  console.log(`# S1 bot: ${r.outcome} in ${r.simT.toFixed(1)} s, rafts ridden ${r.rides}, jumps ${r.jumps}, CP1 at ${r.cp && r.cp.toFixed(1)} s, key at ${r.key && r.key.toFixed(1)} s ${r.note}`);
  assert.equal(r.outcome, "gate", r.note);
  assert.ok(r.rides >= 2, "rode both rafts");
  assert.ok(r.cp !== null && r.key !== null && r.cp < r.key, "CP1, then the key");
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
    for (const g of [c.opaque, c.glaze]) {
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
      if (Math.hypot(Math.max(0, Math.abs(cx - p.x) - RB.cell / 2), Math.max(0, Math.abs(cz - p.z) - RB.cell / 2)) <= BUILD_R) { n += c.tris; m += (c.opaque.indices.length ? 1 : 0) + (c.glaze.indices.length ? 1 : 0); }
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
  for (const c of cells.values()) for (const g of [c.opaque, c.glaze]) {
    for (let v = 0; v < g.positions.length / 3; v++) {
      const h = hexOf(g, v);
      if (!allowed.has(h)) assert.fail(`colour ${h} is not in the biome palette`);
    }
  }
  // the row-2 parts, re-built one item at a time so each item's colours are known
  for (const it of plan.items) {
    if (!["water", "curb", "log", "jetty", "dam"].includes(it.kind)) continue;
    const g = { positions: [], normals: [], colors: [], indices: [], counts: {}, part: it.kind }, gl = { ...g, positions: [], normals: [], colors: [], indices: [], uvs: [], uvAt: null };
    it.build(g, gl);
    for (const q of [g, gl]) for (let v = 0; v < q.positions.length / 3; v++) (byPart[it.kind] = byPart[it.kind] || new Set()).add(hexOf(q, v));
  }
  for (const [k, set] of Object.entries(byPart)) for (const h of set) assert.ok(ROW2.includes(h), `${k}: ${h} is a biome row-2 colour`);
  assert.ok(byPart.water && byPart.curb && byPart.log && byPart.jetty, "river, curbs, logs and jetty faces are drawn");
});

test("S1 look: the river crosses the path once, between the jetty and the landing (about 30 m wide there); the channel runs under the stones", () => {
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
  assert.ok(width > 24 && width < 34, `the crossing is ${width.toFixed(1)} m of water`);
  const m = stage.movers;
  for (const d of m) { const n = nearestOnLine(plan.river, (d.from.x + d.to.x) / 2, (d.from.z + d.to.z) / 2); assert.ok(n.d < n.hw, "each raft floats on the river"); }
  for (const p of stage.pieces.filter((q) => q.type === "disc")) { const n = nearestOnLine(plan.channel, p.x, p.z); assert.ok(n.d < n.hw + 0.5, "each stepping stone stands in the channel"); }
  assert.ok(plan.river.pts[0].s === 0 && plan.river.pts[plan.river.pts.length - 1].s > 380, "the river runs on out of sight both ways");
  for (const q of plan.samples) { // the water never runs over the path anywhere else (allow the crossing span itself)
    const d = closestOnRail(stage.rail.map((p) => [p.x, p.y, p.z]), q).t;
    if (d > cum[a] - 6 && d < cum[b] + 20) continue;
    for (const w of plan.waters) { const n = nearestOnLine(w, q.x, q.z); assert.ok(n.d > n.hw + q.hw - 0.5 || (w === plan.channel && d < cum[b] + 40), `${w.name} clear of the path at ${d.toFixed(0)} m`); }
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
  assert.ok(bits.length > 300, `${bits.length} floor-bit groups`);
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
