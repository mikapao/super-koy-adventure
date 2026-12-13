// T115: the solid ground, valley and horizon mountains of the Snow Mountain stage (src/world/snowGroundGeo.js, pure). Node only.
// Run: node --test tests/snow-ground.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import {
  STEP, FLOOR_Y, CAP_DY, DECK_GAP, ROCK_NY, RING, groundModel, buildField, heightAt, groundWindow, groundBuffers, newBuf, windowAt, mountainRing,
} from "../src/world/snowGroundGeo.js";

const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const model = groundModel({ pieces: stage.pieces, rail: RAIL, checkpoints: stage.checkpoints, crystals: stage.crystals });
const F = buildField(model);
const H = (x, z) => heightAt(F, x, z);

test("the model has path samples, bridge decks (wind + crystal + stepping stones), the lake and the cave", () => {
  assert.ok(model.paths.length > 1000, "path samples");
  assert.ok(model.decks.length > 40, "deck samples");
  assert.ok(model.lakePts.length > 1000, "lake points");
  assert.ok(model.span && model.paths.some((p) => p.cave), "the cave span");
});

test("the ground is never above a path surface within half width + 1.5 m (sample spots and the middles between samples)", () => {
  let n = 0;
  for (let k = 0; k < model.paths.length; k++) {
    const p = model.paths[k], nx = p.tz, nz = -p.tx, r = p.half + 1.5;
    for (const f of [-1, -0.7, -0.35, 0, 0.35, 0.7, 1]) {
      const x = p.x + nx * r * f, z = p.z + nz * r * f;
      assert.ok(H(x, z) <= p.y - CAP_DY + 1e-3, `sample ${k} lateral ${f}: ground ${H(x, z).toFixed(2)} vs path ${p.y.toFixed(2)}`);
      n++;
    }
    const q = model.paths[k + 1]; // the middle between two neighbouring samples of the same ribbon (3 m apart)
    if (q && Math.hypot(q.x - p.x, q.z - p.z) < 3.5 && Math.abs(q.y - p.y) < 2) {
      for (const f of [-1, 0, 1]) {
        const x = (p.x + q.x) / 2 + nx * r * f, z = (p.z + q.z) / 2 + nz * r * f, y = Math.min(p.y, q.y);
        assert.ok(H(x, z) <= y - CAP_DY + 1e-3, `between ${k}: ground ${H(x, z).toFixed(2)} vs path ${y.toFixed(2)}`);
        n++;
      }
    }
  }
  assert.ok(n > 6000);
});

test("under every bridge, crystal bridge and stepping stone the ground is at least 15 m below the deck", () => {
  for (const d of model.decks) {
    const ang = [0, 1.3, 2.6, 3.9, 5.2];
    for (const a of ang) for (const rr of [0, d.half]) {
      const x = d.x + Math.cos(a) * rr, z = d.z + Math.sin(a) * rr;
      assert.ok(H(x, z) <= d.y - 15, `deck at ${d.x.toFixed(0)},${d.z.toFixed(0)}: ground ${H(x, z).toFixed(1)} vs deck ${d.y}`);
    }
  }
  // the six wind bridges (T131: 3 -> 6) and the two crystal bridges are among them
  assert.equal(stage.pieces.filter((p) => p.type === "ribbon" && p.bridge).length, 6);
  assert.equal(stage.crystals.filter((c) => c.kind === "bridge").length, 2);
  assert.ok(DECK_GAP >= 15);
});

test("the cave interior is clear (the ground stays below the floor) and the mountain rises beyond it", () => {
  const cave = model.paths.filter((p) => p.cave);
  assert.ok(cave.length > 100);
  for (const p of cave) {
    const nx = p.tz, nz = -p.tx, r = p.half + 1.6 + 0.5;
    for (const f of [-1, -0.5, 0, 0.5, 1]) assert.ok(H(p.x + nx * r * f, p.z + nz * r * f) <= p.y - CAP_DY + 1e-3, "inside the cave");
  }
  let high = 0, tot = 0;
  for (const p of cave) { // 30 m to the side the mountain stands higher than the floor (cave samples of the main path only: no other path within 40 m)
    const nx = p.tz, nz = -p.tx;
    for (const side of [-1, 1]) { const y = H(p.x + nx * 30 * side, p.z + nz * 30 * side); tot++; if (y > p.y + 4) high++; }
  }
  assert.ok(high / tot > 0.4, `mountain over the cave: ${high}/${tot}`);
});

test("the lake plate (and its far shore) is not covered", () => {
  const plate = model.lakePts.filter((q) => q.plate);
  assert.ok(plate.length > 500);
  for (const q of model.lakePts) assert.ok(H(q.x, q.z) <= q.y - CAP_DY + 1e-3, `lake point ${q.x.toFixed(0)},${q.z.toFixed(0)}`);
});

test("far from every path the valley floor lies at about -55", () => {
  const v = [];
  for (let i = 0; i < F.nx; i++) for (let j = 0; j < F.nz; j++) if (F.ref[i * F.nz + j] < -1e8) v.push(F.h[i * F.nz + j]);
  assert.ok(v.length > 2000, "floor vertices");
  v.sort((a, b) => a - b);
  const med = v[v.length >> 1];
  assert.ok(Math.abs(med - FLOOR_Y) < 2, `median ${med}`);
  assert.ok(v[0] > FLOOR_Y - 6 && v[v.length - 1] < FLOOR_Y + 6, `range ${v[0]}..${v[v.length - 1]}`);
  // and the mountain is far under the highest ledges: the climb is a 80+ m high hill
  assert.ok(Math.max(...F.h) > 40 && Math.min(...F.h) < -50);
});

test("steep faces are painted rock, gentle slopes are snow", () => {
  const p = model.paths[Math.floor(model.paths.length * 0.25)]; // inside the climb
  const g = groundWindow(F, windowAt(F, p.x, p.z));
  const ny = (b, t) => { const i = b.indices, P = b.positions, a = i[t] * 3, c = i[t + 1] * 3, d = i[t + 2] * 3; const e1 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], e2 = [P[d] - P[a], P[d + 1] - P[a + 1], P[d + 2] - P[a + 2]]; const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; return Math.abs(n[1]) / Math.hypot(...n); };
  assert.ok(g.rock.indices.length > 30 && g.snow.indices.length > 300, `rock ${g.rock.indices.length / 3} snow ${g.snow.indices.length / 3}`);
  for (let t = 0; t < g.rock.indices.length; t += 3) assert.ok(ny(g.rock, t) < ROCK_NY + 1e-6, "rock is steep");
  for (let t = 0; t < g.snow.indices.length; t += 3) assert.ok(ny(g.snow, t) >= ROCK_NY - 1e-6, "snow is gentle");
  assert.equal(g.rock.uvs.length, (g.rock.positions.length / 3) * 2, "rock buffer has uvs");
});

function checkBuf(b, name) {
  const nv = b.positions.length / 3;
  assert.equal(b.normals.length, nv * 3, name + " normals"); assert.equal(b.colors.length, nv * 4, name + " colors"); assert.equal(b.indices.length % 3, 0);
  for (const v of b.positions) assert.ok(Number.isFinite(v), name + " position NaN");
  for (let i = 0; i < b.normals.length; i += 3) { assert.ok(Math.abs(Math.hypot(b.normals[i], b.normals[i + 1], b.normals[i + 2]) - 1) < 1e-6, name + " normal"); assert.ok(b.normals[i + 1] >= 0, name + " faces up"); }
  for (const c of b.colors) assert.ok(c >= 0 && c <= 1 && Number.isFinite(c), name + " color");
  for (const i of b.indices) assert.ok(i >= 0 && i < nv, name + " index");
}

test("valid buffers, no NaN, deterministic, window slices add up", () => {
  for (const k of [0.1, 0.5, 0.9]) {
    const p = model.paths[Math.floor(model.paths.length * k)], g = groundWindow(F, windowAt(F, p.x, p.z));
    checkBuf(g.snow, "snow"); checkBuf(g.rock, "rock");
    const g2 = groundWindow(F, windowAt(F, p.x, p.z));
    assert.deepEqual(g2.snow.positions, g.snow.positions); assert.deepEqual(g2.rock.colors, g.rock.colors);
    const w = windowAt(F, p.x, p.z), out = { snow: newBuf(), rock: newBuf() }; // in slices of 7 rows
    for (let r = 0; r < w.nj; r += 7) groundBuffers(F, w, r, Math.min(w.nj, r + 7), out);
    assert.equal(out.snow.indices.length + out.rock.indices.length, g.snow.indices.length + g.rock.indices.length);
  }
  for (const v of F.h) assert.ok(Number.isFinite(v));
  const F2 = buildField(groundModel({ pieces: stage.pieces, rail: RAIL, checkpoints: stage.checkpoints, crystals: stage.crystals }));
  assert.deepEqual(Array.from(F2.h.slice(0, 5000)), Array.from(F.h.slice(0, 5000)), "deterministic field");
  assert.equal(heightAt(F, F.x0 - 500, F.z0 - 500), FLOOR_Y, "outside the field: the floor");
});

test("tri budget: one window and the mountain ring stay under 14,000 triangles", () => {
  const p = model.paths[Math.floor(model.paths.length * 0.3)], g = groundWindow(F, windowAt(F, p.x, p.z, 30)), ring = mountainRing();
  assert.ok(g.tris <= 9000, `window ${g.tris}`);
  assert.ok(ring.tris <= 1500, `ring ${ring.tris}`);
  assert.ok(g.tris + ring.tris <= 14000);
});

test("the mountain ring is present: jagged peaks all round the horizon over a haze skirt", () => {
  const ring = mountainRing();
  checkBuf({ ...ring, normals: ring.normals }, "ring");
  assert.ok(ring.tris > 600, "peaks");
  let top = -1e9, lowR = 1e9, hiR = 0; const bins = new Array(12).fill(0);
  for (let i = 0; i < ring.positions.length; i += 3) {
    const x = ring.positions[i], y = ring.positions[i + 1], z = ring.positions[i + 2];
    if (y > RING.y0 + 60) { const a = Math.atan2(x, z); bins[Math.floor(((a + Math.PI) / (2 * Math.PI)) * 12) % 12]++; }
    top = Math.max(top, y); const r = Math.hypot(x, z); lowR = Math.min(lowR, r); hiR = Math.max(hiR, r);
  }
  assert.ok(top > RING.y0 + 150, `tall peaks ${top}`);
  assert.ok(bins.every((n) => n > 0), "a peak in every 30 degrees: " + bins.join());
  assert.ok(hiR < 520 && lowR >= 0, "inside the far clip");
  assert.ok(ring.positions.some((v, i) => i % 3 === 1 && Math.abs(v - RING.skirtY) < 1e-6), "the haze skirt");
  // pre-tinted: no colour is darker than the dusk fog colour by much (it must show against the fog-free sky)
  for (let i = 0; i < ring.colors.length; i += 4) assert.ok(ring.colors[i + 2] > 0.35, "haze tint stays visible");
});

test("the geometry file is pure (no Babylon, no DOM) and only the snow stage builds it", () => {
  const src = readFileSync(new URL("../src/world/snowGroundGeo.js", import.meta.url), "utf8");
  assert.ok(!/@babylonjs|document\.|window\./.test(src));
  const stageSrc = readFileSync(new URL("../src/world/stage.js", import.meta.url), "utf8");
  assert.ok(/!decorSpec && stageJson\.biomes/.test(stageSrc), "only stages with biomes get the snow decor (and so the ground)");
});
