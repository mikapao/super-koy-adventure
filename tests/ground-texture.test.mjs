// T37: the painted forest-floor texture (src/world/textures/ground.js) and its world-space UVs (decor/ground.js groundUVs).
// Pure: no Babylon, no DOM. Checks tile size, seamless edges, the neutral white texel, palette range, flat vs steep UVs,
// UV density on a 45-degree bank, colour division and earth pull, finite UVs on a real stage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGroundTexture, GROUND_W, GROUND_TILE, NEUTRAL_UV } from "../src/world/textures/ground.js";
import { DEFAULT_TRAIL, hex } from "../src/world/textures/trail.js";
import { groundUVs, bakeGround, createGroundField } from "../src/world/decor/ground.js";
import { geo, tri } from "../src/world/decor/models.js";
import { assembleStage } from "../src/world/assemble.js";

const tex = buildGroundTexture();
const W = tex.w, H = tex.h, D = tex.data;
const px = (x, y) => { const o = (y * W + x) * 4; return [D[o], D[o + 1], D[o + 2]]; };
const diff = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

// Position of a triangle's vertices after tri(): tri() may reorder them when it flips the normal, so look up by position.
const uvAt = (g, uv, x, y, z) => {
  for (let v = 0; v < 3; v++) if (g.p[v * 3] === x && g.p[v * 3 + 1] === y && g.p[v * 3 + 2] === z) return [uv[v * 2], uv[v * 2 + 1]];
  throw new Error(`vertex (${x},${y},${z}) not found`);
};

test("texture is 256 x 256 RGBA, 8 m per tile, fully opaque", () => {
  assert.equal(GROUND_W, 256);
  assert.equal(tex.w, 256);
  assert.equal(tex.h, 256);
  assert.equal(GROUND_TILE, 8);
  assert.equal(D.length, 256 * 256 * 4);
  for (let i = 3; i < D.length; i += 4) assert.equal(D[i], 255);
});

test("tile is seamless: left/right and top/bottom edges differ no more than interior neighbours", () => {
  // average colour step between neighbouring columns (rows) in the interior, as the yardstick
  let inner = 0, innerRow = 0;
  for (let k = 0; k < 255; k++) {
    if (k < 254) {
      for (let y = 0; y < H; y++) inner += diff(px(k, y), px(k + 1, y));
      for (let x = 0; x < W; x++) innerRow += diff(px(x, k), px(x, k + 1));
    }
  }
  inner /= 254 * H; innerRow /= 254 * W;
  let seamX = 0, seamY = 0;
  for (let y = 0; y < H; y++) seamX += diff(px(W - 1, y), px(0, y));
  for (let x = 0; x < W; x++) seamY += diff(px(x, H - 1), px(x, 0));
  seamX /= H; seamY /= W;
  console.log(`seam step: x-edge ${seamX.toFixed(1)} (interior ${inner.toFixed(1)}), y-edge ${seamY.toFixed(1)} (interior ${innerRow.toFixed(1)})`);
  assert.ok(seamX <= inner * 2 + 6, `left/right seam ${seamX.toFixed(1)} vs interior ${inner.toFixed(1)}`);
  assert.ok(seamY <= innerRow * 2 + 6, `top/bottom seam ${seamY.toFixed(1)} vs interior ${innerRow.toFixed(1)}`);
});

test("texel (4, 4) is pure white (the neutral daisy used by non-ground decor)", () => {
  assert.deepEqual(px(4, 4), [255, 255, 255]);
  assert.equal(Math.floor(NEUTRAL_UV[0] * W), 4);
  assert.equal(Math.floor(NEUTRAL_UV[1] * H), 4);
});

test("colours stay in the forest trail palette range: no pure black, no neon", () => {
  // palette the texture draws from (trail colours, flowers, leaves, the yellow heart)
  const hexes = [DEFAULT_TRAIL.grass, DEFAULT_TRAIL.grassLight, DEFAULT_TRAIL.grassDark, DEFAULT_TRAIL.moss,
    DEFAULT_TRAIL.earthDark, DEFAULT_TRAIL.bankEarth, DEFAULT_TRAIL.pebbleDark, DEFAULT_TRAIL.stoneDark, DEFAULT_TRAIL.pebble,
    "#fff3d6", "#ff9ec4", "#ffe27a", "#c9a6ff", "#e8a85a", "#c9763f", "#b38ad6", "#ffd04a"];
  const rgbs = hexes.map(hex);
  const lo = [0, 1, 2].map((c) => Math.min(...rgbs.map((q) => q[c])));
  const hi = [0, 1, 2].map((c) => Math.max(...rgbs.map((q) => q[c])));
  const PAD = 16; // allows blends of two palette colours and the sunny moss mix
  let outside = 0, dark = 0, worst = null;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = px(x, y);
    if (c[0] === 255 && c[1] === 255 && c[2] === 255) continue; // the white daisy
    if (c[0] + c[1] + c[2] < 150) dark++;
    for (let k = 0; k < 3; k++) if (c[k] < lo[k] - PAD || c[k] > hi[k] + PAD) { outside++; worst = c; break; }
  }
  assert.equal(dark, 0, "no near-black pixels");
  assert.equal(outside, 0, `pixels outside the palette box (e.g. ${worst})`);
  for (let k = 0; k < 3; k++) assert.ok(tex.mean[k] > 0.2 && tex.mean[k] < 0.9, `mean channel ${k} = ${tex.mean[k].toFixed(3)}`);
});

// ---- groundUVs (decor/ground.js) ----------------------------------------------------------------------------

test("flat face gets x/z UVs (divided by the tile size)", () => {
  const g = geo();
  tri(g, [0, 0, 0], [0, 0, 8], [8, 0, 8], [0.5, 0.5, 0.5], [0, 1, 0]);
  const uv = groundUVs(g, [1, 1, 1], GROUND_TILE);
  for (const [x, y, z] of [[0, 0, 0], [0, 0, 8], [8, 0, 8]]) {
    const [u, v] = uvAt(g, uv, x, y, z);
    assert.ok(Math.abs(u - x / 8) < 1e-9 && Math.abs(v - z / 8) < 1e-9, `uv at (${x},${y},${z}) = (${u},${v})`);
  }
});

test("steep face (45-degree bank) gets along-face (z) and y UVs, not x/z", () => {
  // bank falling in +x: y = -x. Normal (0.707, 0.707, 0): steep, and it runs along z.
  const g = geo();
  tri(g, [0, 0, 0], [0, 0, 4], [4, -4, 0], [0.5, 0.5, 0.5], [1, 1, 0]);
  assert.ok(g.n[1] < 0.75, "the test face is steep");
  const uv = groundUVs(g, [1, 1, 1], GROUND_TILE);
  for (const [x, y, z] of [[0, 0, 0], [0, 0, 4], [4, -4, 0]]) {
    const [u, v] = uvAt(g, uv, x, y, z);
    assert.ok(Math.abs(u - z / 8) < 1e-9, `u = z/8 at (${x},${y},${z}), got ${u}`);
    assert.ok(Math.abs(v - y / 8) < 1e-9, `v = y/8 at (${x},${y},${z}), got ${v}`);
  }
});

test("UV density on a 45-degree bank: level vs down-slope, UV distance per metre", () => {
  // level step: 1 m along z. Slope step: (1, -1, 0), length sqrt(2) m.
  const g = geo();
  tri(g, [0, 0, 0], [0, 0, 1], [1, -1, 0], [0.5, 0.5, 0.5], [1, 1, 0]);
  const uv = groundUVs(g, [1, 1, 1], GROUND_TILE);
  const o = uvAt(g, uv, 0, 0, 0), l = uvAt(g, uv, 0, 0, 1), s = uvAt(g, uv, 1, -1, 0);
  const lvl = Math.hypot(l[0] - o[0], l[1] - o[1]);                // UV per 1 m, level
  const slope = Math.hypot(s[0] - o[0], s[1] - o[1]) / Math.SQRT2;  // UV per metre of true slope length
  const ratio = slope / lvl;
  console.log(`bank: level ${(lvl * GROUND_TILE).toFixed(3)} tile/m-scale, slope ${(slope * GROUND_TILE).toFixed(3)}, ratio ${ratio.toFixed(3)}`);
  // v = y, so one metre down the slope moves y by 1/sqrt(2) m: the slope gets ~0.71 of the level texel density
  assert.ok(ratio > 0.6 && ratio < 1.6, `slope/level UV-per-metre ratio ${ratio.toFixed(3)}`);
});

test("colours are divided by the texture mean; steep faces are pulled toward earth", () => {
  // flat face: shade is 1, so colour 0.5 divided by ref (0.5, 0.25, 1) gives (1, 2, 0.5)
  const flat = geo();
  tri(flat, [0, 0, 0], [0, 0, 8], [8, 0, 8], [0.5, 0.5, 0.5], [0, 1, 0]);
  groundUVs(flat, [0.5, 0.25, 1], GROUND_TILE);
  for (let v = 0; v < 3; v++) {
    assert.ok(Math.abs(flat.c[v * 4] - 1) < 1e-9, "red 0.5/0.5");
    assert.ok(Math.abs(flat.c[v * 4 + 1] - 2) < 1e-9, "green 0.5/0.25");
    assert.ok(Math.abs(flat.c[v * 4 + 2] - 0.5) < 1e-9, "blue 0.5/1");
  }
  // steep face (ny 0.707): earth pull = min(0.4, (0.75 - ny) * 0.8), applied to the shaded colour before dividing
  const steep = geo();
  tri(steep, [0, 0, 0], [0, 0, 4], [4, -4, 0], [0.5, 0.5, 0.5], [1, 1, 0]);
  const before = steep.c.slice();
  const earthy = Math.min(0.4, (0.75 - steep.n[1]) * 0.8), EARTH = [0.54, 0.4, 0.38];
  groundUVs(steep, [1, 1, 1], GROUND_TILE);
  for (let v = 0; v < 3; v++) for (let a = 0; a < 3; a++) {
    const want = before[v * 4 + a] + (EARTH[a] - before[v * 4 + a]) * earthy;
    assert.ok(Math.abs(steep.c[v * 4 + a] - want) < 1e-9, `steep vertex ${v} channel ${a}: ${steep.c[v * 4 + a]} want ${want}`);
  }
});

test("every UV is finite on a real stage (forest), banks and ravine sides included", () => {
  const stage = assembleStage(JSON.parse(readFileSync(new URL("../public/stages/forest.json", import.meta.url), "utf8")));
  const rail = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const field = createGroundField({ rail, pieces: stage.pieces, killY: stage.killY });
  assert.ok(field.ok, "ground field has rail segments");
  const SIZE = 40, chunks = Math.ceil(field.total / SIZE) + 1;
  let tris = 0, steepTris = 0, bad = 0;
  for (let c = 0; c < chunks; c++) {
    const g = bakeGround(field, c, SIZE, "#c9ffdc");
    if (!g.p.length) continue;
    const uv = groundUVs(g, tex.mean, GROUND_TILE);
    tris += g.p.length / 9;
    for (let t = 0; t < g.p.length / 9; t++) if (g.n[t * 9 + 1] < 0.75) steepTris++;
    for (const v of uv) if (!Number.isFinite(v)) bad++;
    for (const v of g.c) if (!Number.isFinite(v)) bad++;
  }
  console.log(`forest ground: ${tris} triangles, ${steepTris} steep`);
  assert.ok(tris > 0, "forest ground has triangles");
  assert.ok(steepTris > 0, "forest ground has steep faces to check");
  assert.equal(bad, 0, "no non-finite UV or colour value");
});
