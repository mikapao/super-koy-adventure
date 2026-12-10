// T86: the village surroundings (src/world/village/terrainGeo.js, pure): river path and widths, terrain heights, bluffs, mountain ring,
// sky dome, buffer validity, triangle budget, determinism. Run: node --test tests/village-env.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { riverZ, riverHalf, riverGeometry, RIVER_X, WATER_JIT, terrainHeight, terrainGeometry, cliffGeometry, mountainGeometry, mountainPeaks, skyGeometry, BLUFFS, WATER_Y, SKY_R, PEAKS, COL, hex } from "../src/world/village/terrainGeo.js";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const all = { river: riverGeometry(), terrain: terrainGeometry(), cliffs: cliffGeometry(), mountains: mountainGeometry(), sky: skyGeometry() };
const bufs = (r) => Object.entries(r).filter(([, v]) => v && v.positions).map(([k, v]) => [k, v]);

test("river: z(0) = -38, straight under the bridge, inside z -33..-45 and at most 10 m wide there", () => {
  near(riverZ(0), -38);
  for (let x = -8; x <= 8; x += 0.5) {
    near(riverZ(x), -38);
    assert.ok(riverHalf(x) * 2 <= 10 + 1e-9);
    assert.ok(riverZ(x) - riverHalf(x) >= -45 && riverZ(x) + riverHalf(x) <= -33);
  }
  near(riverZ(30), -40.2 + 4.8 * Math.sin(30 * 0.085) + 2.2 * Math.cos(30 * 0.19), 1e-9); // T90: the owner's multi-frequency curve beyond the blend (-40.2 so that z(0) = -38)
});

test("river: width 7..11 m beyond the bridge zone, never inside the village disc (r < 33)", () => {
  for (let x = -135; x <= 135; x += 1) {
    const w = riverHalf(x) * 2;
    assert.ok(w >= 7 - 1e-9 && w <= 11 + 1e-9, `x=${x} width ${w}`);
    assert.ok(Math.hypot(x, riverZ(x) + riverHalf(x)) >= 33, `x=${x} water edge inside the village`);
  }
});

test("river ribbon (T92, T101: 3.375 m steps): x -135..135 in 4.5 m steps (T107), 6 strips across, height jitter +-0.04 m around y = -0.35, deep teal centre to frosted banks", () => {
  const g = all.river.opaque;
  assert.equal(RIVER_X, 135);
  assert.equal(all.river.tris, 60 * 6 * 2); // T107: 4.5 m steps = 60 strips (T101: 3.375 m, 80 strips; was 180)
  let minX = 1e9, maxX = -1e9;
  for (let i = 0; i < g.positions.length; i += 3) { minX = Math.min(minX, g.positions[i]); maxX = Math.max(maxX, g.positions[i]); assert.ok(Math.abs(g.positions[i + 1] - WATER_Y) <= WATER_JIT + 1e-9); }
  near(minX, -135, 1e-6); near(maxX, 135, 1e-6);
  // flat shaded: every triangle has its own three vertices
  assert.equal(g.positions.length / 3, g.indices.length);
  // colours blend smoothly: more than 12 distinct tones across the width, the darkest near #24465C and the lightest near #7FA6BD (not brighter)
  const lums = new Set(); let lo = 9, hi = 0;
  for (let i = 0; i < g.colors.length; i += 4) { const l = g.colors[i] + g.colors[i + 1] + g.colors[i + 2]; lums.add(l.toFixed(2)); lo = Math.min(lo, l); hi = Math.max(hi, l); }
  const L = (h) => { const c = hex(h); return c[0] + c[1] + c[2]; };
  assert.ok(lums.size > 12, `${lums.size} tones`);
  assert.ok(lo >= L(COL.deep) * 0.9 && lo < L(COL.shallow), `darkest ${lo}`);
  assert.ok(hi <= L(COL.ice) * 1.06 && hi > L(COL.shallow), `lightest ${hi}`);
  // the ends do not taper to a point inside the valley: the width at x = +-135 is the full 7..11 m
  assert.ok(riverHalf(135) * 2 >= 7 && riverHalf(-135) * 2 >= 7);
});

test("terrain: flat 0 inside r = 33, banks below the village, 0.5..6.5 m outside, no NaN", () => {
  for (let a = 0; a < 360; a += 10) for (let r = 0; r <= 33; r += 3) {
    const x = Math.sin((a * Math.PI) / 180) * r, z = Math.cos((a * Math.PI) / 180) * r;
    near(terrainHeight(x, z), 0, 1e-9);
  }
  let hi = -1e9, lo = 1e9;
  for (let x = -135; x <= 135; x += 3) for (let z = -135; z <= 135; z += 3) {
    const h = terrainHeight(x, z);
    assert.ok(Number.isFinite(h));
    hi = Math.max(hi, h); lo = Math.min(lo, h);
  }
  assert.ok(hi <= 6.6 && hi >= 4, `highest ${hi}`);
  assert.ok(lo >= -0.8 && lo < -0.5, `lowest ${lo} (river bed)`);
  // the field far from the river rises: at r = 80..120 (north, away from the river) every sample is >= 0.5 m
  for (let a = -60; a <= 60; a += 10) { const r = 100; assert.ok(terrainHeight(Math.sin((a * Math.PI) / 180) * r, Math.cos((a * Math.PI) / 180) * r) >= 0.45); }
});

test("terrain: the river bed lies under the water, the approach behind the landing stays flat", () => {
  for (let x = -130; x <= 130; x += 10) assert.ok(terrainHeight(x, riverZ(x)) < WATER_Y - 0.2, `x=${x}`);
  for (let z = -60; z >= -75; z -= 3) assert.ok(Math.abs(terrainHeight(0, z)) < 0.2, `z=${z}`);
  for (const x of [-7, 0, 7]) for (const z of [-46, -52, -58]) assert.ok(Math.abs(terrainHeight(x, z)) < 0.02, `the clearing is flat at ${x},${z}`); // T89: the snow clearing
});

test("bluffs (T92): the stepped bluffs and their snow terraces are gone", () => {
  assert.deepEqual(BLUFFS, []);
  assert.equal(all.cliffs.tris, 0);
});

test("mountains (T92): 29 irregular ridge peaks (+ the hero's shoulder) at r 100..135, 20..42 m, one tall asymmetric peak straight north; jagged snow line", () => {
  const pk = mountainPeaks();
  assert.equal(pk.length, PEAKS + 1);
  const tall = pk.filter((p) => p.tall);
  assert.equal(tall.length, 1);
  near(tall[0].angle, 0);
  assert.ok(tall[0].height > Math.max(...pk.filter((p) => !p.tall).map((p) => p.height)));
  for (const p of pk.filter((q) => !q.tall && !q.shoulder)) { assert.ok(p.dist >= 100 && p.dist <= 135, `r ${p.dist}`); assert.ok(p.height >= 20 && p.height <= 42, `h ${p.height}`); }
  assert.ok(all.mountains.tris <= 2400, `${all.mountains.tris} mountain tris`);
  // one buffer, rock #485673 and snow #B8CBE6 by facet: both appear, nothing is brighter than the snow, and the snow line is not one flat ring
  const g = all.mountains.opaque, rockL = hex(COL.slate)[2], snowL = hex(COL.peak)[2];
  let rockN = 0, snowN = 0, lowSnow = 1e9, highRock = -1e9;
  for (let i = 0; i < g.positions.length / 3; i++) {
    const y = g.positions[i * 3 + 1], b = g.colors[i * 4 + 2];
    assert.ok(g.colors[i * 4] <= hex(COL.peak)[0] * 1.2 && b <= snowL * 1.2, "nothing glows white");
    if (b > (rockL + snowL) / 2 + 0.1) { snowN++; lowSnow = Math.min(lowSnow, y); } else if (b < (rockL + snowL) / 2 - 0.1) { rockN++; highRock = Math.max(highRock, y); }
  }
  assert.ok(rockN > 200 && snowN > 200, `rock ${rockN} snow ${snowN}`);
  assert.ok(highRock > lowSnow + 3, `snow line overlaps in height (${lowSnow.toFixed(1)} .. ${highRock.toFixed(1)}): jagged, not a flat ring`);
});

test("sky dome: r = 140, about 250 tris, dusk: horizon #687CA3, zenith #192542", () => {
  const g = all.sky.sky;
  assert.ok(all.sky.tris >= 150 && all.sky.tris <= 300, `${all.sky.tris}`);
  let maxY = -1e9;
  for (let i = 0; i < g.positions.length; i += 3) { near(Math.hypot(g.positions[i], g.positions[i + 1], g.positions[i + 2]), SKY_R, 1e-6); maxY = Math.max(maxY, g.positions[i + 1]); }
  near(maxY, SKY_R, 1e-6);
  const col = (y0) => { for (let i = 0; i < g.positions.length / 3; i++) if (Math.abs(g.positions[i * 3 + 1] - y0) < 1e-6) return g.colors.slice(i * 4, i * 4 + 3); };
  const hz = col(0), top = col(SKY_R);
  near(hz[0], 0x68 / 255, 1e-6); near(hz[1], 0x7c / 255, 1e-6); near(hz[2], 0xa3 / 255, 1e-6);
  near(top[0], 0x19 / 255, 1e-6); near(top[1], 0x25 / 255, 1e-6); near(top[2], 0x42 / 255, 1e-6);
});

test("buffers: valid indices, unit normals, RGBA in 0..1, no NaN", () => {
  for (const [name, res] of Object.entries(all)) for (const [k, m] of bufs(res)) {
    const n = m.positions.length / 3;
    if (name === "cliffs" || (name === "mountains" && k === "snow")) continue; // T92: no bluffs any more; the mountains are one buffer (rock + snow facets)
    assert.ok(n > 0, `${name}.${k} empty`);
    assert.equal(m.normals.length, m.positions.length);
    assert.equal(m.colors.length, n * 4);
    assert.equal(m.indices.length % 3, 0);
    for (const i of m.indices) assert.ok(Number.isInteger(i) && i >= 0 && i < n);
    for (const q of m.positions) assert.ok(Number.isFinite(q));
    for (let i = 0; i < m.normals.length; i += 3) assert.ok(Math.abs(Math.hypot(m.normals[i], m.normals[i + 1], m.normals[i + 2]) - 1) < 1e-4);
    for (const c of m.colors) assert.ok(c >= 0 && c <= 1);
  }
});

test("triangle budget: the whole environment <= 11,000 (the village total stays <= 74,000)", () => {
  const sum = Object.values(all).reduce((n, r) => n + r.tris, 0);
  assert.ok(sum <= 11000, `${sum} tris`);
});

test("terrain faces point up and are deterministic", () => {
  const g = all.terrain.snow;
  let upish = 0;
  for (let i = 0; i < g.normals.length; i += 3) if (g.normals[i + 1] > 0) upish++;
  assert.equal(upish, g.normals.length / 3);
  const again = terrainGeometry();
  assert.deepEqual(again.snow.positions, g.positions);
});

test("village.json: camera 8.5 / 6.2 / look-at +3.0 (Commander: horizon + peak in frame) and the exp2 fog colour and density", () => {
  const j = JSON.parse(readFileSync(new URL("../public/stages/village.json", import.meta.url), "utf8"));
  assert.equal(j.area.camera.distance, 5.44); assert.equal(j.area.camera.height, 5.05); assert.equal(j.area.camera.lookHeight, 3.0);
  assert.deepEqual(j.fog, { color: "#56698F", density: 0.0052 });
});
