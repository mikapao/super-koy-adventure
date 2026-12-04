// T43 checks: baked ambient occlusion and painted canopy shade (lighting steps B and C).
//   - decor/shade.js createCanopyShade: 1 far from trees, < 1 near them, never below ~0.45, deterministic
//   - decor/ground.js groundAO: values in range
//   - decor/trail.js trailGeometry: colours (RGBA per vertex), equal at part joins
//   - decor/models.js bakeChunk and decor/ground.js bakeGround: triangle counts the same with and without shade;
//     colours finite and in 0..1
// Pure (no Babylon, no DOM). Run: node --test tests/t43-shade.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createRibbon, sampleCentreline } from "../src/world/ribbon.js";
import { createCanopyShade } from "../src/world/decor/shade.js";
import { groundAO, GROUND_AO, createGroundField, bakeGround } from "../src/world/decor/ground.js";
import { trailGeometry } from "../src/world/decor/trail.js";
import { createWalkTest } from "../src/world/decor/edging.js";
import { bakeChunk } from "../src/world/decor/models.js";
import { scatterDecor, decorByChunk } from "../src/world/decor/scatter.js";
import { splitLayers } from "../src/world/decor/layers.js";
import { THEMES } from "../src/world/themes.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const stageOf = (id) => assembleStage(read(`../public/stages/${id}.json`));
const railOf = (s) => s.rail.map((p) => [p.x, p.y || 0, p.z]);
const SUN = THEMES.forest.light.sunDir;
const CHUNK = 40;
const inUnit = (v) => Number.isFinite(v) && v >= 0 && v <= 1;
const tree = (x, z, variant = 0, scale = 1) => ({ kind: "tree", variant, x, z, y: 0, scale, t: 0, yaw: 0 });

// ---------------------------------------------------------------- canopy shade (pure, synthetic trees)

test("t43 shade: no trees gives 1 everywhere", () => {
  const sh = createCanopyShade([], { sunDir: SUN });
  assert.equal(sh.trees, 0);
  for (const [x, z] of [[0, 0], [5, -3], [-400, 900]]) assert.equal(sh.at(x, z), 1);
});

test("t43 shade: non-tree items (knolls, mushrooms, flowers) cast no canopy shade", () => {
  const sh = createCanopyShade([{ kind: "knoll", x: 0, z: 0, y: 0, r: 3, scale: 1, variant: 0, t: 0 }], { sunDir: SUN });
  assert.equal(sh.trees, 0);
  assert.equal(sh.at(0, 0), 1);
});

test("t43 shade: one tree - 1 far away, below 1 at the trunk foot and under its canopy", () => {
  const sh = createCanopyShade([tree(0, 0)], { sunDir: SUN });
  assert.equal(sh.trees, 1);
  assert.equal(sh.at(200, 200), 1, "far from the tree");
  assert.equal(sh.at(-300, 40), 1, "far from the tree (other side)");
  assert.ok(sh.at(0, 0) < 1, `trunk foot ${sh.at(0, 0)}`);
  // somewhere within the canopy reach the ground is shaded
  let minNear = 1;
  for (let x = -8; x <= 8; x += 0.5) for (let z = -8; z <= 8; z += 0.5) minNear = Math.min(minNear, sh.at(x, z));
  assert.ok(minNear < 1, `within 8 m of the trunk: min ${minNear}`);
  assert.ok(minNear < 0.9, `the shade is visible, not a faint tint: min ${minNear}`);
});

test("t43 shade: the shade is never below ~0.45, even under many overlapping trees", () => {
  const stack = Array.from({ length: 25 }, (_, i) => tree(0.2 * (i % 5), 0.2 * Math.floor(i / 5), i % 3, 1 + (i % 4) * 0.2));
  const sh = createCanopyShade(stack, { sunDir: SUN });
  let min = 1;
  for (let x = -10; x <= 10; x += 0.25) for (let z = -10; z <= 10; z += 0.25) min = Math.min(min, sh.at(x, z));
  assert.ok(min >= 0.45, `min over a stacked grove ${min}`);
  assert.ok(min < 0.75, `the stacked grove does shade the ground: min ${min}`);
});

test("t43 shade: every value over a real stage's trees is in 0..1 and at least 0.45", () => {
  const s = stageOf("forest");
  const rail = railOf(s);
  const field = createGroundField({ rail, pieces: s.pieces, killY: s.killY });
  const { items } = scatterDecor({ rail, pieces: s.pieces, seed: 1, density: 1, stageId: s.id });
  const { near } = splitLayers(items, { rail, pieces: s.pieces, field });
  const trees = near.filter((it) => it.kind === "tree");
  assert.ok(trees.length > 0, "forest has 3D trees");
  const sh = createCanopyShade(trees, { sunDir: SUN });
  assert.equal(sh.trees, trees.length);
  let min = 1, max = 0, bad = 0;
  for (const t of trees.slice(0, 200)) {
    for (const [dx, dz] of [[0, 0], [1.5, 0.5], [-2.5, 1.5], [3, -3]]) {
      const v = sh.at(t.x + dx, t.z + dz);
      if (!Number.isFinite(v)) bad++;
      min = Math.min(min, v); max = Math.max(max, v);
    }
  }
  assert.equal(bad, 0, "finite values");
  assert.ok(min >= 0.45, `min ${min}`);
  assert.ok(max <= 1 + 1e-9, `max ${max}`);
  assert.ok(min < 1, "some shade on a real stage");
});

test("t43 shade: deterministic - same trees, same values, and a second build agrees", () => {
  const trees = [tree(1, 2, 0), tree(-3.5, 4, 1, 1.2), tree(6, -2, 2, 0.8)];
  const a = createCanopyShade(trees, { sunDir: SUN });
  const b = createCanopyShade(trees.map((t) => ({ ...t })), { sunDir: SUN });
  for (let x = -10; x <= 10; x += 0.7) for (let z = -10; z <= 10; z += 0.7) {
    const v = a.at(x, z);
    assert.equal(v, a.at(x, z), "same instance, same call");
    assert.equal(v, b.at(x, z), `(${x.toFixed(1)}, ${z.toFixed(1)})`);
  }
});

test("t43 shade: a finite value at every point, including negative and large coordinates", () => {
  const sh = createCanopyShade([tree(0, 0), tree(-1000, 1000)], { sunDir: SUN });
  for (const [x, z] of [[0, 0], [-1000, 1000], [-999.5, 1000.4], [1e5, -1e5], [-7.3, 2.9]]) {
    assert.ok(Number.isFinite(sh.at(x, z)) && inUnit(sh.at(x, z)), `(${x}, ${z}) = ${sh.at(x, z)}`);
  }
});

// ---------------------------------------------------------------- groundAO

test("t43 groundAO: values in range, 1 where no bank or bridge is near", () => {
  assert.equal(groundAO({}), 1);
  assert.equal(groundAO({ edge: 1e9, bridge: 1e9 }), 1);
  assert.ok(Math.abs(groundAO({ edge: 0, bridge: 1e9 }) - (1 - GROUND_AO.EDGE)) < 1e-9, "under a path bank: 0.82");
  assert.ok(Math.abs(groundAO({ edge: 1e9, bridge: 0 }) - (1 - GROUND_AO.BRIDGE)) < 1e-9, "under a bridge: 0.7");
  assert.ok(Math.abs(groundAO({ edge: 0, bridge: 0 }) - (1 - GROUND_AO.BRIDGE)) < 1e-9, "bridge and bank: the darker 0.7");
});

test("t43 groundAO: every sampled value is in 0.7..1 and finite", () => {
  for (let e = 0; e <= 6; e += 0.25) for (let b = 0; b <= 6; b += 0.25) {
    const v = groundAO({ edge: e, bridge: b });
    assert.ok(Number.isFinite(v) && v >= 0.7 - 1e-9 && v <= 1 + 1e-9, `edge ${e} bridge ${b}: ${v}`);
  }
  assert.ok(Number.isFinite(groundAO({})) && groundAO({}) <= 1, "missing fields are treated as far away");
});

// ---------------------------------------------------------------- trailGeometry colours

for (const id of ["m2b-demo", "m2a-test"]) {
  const s = stageOf(id);
  const walk = createWalkTest(s.pieces);
  const ribbons = s.pieces.filter((p) => p.type === "ribbon" && !p.bridge);
  const shadeOf = (() => {
    const rail = railOf(s);
    const { items } = scatterDecor({ rail, pieces: s.pieces, seed: 1, density: 1, stageId: s.id });
    return createCanopyShade(items.filter((it) => it.kind === "tree"), { sunDir: SUN });
  })();

  test(`t43 trail colours (${id}): every ribbon part has RGBA colours per vertex, all finite and in 0..1, with and without shade`, () => {
    assert.ok(ribbons.length > 0, "stage has ribbons");
    let parts = 0;
    for (const p of ribbons) {
      const rb = createRibbon(p);
      if (!rb) continue;
      const S = sampleCentreline(rb, 1);
      for (const shade of [null, shadeOf]) {
        const g = trailGeometry({ rb, samples: S, width: p.width, clearing: !!p.clearing }, { walkable: walk, shade });
        assert.ok(Array.isArray(g.colors), "colors exist");
        assert.equal(g.colors.length, (g.positions.length / 3) * 4, "RGBA per vertex");
        assert.ok(g.colors.every(inUnit), `colours finite and in 0..1 (ribbon at ${p.points[0].x}, ${p.points[0].z})`);
        assert.equal(g.positions.length % 3, 0, "whole vertices");
      }
      parts++;
    }
    assert.ok(parts > 0, "some ribbons were checked");
  });

  test(`t43 trail colours (${id}): vertices shared at a part join have equal colours`, () => {
    let shared = 0, worst = 0;
    for (const p of ribbons) {
      const rb = createRibbon(p);
      if (!rb || rb.length < 6) continue;
      const S = sampleCentreline(rb, 1);
      const k = Math.floor(S.length / 2);
      const common = { rb, width: p.width, clearing: !!p.clearing };
      // the same ribbon cut into two parts at sample k (a join at the same centreline point)
      const A = trailGeometry({ ...common, samples: S.slice(0, k + 1) }, { walkable: walk, shade: shadeOf });
      const B = trailGeometry({ ...common, samples: S.slice(k) }, { walkable: walk, shade: shadeOf });
      const index = new Map();
      for (let v = 0; v < B.positions.length / 3; v++) {
        index.set(B.positions.slice(v * 3, v * 3 + 3).map((c) => c.toFixed(6)).join(","), v);
      }
      for (let v = 0; v < A.positions.length / 3; v++) {
        const key = A.positions.slice(v * 3, v * 3 + 3).map((c) => c.toFixed(6)).join(",");
        const w = index.get(key);
        if (w === undefined) continue;
        shared++;
        for (let c = 0; c < 4; c++) worst = Math.max(worst, Math.abs(A.colors[v * 4 + c] - B.colors[w * 4 + c]));
      }
    }
    assert.ok(shared > 0, "the cut shares vertices");
    assert.ok(worst < 1e-6, `largest colour difference at a join ${worst}`);
  });
}

// ---------------------------------------------------------------- bakeChunk and bakeGround with and without shade

{
  const s = stageOf("forest");
  const rail = railOf(s);
  const field = createGroundField({ rail, pieces: s.pieces, killY: s.killY });
  const { items } = scatterDecor({ rail, pieces: s.pieces, seed: 1, density: 1, stageId: s.id });
  const { near } = splitLayers(items, { rail, pieces: s.pieces, field });
  const shade = createCanopyShade(near.filter((it) => it.kind === "tree"), { sunDir: SUN });
  const chunks = decorByChunk(near, CHUNK);

  test("t43 bake (forest): bakeChunk triangle counts are the same with and without shade, colours finite and in 0..1", () => {
    assert.ok(chunks.size > 0, "forest has decor chunks");
    let differs = 0, tris = 0;
    for (const [idx, list] of chunks) {
      const plain = bakeChunk(list, "#c9ffdc");
      const shaded = bakeChunk(list, "#c9ffdc", { shade });
      for (const k of ["solid", "glow", "earth"]) {
        assert.equal(shaded[k].p.length, plain[k].p.length, `${k} positions (chunk ${idx})`);
        assert.equal(shaded[k].c.length, plain[k].c.length, `${k} colours (chunk ${idx})`);
        assert.ok(shaded[k].c.every(inUnit), `${k} colours finite and in 0..1 (chunk ${idx})`);
        if (shaded[k].c.some((v, i) => v !== plain[k].c[i])) differs++;
      }
      tris += shaded.solid.p.length / 9 + shaded.glow.p.length / 9;
    }
    assert.ok(tris > 0, "some triangles");
    assert.ok(differs > 0, "the shade changes at least one chunk's colours");
  });

  test("t43 bake (forest): bakeGround triangle counts are the same with and without shade, colours finite and in 0..1", () => {
    const total = Math.ceil(field.total / CHUNK) + 1;
    let tris = 0, differs = 0;
    for (let c = 0; c < total; c++) {
      const plain = bakeGround(field, c, CHUNK, "#c9ffdc");
      const shaded = bakeGround(field, c, CHUNK, "#c9ffdc", { shade });
      assert.equal(shaded.p.length, plain.p.length, `positions (chunk ${c})`);
      assert.equal(shaded.c.length, plain.c.length, `colours (chunk ${c})`);
      assert.equal(shaded.c.length, (shaded.p.length / 3) * 4, `RGBA per vertex (chunk ${c})`);
      assert.ok(shaded.c.every(inUnit) && plain.c.every(inUnit), `colours finite and in 0..1 (chunk ${c})`);
      tris += shaded.p.length / 9;
      if (shaded.c.some((v, i) => v !== plain.c[i])) differs++;
    }
    assert.ok(tris > 0, "forest ground has triangles");
    assert.ok(differs > 0, "the baked AO or shade changes some ground colours");
  });
}
