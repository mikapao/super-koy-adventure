// T51 checks for the river under the gaps (2D water). Pure (no Babylon, no DOM, so the whole file runs under plain
// node --test). Covers:
//   - textures/water.js buildWaterTexture: 256 x 256 RGBA, finite colours (inside the palette), soft blues, seamless
//   - decor/ground.js water heights: height().water sits GROUND.WATER_DROP (5 m) below the rail, gapPoints strips
//     sit NARROW_DROP (0.5 m) below the rail in narrow slots and WATER_DROP below it in wide ones; all above killY
//   - decor/ground.js bakeWater: finite geometry, quads at the water heights, and no water quad on walkable ground
// The stages are the same three as tests/t35-natural-path.test.mjs; two synthetic fields (a narrow and a wide gap in
// one rail) make sure both river depths are checked even where a stage has no narrow slot.
// Run: node --test tests/t51-water.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { buildWaterTexture, WATER_W, WATER_TILE, DEFAULT_WATER } from "../src/world/textures/water.js";
import { createGroundField, bakeWater, GROUND } from "../src/world/decor/ground.js";
import { createWalkTest } from "../src/world/decor/edging.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const IDS = ["m2a-test", "m2b-demo", "sections-demo"];
const STAGES = IDS.map((id) => assembleStage(read(`../public/stages/${id}.json`)));
const CHUNK = 40;   // CHUNK_SIZE in src/world/chunks.js (not imported here: that module needs Babylon)
const EPS = 1e-6;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// ---------------------------------------------------------------- texture (pure)

const tex = buildWaterTexture();

test("water texture: 256 x 256 RGBA, every alpha 255, Uint8Array pixels", () => {
  assert.equal(WATER_W, 256);
  assert.equal(tex.w, 256);
  assert.equal(tex.h, 256);
  assert.ok(tex.data instanceof Uint8Array, "Uint8Array pixels");
  assert.equal(tex.data.length, 256 * 256 * 4, "RGBA byte count");
  for (let i = 3; i < tex.data.length; i += 4) if (tex.data[i] !== 255) assert.fail(`alpha ${tex.data[i]} at byte ${i}`);
});

test("water texture: colours are finite and inside the painted palette (no NaN, no black pixels)", () => {
  // A NaN written into a Uint8Array becomes 0, which is below every palette channel, so this catches it.
  const pal = Object.values(DEFAULT_WATER).map(hex);
  const lo = [0, 1, 2].map((c) => Math.min(...pal.map((p) => p[c])) - 1);
  const hi = [0, 1, 2].map((c) => Math.max(...pal.map((p) => p[c])) + 1);
  const bad = [];
  const seen = new Set();
  for (let p = 0; p < tex.w * tex.h; p++) {
    for (let c = 0; c < 3; c++) {
      const v = tex.data[p * 4 + c];
      if (!Number.isInteger(v) || v < lo[c] || v > hi[c]) { bad.push(`pixel ${p} channel ${c} = ${v}`); break; }
    }
    if (bad.length) continue;
    seen.add(`${tex.data[p * 4]},${tex.data[p * 4 + 1]},${tex.data[p * 4 + 2]}`);
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} pixels outside the palette`);
  assert.ok(seen.size > 50, `only ${seen.size} distinct colours (a flat fill would fail this)`);
  console.log(`# water texture: ${seen.size} distinct colours, palette hull ${lo.join(",")} .. ${hi.join(",")}`);
});

test("water texture: soft blues (green above red, blue above green on average), calm (no hard flash)", () => {
  let r = 0, g = 0, b = 0, n = tex.w * tex.h;
  let maxLum = 0;
  for (let p = 0; p < n; p++) {
    const R = tex.data[p * 4], G = tex.data[p * 4 + 1], B = tex.data[p * 4 + 2];
    r += R; g += G; b += B;
    maxLum = Math.max(maxLum, 0.3 * R + 0.59 * G + 0.11 * B);
  }
  r /= n; g /= n; b /= n;
  const foam = hex(DEFAULT_WATER.foam), foamLuma = 0.3 * foam[0] + 0.59 * foam[1] + 0.11 * foam[2];
  console.log(`# water texture mean colour r ${r.toFixed(0)} g ${g.toFixed(0)} b ${b.toFixed(0)}, brightest pixel luma ${maxLum.toFixed(0)} (foam ${foamLuma.toFixed(0)})`);
  assert.ok(r < g && g < b, `mean colour not blue-ish: r ${r.toFixed(1)} g ${g.toFixed(1)} b ${b.toFixed(1)}`);
  // calm: no pixel is brighter than the palette's foam colour (the glints never go past it)
  assert.ok(maxLum <= foamLuma + 1, `brightest pixel luma ${maxLum.toFixed(0)} is above the foam colour ${foamLuma.toFixed(0)}`);
});

// Seamless: a tile repeats with no seam, so the step from the last column to the first (and last row to first) should be
// no bigger than a normal step between neighbouring pixels. Measured as the mean absolute channel step.
test("water texture: seamless in both directions (the wrap step is no bigger than an ordinary neighbour step)", () => {
  const W = tex.w, H = tex.h;
  const px = (x, y, c) => tex.data[(y * W + x) * 4 + c];
  const step = (ax, ay, bx, by) => { let s = 0; for (let c = 0; c < 3; c++) s += Math.abs(px(ax, ay, c) - px(bx, by, c)); return s / 3; };
  let inX = 0, inY = 0, seamX = 0, seamY = 0;
  for (let y = 0; y < H; y++) { seamX += step(W - 1, y, 0, y); for (let x = 0; x < W - 1; x++) inX += step(x, y, x + 1, y); }
  for (let x = 0; x < W; x++) { seamY += step(x, H - 1, x, 0); for (let y = 0; y < H - 1; y++) inY += step(x, y, x, y + 1); }
  const meanInX = inX / (W * (W - 1)), meanInY = inY / (H * (H - 1));
  const meanSeamX = seamX / H, meanSeamY = seamY / W;
  console.log(`# water texture seam: x step ${meanSeamX.toFixed(2)} (interior ${meanInX.toFixed(2)}), y step ${meanSeamY.toFixed(2)} (interior ${meanInY.toFixed(2)})`);
  assert.ok(meanSeamX <= 1.5 * meanInX + 1, `horizontal seam step ${meanSeamX.toFixed(2)} vs interior ${meanInX.toFixed(2)}`);
  assert.ok(meanSeamY <= 1.5 * meanInY + 1, `vertical seam step ${meanSeamY.toFixed(2)} vs interior ${meanInY.toFixed(2)}`);
});

test("water texture: cached per colours; another palette gives another texture; tile size is 10 m", () => {
  assert.equal(buildWaterTexture(), tex, "same colours: cached");
  const other = buildWaterTexture({ ...DEFAULT_WATER, deep: "#2c6fa8" });
  assert.notEqual(other, tex, "other colours: another texture");
  assert.equal(WATER_TILE, 10);
});

// ---------------------------------------------------------------- water heights and geometry (per stage + synthetic)

// Points every `step` m along the rail polyline (x, y, z), including the vertices.
function railSamples(rail, step = 0.5) {
  const out = [];
  for (let i = 0; i < rail.length - 1; i++) {
    const a = rail[i], b = rail[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-9) continue;
    for (let u = 0; u <= len; u += step) {
      const f = u / len;
      out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f });
    }
  }
  return out;
}

// The checks for one stage (or synthetic field): heights, gap strips, and every chunk's bakeWater output.
function checkWater(label, rail, pieces, killY) {
  const field = createGroundField({ rail: rail.map((p) => [p.x, p.y || 0, p.z]), pieces, killY });
  assert.ok(field.ok, `${label}: ground field has rail segments`);
  const walk = createWalkTest(pieces);
  const bad = { heights: [], strips: [], quads: [], finite: [], onWalkable: [], depth: [], killY: [] };
  let heightSamples = 0, quadCount = 0, narrowStrips = 0, wideStrips = 0, underPath = 0;

  // 1. height().water: 5 m below the walkable (rail) height, above killY
  for (const p of railSamples(rail, 0.5)) {
    const h = field.height(p.x, p.z);
    if (!h) continue;
    heightSamples++;
    if (Math.abs(h.water - (h.y - GROUND.WATER_DROP)) > EPS) bad.heights.push(`(${p.x.toFixed(1)}, ${p.z.toFixed(1)}) water ${h.water.toFixed(2)} vs rail ${h.y.toFixed(2)} - ${GROUND.WATER_DROP}`);
    if (!(h.water < h.y)) bad.heights.push(`(${p.x.toFixed(1)}, ${p.z.toFixed(1)}) water ${h.water.toFixed(2)} not below rail ${h.y.toFixed(2)}`);
    if (!(h.water > killY)) bad.killY.push(`(${p.x.toFixed(1)}, ${p.z.toFixed(1)}) water ${h.water.toFixed(2)} at or below killY ${killY}`);
  }

  // 2. gap strips: 0.5 m below the rail in narrow slots, 5 m below in wide ones
  const total = field.total;
  const gaps = field.gapPoints(0, total + 1, 0.4);
  for (const g of gaps) {
    const drop = g.narrow ? GROUND.NARROW_DROP : GROUND.WATER_DROP;
    if (g.narrow) narrowStrips++; else wideStrips++;
    const y = g.y - drop;
    if (!(y < g.y)) bad.strips.push(`gap point (${g.x.toFixed(1)}, ${g.z.toFixed(1)}) river ${y.toFixed(2)} not below rail ${g.y.toFixed(2)}`);
    if (!(y > killY)) bad.killY.push(`gap point (${g.x.toFixed(1)}, ${g.z.toFixed(1)}) river ${y.toFixed(2)} at or below killY ${killY}`);
  }

  // 3. bakeWater per chunk: finite, consistent array sizes, quads at water heights, none on walkable ground
  const chunks = Math.max(1, Math.ceil(total / CHUNK - 1e-9));
  const keys = new Set();
  for (let c = 0; c < chunks; c++) {
    const out = bakeWater(field, c, CHUNK, WATER_TILE);
    const { p, n, uv, quads } = out;
    if (p.length % 18 !== 0) bad.finite.push(`chunk ${c}: ${p.length} position values, not whole quads`);
    if (n.length !== p.length) bad.finite.push(`chunk ${c}: normals ${n.length} vs positions ${p.length}`);
    if (uv.length !== (p.length / 3) * 2) bad.finite.push(`chunk ${c}: uvs ${uv.length} for ${p.length / 3} vertices`);
    if (quads * 18 !== p.length) bad.finite.push(`chunk ${c}: quads ${quads} vs positions ${p.length}`);
    for (const arr of [p, n, uv]) for (const v of arr) if (!Number.isFinite(v)) { bad.finite.push(`chunk ${c}: non-finite value ${v}`); break; }
    for (let i = 0; i < n.length; i += 3) if (n[i] !== 0 || n[i + 1] !== 1 || n[i + 2] !== 0) { bad.finite.push(`chunk ${c}: normal not up`); break; }
    quadCount += quads;
    for (let i = 0; i < p.length; i += 3) keys.add(`${p[i].toFixed(6)},${p[i + 1].toFixed(6)},${p[i + 2].toFixed(6)}`);
    for (let q = 0; q < quads; q++) {
      const v = [];
      for (let k = 0; k < 6; k++) { const o = (q * 6 + k) * 3; v.push([p[o], p[o + 1], p[o + 2]]); }
      const cx = v.reduce((s, a) => s + a[0], 0) / 6, cz = v.reduce((s, a) => s + a[2], 0) / 6, cy = v[0][1];
      for (const a of v) {
        const h = field.height(a[0], a[2]);
        if (!h) continue;
        const d = h.y - a[1];   // how far the river sits below the rail here
        if (d < GROUND.NARROW_DROP - 1e-3 || d > GROUND.WATER_DROP + 1e-3) bad.depth.push(`chunk ${c} quad ${q}: river ${d.toFixed(2)} m below the rail`);
        if (!(a[1] > killY)) bad.killY.push(`chunk ${c} quad ${q}: river at ${a[1].toFixed(2)} at or below killY ${killY}`);
      }
      // "sits on walkable ground" = the water is at a walkable surface's height. The check is on the water height, at the
      // centre and at every corner. A cell that straddles a path end can have its centre under the path: its water is
      // then 5 m (or 0.5 m) under the path floor, which hides it, so that is counted in `underPath`, not a failure.
      if (walk(cx, cz, cy)) bad.onWalkable.push(`chunk ${c} quad ${q} centre (${cx.toFixed(1)}, ${cz.toFixed(1)}) is walkable at the water height ${cy.toFixed(2)}`);
      for (const a of v) if (walk(a[0], a[2], a[1])) bad.onWalkable.push(`chunk ${c} quad ${q} corner (${a[0].toFixed(1)}, ${a[2].toFixed(1)}) is walkable at the water height ${a[1].toFixed(2)}`);
      const h = field.height(cx, cz);
      if (h && walk(cx, cz, h.y)) underPath++;
    }
  }
  console.log(`# ${label}: ${heightSamples} rail samples, ${gaps.length} gap points (${narrowStrips} narrow, ${wideStrips} wide), ${quadCount} water quads in ${chunks} chunks (${underPath} with the centre under the path, hidden by its floor)`);
  return { bad, heightSamples, quadCount, narrowStrips, wideStrips, keys, field, gaps, underPath };
}

const results = {};
for (const s of STAGES) {
  test(`${s.id}: river heights (5 m below the walk height, 0.5 m in narrow slots) and bakeWater geometry are finite, sit above killY, and no water quad is on walkable ground`, () => {
    const r = checkWater(s.id, s.rail, s.pieces.filter((p) => !p.barrier && !p.seam), s.killY);
    results[s.id] = r;
    assert.ok(r.heightSamples > 100, `${r.heightSamples} rail samples with ground`);
    assert.deepEqual(r.bad.heights.slice(0, 5), [], `${r.bad.heights.length} water height problems`);
    assert.deepEqual(r.bad.strips.slice(0, 5), [], `${r.bad.strips.length} river strip problems`);
    assert.deepEqual(r.bad.depth.slice(0, 5), [], `${r.bad.depth.length} river depth problems (want 0.5..5 m below the rail)`);
    assert.deepEqual(r.bad.killY.slice(0, 5), [], `${r.bad.killY.length} water samples at or below killY`);
    assert.deepEqual(r.bad.finite.slice(0, 5), [], `${r.bad.finite.length} bakeWater problems`);
    assert.deepEqual(r.bad.onWalkable.slice(0, 5), [], `${r.bad.onWalkable.length} water quads on walkable ground`);
  });
}

test("stages (all three): there is river to check (gaps with water, quads from bakeWater), and the constants are the designed ones", () => {
  const quads = Object.values(results).reduce((a, r) => a + r.quadCount, 0);
  const gaps = Object.values(results).reduce((a, r) => a + r.gaps.length, 0);
  assert.ok(gaps > 0, "no gap points in any stage");
  assert.ok(quads > 0, "bakeWater made no water quad in any stage");
  assert.equal(GROUND.WATER_DROP, 5, "wide water 5 m below the rail");
  assert.equal(GROUND.NARROW_DROP, 0.5, "narrow slot water 0.5 m below the rail");
  console.log(`# stages: ${gaps} gap points, ${quads} water quads in total`);
});

// Synthetic: one rail at y = 2 with a 1.6 m slot (narrow) and a 6 m gap (wide), so both depths are always exercised.
const SYN_RAIL = [{ x: 0, y: 2, z: 0 }, { x: 0, y: 2, z: 100 }];
const synFloor = (z0, z1) => ({ type: "box", x: 0, y: 2, z: (z0 + z1) / 2, w: 6, h: 0.2, d: z1 - z0 });
const SYN_PIECES = [synFloor(0, 20), synFloor(21.6, 50), synFloor(56, 100)];   // slot 20..21.6, gap 50..56
test("synthetic slots (1.6 m narrow and 6 m wide, path at y 2): river 0.5 m below in the narrow slot, 5 m below in the wide gap, geometry finite", () => {
  const r = checkWater("synthetic slots", SYN_RAIL, SYN_PIECES, -8);
  assert.ok(r.narrowStrips > 0, "the synthetic narrow slot made a narrow gap point");
  assert.ok(r.wideStrips > 0, "the synthetic wide gap made a wide gap point");
  assert.ok(r.quadCount > 0, "bakeWater made water quads for the synthetic gap");
  const narrowY = r.gaps.filter((g) => g.narrow).map((g) => g.y - GROUND.NARROW_DROP);
  const wideY = r.gaps.filter((g) => !g.narrow).map((g) => g.y - GROUND.WATER_DROP);
  assert.ok(narrowY.every((y) => Math.abs(y - 1.5) < EPS), `narrow river heights ${narrowY.slice(0, 3)}, want 1.5`);
  assert.ok(wideY.every((y) => Math.abs(y + 3) < EPS), `wide river heights ${wideY.slice(0, 3)}, want -3`);
  assert.deepEqual(r.bad.strips.slice(0, 5), []);
  assert.deepEqual(r.bad.depth.slice(0, 5), [], `${r.bad.depth.length} river depth problems`);
  assert.deepEqual(r.bad.onWalkable.slice(0, 5), [], `${r.bad.onWalkable.length} water quads on walkable ground`);
  assert.deepEqual(r.bad.finite.slice(0, 5), [], `${r.bad.finite.length} bakeWater problems`);
});
