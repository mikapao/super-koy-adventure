// T31 forest decor checks (src/world/decor/scatter.js and models.js). Pure: no Babylon, no DOM.
// Covers: the stages are assembled with assembleStage (forest.json, m2b-demo.json, m2a-test.json) and the rail is
// mapped the way stage.js does it; no item on or near walkable floor (isOnPath with the reach rules: tree canopy
// CANOPY[variant]*scale, knoll r*1.06, 0.3 for small items; barrier and seam pieces excluded); same seed gives the
// same items, another seed differs; density 0 gives nothing and density scales the count; trunks keep their minimum
// gap; the scatter is natural (irregular spacing, groves and glades, near/mid/far trees, varied yaw/scale/species,
// spread over the whole map); bakeChunk gives finite, well-formed geometry under a per-chunk triangle cap.
// Run: node --test tests/decor.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { scatterDecor, decorByChunk, CANOPY, PATH_HALF, TREE_GAP } from "../src/world/decor/scatter.js";
import { bakeChunk, decorTemplate, triangleCount } from "../src/world/decor/models.js";
import { isOnPath, closestRail } from "../src/logic/animals.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const STAGES = ["forest", "m2b-demo", "m2a-test"].map((id) => assembleStage(read(`../public/stages/${id}.json`)));
const CHUNK = 40;            // decor streams in 40 m chunks (decor/index.js)
const CHUNK_TRI_CAP = 40000; // solid + glow triangles per 40 m chunk (measured max about 16k, so about 2.5x headroom)
const FOREST_DENSITY = 1;

// Same mapping as src/world/stage.js (rail to [x, y, z] arrays) and the same piece filter the scatter uses.
const railOf = (s) => s.rail.map((p) => [p.x, p.y || 0, p.z]);
const walkable = (s) => s.pieces.filter((p) => !p.barrier && !p.seam);
const scatter = (s, o = {}) => scatterDecor({ rail: railOf(s), pieces: s.pieces, seed: 1, density: FOREST_DENSITY, stageId: s.id, ...o });
const cv = (g) => { const m = g.reduce((a, b) => a + b, 0) / g.length; return Math.sqrt(g.reduce((a, b) => a + (b - m) ** 2, 0) / g.length) / m; };
const sortedGaps = (vals) => { const v = [...vals].sort((a, b) => a - b); return v.slice(1).map((x, i) => x - v[i]); };
const reachOf = (it) => (it.kind === "tree" ? CANOPY[it.variant] * it.scale : it.kind === "knoll" ? it.r * 1.06 : 0.3);

for (const s of STAGES) {
  const label = s.id;
  const rail = railOf(s);
  const solid = walkable(s);
  const { items, total } = scatter(s);
  const trees = items.filter((i) => i.kind === "tree");
  const knolls = items.filter((i) => i.kind === "knoll");

  test(`${label}: the scatter produces decor (trees, knolls, mushrooms, flowers) and a finite rail length`, () => {
    assert.ok(total > 0, "rail length");
    for (const kind of ["tree", "knoll", "mushrooms", "flower"]) {
      assert.ok(items.some((i) => i.kind === kind), `at least one ${kind}`);
    }
    for (const it of items) {
      assert.ok(Number.isFinite(it.x) && Number.isFinite(it.y) && Number.isFinite(it.z), `finite position (${it.kind})`);
      assert.ok(Number.isFinite(it.yaw) && Number.isFinite(it.scale) && it.scale > 0, `finite yaw and scale (${it.kind})`);
      assert.ok(it.t >= 0 && it.t <= total + 1e-6, `t inside the rail (${it.kind} t=${it.t})`);
    }
  });

  test(`${label}: no item on or near walkable floor (isOnPath with the reach rules)`, () => {
    const bad = [];
    for (const it of items) {
      const r = reachOf(it);
      // clearance = path half width + reach keeps the canopy/rim off the path; margin = reach keeps it off floor and ramps
      if (isOnPath(it.x, it.z, rail, solid, PATH_HALF + r, r)) bad.push(`${it.kind} at (${it.x.toFixed(1)}, ${it.z.toFixed(1)})`);
    }
    assert.deepEqual(bad, [], "items on or near the path");
  });

  test(`${label}: same seed gives the same items; another seed gives different items`, () => {
    assert.deepEqual(scatter(s).items, items, "seed 1 repeated");
    const other = scatter(s, { seed: 2 }).items;
    assert.notDeepEqual(other, items, "seed 2 differs from seed 1");
    assert.ok(other.length > 0, "seed 2 still scatters");
  });

  test(`${label}: density 0 (or below) gives no items, and density 2 gives more than 0.5`, () => {
    assert.deepEqual(scatter(s, { density: 0 }).items, [], "density 0");
    assert.deepEqual(scatter(s, { density: -1 }).items, [], "density -1");
    const d05 = scatter(s, { density: 0.5 }).items.length, d2 = scatter(s, { density: 2 }).items.length;
    assert.ok(d05 > 0, "sparse still has items");
    assert.ok(d2 > d05 * 1.5, `dense (${d2}) clearly above sparse (${d05})`);
  });

  test(`${label}: trunks keep their minimum gap (TREE_GAP/2 x scale on each side)`, () => {
    const bad = [];
    for (let i = 0; i < trees.length; i++) for (let j = i + 1; j < trees.length; j++) {
      const a = trees[i], b = trees[j];
      const need = (TREE_GAP / 2) * (a.scale + b.scale);
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d < need) bad.push(`${d.toFixed(2)} < ${need.toFixed(2)}`);
    }
    assert.deepEqual(bad.slice(0, 5), [], `trunk pairs too close (count ${bad.length})`);
  });

  test(`${label}: natural, not orderly: irregular spacing, groves and glades, near/mid/far trees`, () => {
    // Groves and glades are the knolls: a grove has 2+ trees on its knoll, a glade has none and at least one flower.
    let groves = 0, glades = 0;
    for (const k of knolls) {
      const n = trees.filter((tr) => Math.hypot(tr.x - k.x, tr.z - k.z) < k.r).length;
      const fl = items.filter((f) => f.kind === "flower" && Math.hypot(f.x - k.x, f.z - k.z) < k.r).length;
      if (n >= 2) groves++; else if (n === 0 && fl >= 1) glades++;
    }
    assert.ok(groves >= 1, `groves exist (${groves})`);
    assert.ok(glades >= 1, `glades exist (${glades})`);

    // Spacing between consecutive groves/trees along the path must vary (a regular row would have CV near 0).
    const events = [...new Set([...trees, ...knolls].map((i) => i.t))];
    assert.ok(cv(sortedGaps(events)) > 0.3, `grove spacing CV ${cv(sortedGaps(events)).toFixed(2)} > 0.3`);
    const treeT = trees.map((tr) => closestRail(rail, tr.x, tr.z).t);
    assert.ok(cv(sortedGaps(treeT)) > 0.3, `tree spacing CV ${cv(sortedGaps(treeT)).toFixed(2)} > 0.3`);

    // Distances from the path: near edge (< 8 m), mid, and far background (>= 20 m, rising out of the mist).
    const dist = trees.map((tr) => closestRail(rail, tr.x, tr.z).dist);
    assert.ok(dist.some((d) => d < 8), "trees near the edge");
    assert.ok(dist.some((d) => d >= 20), "far background trees");
    assert.ok(dist.some((d) => d >= 12 && d < 20), "mid-distance trees");
  });

  test(`${label}: natural, not orderly: varied yaw, scale and species, spread over the whole map`, () => {
    // exact values (rounding to 3 decimals gives birthday collisions among ~2000 trees, which is not a pattern)
    assert.equal(new Set(trees.map((tr) => tr.yaw)).size, trees.length, "every tree has its own turn");
    const scales = trees.map((tr) => tr.scale);
    assert.ok(Math.max(...scales) - Math.min(...scales) > 0.5, "scale varies");
    for (const v of [0, 1, 2]) assert.ok(trees.some((tr) => tr.variant === v), `species ${v} present`);
    // Spread over the whole map: trees in each third of the rail length.
    const third = total / 3;
    for (const [lo, hi] of [[0, third], [third, 2 * third], [2 * third, total + 1]]) {
      assert.ok(trees.some((tr) => tr.t >= lo && tr.t < hi), `trees in rail range ${lo.toFixed(0)}-${Math.min(hi, total).toFixed(0)} m`);
    }
  });

  test(`${label}: mushrooms cluster at tree feet; flowers grow in small patches`, () => {
    const mush = items.filter((i) => i.kind === "mushrooms");
    const nearTree = mush.filter((m) => trees.some((tr) => Math.hypot(tr.x - m.x, tr.z - m.z) < 2)).length;
    assert.ok(nearTree / mush.length >= 0.5, `mushrooms within 2 m of a tree: ${nearTree}/${mush.length}`);
    const fl = items.filter((i) => i.kind === "flower");
    const withNeighbour = fl.filter((f) => fl.some((g) => g !== f && Math.hypot(g.x - f.x, g.z - f.z) < 2)).length;
    assert.ok(withNeighbour / fl.length >= 0.5, `flowers with a neighbour within 2 m: ${withNeighbour}/${fl.length}`);
  });

  test(`${label}: bakeChunk per chunk gives finite, well-formed geometry under the triangle cap`, () => {
    const chunks = decorByChunk(items, CHUNK);
    assert.ok(chunks.size > 0, "some chunks");
    let maxTotal = 0;
    for (const [idx, list] of chunks) {
      assert.ok(Number.isInteger(idx) && idx >= 0, `chunk index ${idx}`);
      const b = bakeChunk(list, "#c9ffdc");
      for (const [name, g] of [["solid", b.solid], ["glow", b.glow]]) {
        assert.equal(g.p.length % 9, 0, `${name} positions are whole triangles (chunk ${idx})`);
        assert.equal(g.n.length, g.p.length, `${name} normals match positions (chunk ${idx})`);
        assert.equal(g.c.length, (g.p.length / 9) * 12, `${name} colours are RGBA per vertex (chunk ${idx})`);
        assert.ok(g.p.every(Number.isFinite) && g.n.every(Number.isFinite) && g.c.every(Number.isFinite), `${name} values finite (chunk ${idx})`);
      }
      const tris = triangleCount(b.solid) + triangleCount(b.glow);
      assert.ok(Number.isFinite(tris) && tris > 0, `chunk ${idx} has triangles`);
      maxTotal = Math.max(maxTotal, tris);
      assert.ok(tris <= CHUNK_TRI_CAP, `chunk ${idx} has ${tris} triangles, cap ${CHUNK_TRI_CAP}`);
    }
    assert.ok(maxTotal > 0);
  });
}

test("decorTemplate: every kind and variant builds finite geometry and an unknown kind throws", () => {
  for (const [kind, variants] of [["tree", [0, 1, 2]], ["treeDeep", [0]], ["mushrooms", [0, 1, 2]], ["flower", [0, 1, 2]]]) {
    for (const v of variants) {
      const t = decorTemplate(kind, v, "#c9ffdc");
      for (const g of [t.solid, t.glow]) assert.ok(g.p.every(Number.isFinite), `${kind} ${v} finite`);
      assert.ok(triangleCount(t.solid) > 0, `${kind} ${v} has solid triangles`);
    }
  }
  assert.throws(() => decorTemplate("rock", 0), /Unknown decor/);
});

test("scatterDecor: empty rail or no rail gives no items and no throw", () => {
  assert.deepEqual(scatterDecor({ rail: [], pieces: [], seed: 1, density: 1 }).items, []);
  assert.deepEqual(scatterDecor({ rail: [[0, 0, 0]], pieces: [], seed: 1, density: 1 }).items, []);
});
