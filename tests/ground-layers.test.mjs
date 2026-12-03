// T31b forest floor, layers and sprite atlas checks. Pure: no Babylon, no DOM (chunks.js imports Babylon, so the
// 40 m chunk size is written here, as decor.test.mjs does). Covers:
//   - createGroundField: height(x,z) <= floor top - 0.3 on every walkable footprint; a ravine under every gap of the
//     path has its bottom at or below killY - 4 (forest, m2b-demo, m2a-test)
//   - bakeGround: every ground cell is baked by exactly one chunk (per-chunk sum equals one whole bake, no duplicate
//     triangles)
//   - splitLayers / scatterTreeWall: deterministic for a seed, seed changes the wall, no billboard within NEAR_LAT
//     of the path, billboards stand on the ground without floating
//   - buildForestAtlas / buildBand: expected sizes, cells, cache, solid bottom strip (pure, so nothing skipped)
// Run: node --test tests/ground-layers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createRibbon, sampleCentreline, ribbonLocal } from "../src/world/ribbon.js";
import { createGroundField, bakeGround, GROUND } from "../src/world/decor/ground.js";
import { splitLayers, scatterTreeWall, NEAR_LAT, WALL_FROM, WALL_TO } from "../src/world/decor/layers.js";
import { scatterDecor, railSampler, PATH_HALF } from "../src/world/decor/scatter.js";
import { isOnPath } from "../src/logic/animals.js";
import { buildForestAtlas, buildBand, ATLAS_SIZE, BAND_SOLID } from "../src/world/sprites/atlas.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const IDS = ["forest", "m2b-demo", "m2a-test"];
const STAGES = IDS.map((id) => assembleStage(read(`../public/stages/${id}.json`)));
const CHUNK = 40; // decor/index.js streams the ground in 40 m chunks (chunks.js CHUNK_SIZE)
const EPS = 1e-6;

const railOf = (s) => s.rail.map((p) => [p.x, p.y || 0, p.z]);
// Walkable floors, ramps, v2 ribbons and v2 discs (stepping stones). Walls, barriers and seams are not ground.
// T34: ribbons and discs are included (the v2 demos have no boxes at all). Oriented blocks (obox, the stair steps of
// sections-demo) are not in these three stages, so they are not sampled here.
const isWalkable = (p) => !p.wall && !p.barrier && !p.seam && (p.type === "ramp" || p.type === "ribbon" || p.type === "disc" || (p.w > 0 && p.d > 0));
const walkable = (s) => s.pieces.filter(isWalkable);
const solidOf = (s) => s.pieces.filter((p) => !p.barrier && !p.seam);
const ribbonOf = (p) => createRibbon(p);

// Footprint sample points of a walkable piece, with the top the piece should have (independent of ground.js).
function footprintSamples(p) {
  const out = [];
  if (p.type === "ribbon") {
    // T34: samples along the centre line (1 m apart) across the walking width: 0 and +-0.9 of the half width.
    const rb = ribbonOf(p);
    if (rb) for (const q of sampleCentreline(rb, 1)) for (const v of [-0.9, 0, 0.9]) {
      out.push({ x: q.x - q.tz * v * rb.hw, z: q.z + q.tx * v * rb.hw, top: q.y, kind: "ribbon" });
    }
    return out;
  }
  if (p.type === "disc") {
    // T34: a grid over the disc's top (inside 0.9 of its radius), top = y + h / 2.
    const top = p.y + (p.h || 0) / 2;
    for (const u of [-0.9, -0.45, 0, 0.45, 0.9]) for (const v of [-0.9, -0.45, 0, 0.45, 0.9]) {
      if (Math.hypot(u, v) <= 0.9) out.push({ x: p.x + u * p.r, z: p.z + v * p.r, top, kind: "disc" });
    }
    return out;
  }
  if (p.type === "ramp") {
    const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    for (const u of [0, 0.25, 0.5, 0.75, 1]) for (const v of [-0.9, 0, 0.9]) {
      const px = p.from.x + dx * u - uz * v * p.w / 2, pz = p.from.z + dz * u + ux * v * p.w / 2;
      out.push({ x: px, z: pz, top: p.from.y + (p.to.y - p.from.y) * u });
    }
  } else {
    const top = p.y + (p.h || 0) / 2;
    for (const u of [-0.9, -0.45, 0, 0.45, 0.9]) for (const v of [-0.9, -0.45, 0, 0.45, 0.9]) {
      out.push({ x: p.x + u * p.w / 2, z: p.z + v * p.d / 2, top });
    }
  }
  return out;
}

// Is (x,z) on a walkable footprint (the same 0.05 m tolerance ground.js uses for "supported")?
function supportedAt(solid, x, z) {
  for (const p of solid) {
    if (p.wall || p.barrier || p.seam) continue;
    if (p.type === "ribbon") {
      // T34: inside the ribbon's walking strip (its flat ends and half width, 0.05 m tolerance)
      const rb = ribbonOf(p);
      if (!rb) continue;
      const loc = ribbonLocal(rb, x, z);
      if (loc && Math.abs(loc.t) < rb.hw + 0.05 && loc.s > -0.05 && loc.s < rb.length + 0.05) return true;
    } else if (p.type === "disc") {
      if (Math.hypot(x - p.x, z - p.z) < p.r + 0.05) return true;
    } else if (p.type === "ramp") {
      const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz);
      if (!(len > 0)) continue;
      const ux = dx / len, uz = dz / len, ox = x - p.from.x, oz = z - p.from.z;
      const a = ox * ux + oz * uz, t = oz * ux - ox * uz;
      if (a > -0.05 && a < len + 0.05 && Math.abs(t) < p.w / 2 + 0.05) return true;
    } else if (p.w > 0 && p.d > 0 && Math.abs(x - p.x) < p.w / 2 + 0.05 && Math.abs(z - p.z) < p.d / 2 + 0.05) return true;
  }
  return false;
}

// Points on the rail every `step` metres: { x, y, z, t, nx, nz, supported }.
function railPoints(s, step = 0.25) {
  const R = railSampler(railOf(s)), solid = walkable(s), out = [];
  for (let t = 0; t <= R.total + 1e-9; t += step) {
    const p = R.at(t);
    out.push({ ...p, t, supported: supportedAt(solid, p.x, p.z) });
  }
  return out;
}

const triKey = (p, k) => [0, 1, 2].map((v) => [0, 1, 2].map((c) => p[k * 9 + v * 3 + c].toFixed(4)).join(",")).sort().join("|");

for (const s of STAGES) {
  const label = s.id;
  const rail = railOf(s), killY = s.killY;
  const solid = walkable(s);
  const field = createGroundField({ rail, pieces: s.pieces, killY });

  test(`${label}: ground stays at least 0.3 m under every walkable floor top (height <= top - 0.3)`, () => {
    assert.ok(field.ok, "ground field has rail segments");
    let samples = 0;
    const bad = [], missing = [];
    for (const p of solid) {
      for (const q of footprintSamples(p)) {
        const g = field.height(q.x, q.z);
        if (!g) { missing.push(`(${q.x.toFixed(1)}, ${q.z.toFixed(1)})`); continue; }
        samples++;
        if (!(g.h <= q.top - GROUND.EDGE_DROP + EPS)) bad.push(`h=${g.h.toFixed(3)} top=${q.top.toFixed(3)} at (${q.x.toFixed(2)}, ${q.z.toFixed(2)})`);
      }
    }
    assert.ok(samples > 0, "footprint samples exist");
    assert.deepEqual(missing, [], "footprint points with no ground height (beyond the band)");
    assert.deepEqual(bad.slice(0, 5), [], `${bad.length} samples above top - 0.3`);
  });

  // T34: ground.js does not bank under ribbons yet (T35 item). Under a ribbon the ground is the ravine, far below the
  // surface, so the test above passes for the wrong reason. This is the expectation the ground should meet, marked
  // as a todo so the suite stays green until T35 lands it.
  if (rail.length && solid.some((p) => p.type === "ribbon")) {
    test(`${label}: ribbons bank up - ground 0.5 m past each ribbon edge is within 2 m of the surface (T35)`, { todo: "T35: ground.js has no ribbon banks yet; the ground drops under ribbons" }, () => {
      const bad = [];
      let n = 0;
      for (const p of solid.filter((q) => q.type === "ribbon")) {
        const rb = ribbonOf(p);
        if (!rb) continue;
        for (const q of sampleCentreline(rb, 2)) for (const side of [1, -1]) {
          const off = rb.hw + 0.5;
          const x = q.x - q.tz * side * off, z = q.z + q.tx * side * off;
          const g = field.height(x, z);
          if (!g) continue;
          n++;
          if (!(g.h >= q.y - 2)) bad.push(`h=${g.h.toFixed(2)} surface=${q.y.toFixed(2)} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
        }
      }
      assert.ok(n > 0, "ribbon edge samples exist");
      assert.deepEqual(bad.slice(0, 5), [], `${bad.length} edge samples more than 2 m below the surface`);
    });
  }

  test(`${label}: ground heights are finite along the rail and the band`, () => {
    let n = 0;
    for (const p of railPoints(s, 2)) for (const side of [-40, -12, 0, 12, 40]) {
      const g = field.height(p.x + side * p.nx, p.z + side * p.nz);
      if (!g) continue;
      n++;
      assert.ok(Number.isFinite(g.h) && Number.isFinite(g.d), `finite height at t=${p.t.toFixed(1)} side=${side}`);
    }
    assert.ok(n > 100, `${n} ground samples`);
  });

  test(`${label}: under every gap of the path the ravine bottom is at or below killY - 4`, () => {
    const pts = railPoints(s, 0.25);
    const gaps = pts.filter((p) => !p.supported);
    // a gap is a stretch of rail with no floor under it; report how many samples the check covered
    assert.ok(gaps.length > 0, `no gap in ${label} (test would be vacuous)`);
    const bad = [];
    let checked = 0;
    for (const p of gaps) {
      for (const side of [0, -2, 2]) { // on the rail, and 2 m to either side
        const x = p.x + side * p.nx, z = p.z + side * p.nz;
        const g = field.height(x, z);
        // only samples whose nearest rail point is this gap point (g.t is the nearest rail arc length)
        if (!g || g.d > GROUND.RAVINE_NEAR || Math.abs(g.t - p.t) > 1e-3) continue;
        checked++;
        if (!(g.h <= killY - 4 + EPS)) bad.push(`h=${g.h.toFixed(3)} killY-4=${(killY - 4).toFixed(3)} at t=${p.t.toFixed(2)} side=${side}`);
      }
    }
    assert.ok(checked > 0, "some gap samples were within the full-depth ravine");
    assert.deepEqual(bad.slice(0, 5), [], `${bad.length} ravine samples above killY - 4`);
  });

  test(`${label}: bakeGround - every ground cell is baked by exactly one chunk (no gaps, no duplicates)`, () => {
    const total = railSampler(rail).total;
    const chunks = Math.ceil(total / CHUNK) + 1;
    const whole = bakeGround(field, 0, 1e9); // one chunk holding every cell
    const perChunk = [];
    let sum = 0;
    for (let k = 0; k < chunks; k++) {
      const g = bakeGround(field, k, CHUNK);
      perChunk.push(g.p.length / 9);
      sum += g.p.length / 9;
      assert.equal(g.p.length % 9, 0, `chunk ${k} vertex data is whole triangles`);
      for (const v of g.p) assert.ok(Number.isFinite(v), `chunk ${k} finite vertex`);
    }
    assert.equal(sum, whole.p.length / 9, `per-chunk triangles ${sum} vs whole ${whole.p.length / 9} (per chunk ${perChunk.join(",")})`);
    // every triangle appears once: the keys of all chunks are distinct
    const keys = new Set();
    for (let k = 0; k < chunks; k++) {
      const g = bakeGround(field, k, CHUNK);
      for (let i = 0; i < g.p.length / 9; i++) keys.add(triKey(g.p, i));
    }
    assert.equal(keys.size, sum, "no triangle is baked by two chunks");
    assert.ok(sum > 0, "the ground has triangles");
  });

  test(`${label}: each cell has exactly one owning chunk (cellChunk is -1 or a single valid index)`, () => {
    const total = railSampler(rail).total, maxK = Math.ceil(total / CHUNK);
    let owned = 0;
    for (let i = -20; i < 400; i += 3) for (let j = -20; j < 300; j += 3) {
      const c = field.cellChunk(i, j, CHUNK);
      assert.ok(Number.isInteger(c), `cellChunk integer at (${i},${j})`);
      if (c >= 0) { owned++; assert.ok(c < maxK + 1, `chunk ${c} out of range`); }
    }
    assert.ok(owned > 0, "some cells are owned by a chunk");
  });

  // ---- layers ----
  const { items } = scatterDecor({ rail, pieces: s.pieces, seed: 1, density: 1, stageId: s.id });

  test(`${label}: splitLayers is deterministic and keeps the knolls and near items in 3D`, () => {
    const a = splitLayers(items, { rail, pieces: s.pieces, field });
    const b = splitLayers(items, { rail, pieces: s.pieces, field });
    assert.deepEqual(a, b, "same input, same split");
    assert.equal(a.near.length + a.far.length <= items.length, true, "no item is invented");
    for (const it of a.near) {
      assert.ok(it.kind === "knoll" || isOnPath(it.x, it.z, rail, solidOf(s), PATH_HALF + NEAR_LAT, NEAR_LAT), `3D item ${it.kind} at (${it.x.toFixed(1)}, ${it.z.toFixed(1)}) is not near the path`);
    }
  });

  test(`${label}: no far billboard within NEAR_LAT of the path (splitLayers far list)`, () => {
    const { far } = splitLayers(items, { rail, pieces: s.pieces, field });
    assert.ok(far.length > 0, "there are far billboards");
    const bad = far.filter((f) => isOnPath(f.x, f.z, rail, solidOf(s), PATH_HALF + NEAR_LAT, NEAR_LAT));
    assert.deepEqual(bad.slice(0, 3), [], `${bad.length} billboards within NEAR_LAT`);
    for (const f of far) {
      assert.match(f.key, /^(tree[0-2]n?|mush[0-2])$/, `billboard key ${f.key}`);
      assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.z) && f.scale > 0, "finite far entry");
    }
  });

  test(`${label}: far tree billboards stand on the ground (not floating above it)`, () => {
    const { far } = splitLayers(items, { rail, pieces: s.pieces, field });
    for (const f of far.filter((q) => q.key.startsWith("tree"))) {
      const g = field.height(f.x, f.z);
      if (!g) continue;
      assert.ok(f.y <= g.h + 0.6 + EPS, `tree at (${f.x.toFixed(1)}, ${f.z.toFixed(1)}) y=${f.y.toFixed(2)} above ground ${g.h.toFixed(2)}`);
    }
  });

  test(`${label}: scatterTreeWall is deterministic, changes with the seed, and off the near band`, () => {
    const o = { rail, pieces: s.pieces, stageId: s.id, field };
    const a = scatterTreeWall({ ...o, seed: 1 });
    const b = scatterTreeWall({ ...o, seed: 1 });
    assert.deepEqual(a, b, "same seed, same wall");
    assert.ok(a.length > 100, `wall has ${a.length} trees`);
    const c = scatterTreeWall({ ...o, seed: 2 });
    assert.notDeepEqual(a.map((q) => [q.x, q.z]), c.map((q) => [q.x, q.z]), "another seed gives another wall");
    assert.deepEqual(scatterTreeWall({ ...o, seed: 1, density: 0 }), [], "density 0 gives no wall");
    const bad = a.filter((q) => isOnPath(q.x, q.z, rail, solidOf(s), PATH_HALF + NEAR_LAT, NEAR_LAT));
    assert.deepEqual(bad.slice(0, 3), [], `${bad.length} wall trees within NEAR_LAT of the path`);
    let onGround = 0;
    for (const q of a.slice(0, 400)) {
      const g = field.height(q.x, q.z);
      if (g) { onGround++; assert.ok(Math.abs(q.y - (g.h - 0.2)) < 1e-6, `wall tree base ${q.y} is not on the ground ${g.h}`); }
    }
    assert.ok(onGround > 0, "some wall trees were checked against the ground");
    assert.ok(WALL_TO > WALL_FROM, "wall band is non-empty");
  });
}

// ---- sprite atlas and bands (pure) ----

test("buildForestAtlas: 1024 x 1024 RGBA, nine cells, every cell has visible pixels, result is cached", () => {
  const atlas = buildForestAtlas();
  assert.equal(atlas.w, ATLAS_SIZE);
  assert.equal(atlas.h, ATLAS_SIZE);
  assert.equal(atlas.data.length, ATLAS_SIZE * ATLAS_SIZE * 4, "RGBA byte count");
  assert.deepEqual(Object.keys(atlas.cells).sort(), ["mush0", "mush1", "mush2", "tree0", "tree0n", "tree1", "tree1n", "tree2", "tree2n"]);
  for (const [key, c] of Object.entries(atlas.cells)) {
    assert.ok(c.u0 >= 0 && c.u1 <= 1 && c.v0 >= 0 && c.v1 <= 1 && c.u0 < c.u1 && c.v0 < c.v1, `${key} uv rectangle in range`);
    assert.ok(c.w > 0 && c.h > 0 && Number.isFinite(c.y0), `${key} metre size`);
    let visible = 0;
    for (let y = c.px.y; y < c.px.y + c.px.h; y++) for (let x = c.px.x; x < c.px.x + c.px.w; x++) if (atlas.data[(y * ATLAS_SIZE + x) * 4 + 3] > 0) visible++;
    assert.ok(visible > 50, `${key} has ${visible} visible pixels`);
  }
  assert.equal(buildForestAtlas(), atlas, "second call returns the cached atlas");
});

test("buildBand: 1024 x 256 RGBA with a solid bottom strip, cached per options", () => {
  const atlas = buildForestAtlas();
  const band = buildBand(atlas, { seed: 1, tint: [0.5, 0.6, 0.55], mist: 0.5 });
  assert.equal(band.w, 1024);
  assert.equal(band.h, 256);
  assert.equal(band.data.length, 1024 * 256 * 4, "RGBA byte count");
  const solidRows = Math.round(256 * BAND_SOLID);
  for (let y = 0; y < solidRows; y++) for (let x = 0; x < 1024; x += 7) {
    assert.equal(band.data[(y * 1024 + x) * 4 + 3], 255, `solid strip alpha at row ${y}, x ${x}`);
  }
  let visible = 0;
  for (let i = 3; i < band.data.length; i += 4) if (band.data[i] > 0) visible++;
  assert.ok(visible > solidRows * 1024, "the treeline has pixels above the solid strip");
  assert.equal(buildBand(atlas, { seed: 1, tint: [0.5, 0.6, 0.55], mist: 0.5 }), band, "same options, cached");
  const other = buildBand(atlas, { seed: 2, tint: [0.5, 0.6, 0.55], mist: 0.5 });
  assert.notEqual(other, band, "another seed is another band");
});
