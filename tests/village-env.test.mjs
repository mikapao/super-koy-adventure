// T86: the village surroundings (src/world/village/terrainGeo.js, pure): river path and widths, terrain heights, bluffs, mountain ring,
// sky dome, buffer validity, triangle budget, determinism. Run: node --test tests/village-env.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { riverZ, riverHalf, riverGeometry, terrainHeight, terrainGeometry, cliffGeometry, mountainGeometry, mountainPeaks, skyGeometry, BLUFFS, WATER_Y, SKY_R, PEAKS } from "../src/world/village/terrainGeo.js";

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
  for (let x = -95; x <= 95; x += 1) {
    const w = riverHalf(x) * 2;
    assert.ok(w >= 7 - 1e-9 && w <= 11 + 1e-9, `x=${x} width ${w}`);
    assert.ok(Math.hypot(x, riverZ(x) + riverHalf(x)) >= 33, `x=${x} water edge inside the village`);
  }
});

test("river ribbon: x -95..95 in 1.2 m steps (T90), flat at y = -0.35, rows of 4 quads", () => {
  const g = all.river.opaque;
  assert.equal(all.river.tris, 158 * 4 * 2);
  for (let i = 1; i < g.positions.length; i += 3) near(g.positions[i], WATER_Y);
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
  for (let x = -90; x <= 90; x += 10) assert.ok(terrainHeight(x, riverZ(x)) < WATER_Y - 0.2, `x=${x}`);
  for (let z = -60; z >= -75; z -= 3) assert.ok(Math.abs(terrainHeight(0, z)) < 0.2, `z=${z}`);
  for (const x of [-7, 0, 7]) for (const z of [-46, -52, -58]) assert.ok(Math.abs(terrainHeight(x, z)) < 0.02, `the clearing is flat at ${x},${z}`); // T89: the snow clearing
});

test("bluffs: both sides of the north gate, outside r >= 38, snow caps, rock sides", () => {
  const g = all.cliffs;
  const angOf = (x, z) => ((Math.atan2(x, z) * 180) / Math.PI + 360) % 360;
  for (const part of [g.opaque, g.snow]) for (let i = 0; i < part.positions.length; i += 3) {
    const x = part.positions[i], z = part.positions[i + 2];
    assert.ok(Math.hypot(x, z) >= 38, "bluff inside the walkway ring");
    const a = angOf(x, z);
    assert.ok(BLUFFS.some(([lo, hi]) => a >= lo - 0.01 && a <= hi + 0.01), `angle ${a}`);
  }
  assert.ok(g.snow.indices.length > 0 && g.opaque.indices.length > 0);
});

test("mountains: 28 faceted peaks (+ the hero's shoulder) at r 95..130, one tall asymmetric peak straight north, snow above 14 m", () => {
  const pk = mountainPeaks();
  assert.equal(pk.length, PEAKS + 1);
  const tall = pk.filter((p) => p.tall);
  assert.equal(tall.length, 1);
  near(tall[0].angle, 0);
  assert.ok(tall[0].height > Math.max(...pk.filter((p) => !p.tall).map((p) => p.height)));
  for (const p of pk.filter((q) => !q.tall)) { assert.ok(p.dist >= 95 && p.dist <= 130); assert.ok(p.height >= 18 && p.height <= 38); }
  assert.ok(all.mountains.tris <= 2200, `${all.mountains.tris} mountain tris`);
  // vertex colours: everything above y = 14 is the snow white, everything below is slate / lilac rock (blue channel above red, never white)
  const g = all.mountains;
  const ys = (b) => { const o = []; for (let i = 0; i < b.positions.length / 3; i++) o.push([b.positions[i * 3 + 1], b.colors.slice(i * 4, i * 4 + 3)]); return o; };
  for (const [y, c] of ys(g.snow)) { assert.ok(y >= 13.99, `snow facet vertex at y ${y}`); assert.ok(c[0] >= 0.45 && c[2] >= 0.7, "snow colour"); }
  for (const [y, c] of ys(g.opaque)) { assert.ok(y <= 14.01, `rock vertex at y ${y}`); assert.ok(c[0] < 0.55 && c[2] > c[0], "rock colour slate / lilac"); }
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

test("triangle budget: the whole environment <= 11,000 (the village total stays <= 65,000)", () => {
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
  assert.equal(j.area.camera.distance, 8.5); assert.equal(j.area.camera.height, 6.2); assert.equal(j.area.camera.lookHeight, 3.0);
  assert.deepEqual(j.fog, { color: "#56698F", density: 0.0052 });
});
