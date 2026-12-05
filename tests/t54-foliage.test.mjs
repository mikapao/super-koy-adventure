// T54: the shared procedural foliage texture (src/world/textures/foliage.js) and the leaf UVs of the canopy geometry
// (src/world/decor/models.js). Pure: no Babylon, no DOM. Checks the 64 x 64 size, finite 0-255 channels, a small set of
// greens (G > R and G > B), seamless edges in u and v, the mean colour, the FOLIAGE_FLAG and tile constants, and that
// leaf-flagged vertices carry v > 1500 (the light plugin's foliage range).
// Run: node --test tests/t54-foliage.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildFoliageTexture, FOLIAGE_W, FOLIAGE_H, FOLIAGE_FLAG, FOLIAGE_TILE_CANOPY, FOLIAGE_TILE_HEDGE,
} from "../src/world/textures/foliage.js";
import { geo, blob, leafUVs } from "../src/world/decor/models.js";

const tex = buildFoliageTexture();
const W = tex.w, H = tex.h, D = tex.data;
const px = (x, y) => { const o = (y * W + x) * 4; return [D[o], D[o + 1], D[o + 2]]; };
const diff = (a, b) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;

test("texture is 64 x 64 with RGBA data of that size", () => {
  assert.equal(FOLIAGE_W, 64);
  assert.equal(FOLIAGE_H, 64);
  assert.equal(tex.w, 64);
  assert.equal(tex.h, 64);
  assert.equal(D.length, 64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++) assert.equal(D[i * 4 + 3], 255, `alpha at texel ${i}`);
});

test("every channel is finite and in 0-255", () => {
  for (let i = 0; i < D.length; i++) {
    assert.ok(Number.isFinite(D[i]), `channel ${i} finite`);
    assert.ok(D[i] >= 0 && D[i] <= 255, `channel ${i} = ${D[i]} in range`);
  }
});

test("only a small set of greens, all with G > R and G > B", () => {
  const colours = new Set();
  for (let i = 0; i < W * H; i++) {
    const c = px(i % W, Math.floor(i / W));
    colours.add(c.join(","));
    assert.ok(c[1] > c[0], `G > R at texel ${i}: ${c}`);
    assert.ok(c[1] > c[2], `G > B at texel ${i}: ${c}`);
  }
  assert.ok(colours.size >= 2, `pattern has more than one colour (${colours.size})`);
  assert.ok(colours.size <= 8, `at most 8 distinct colours (${colours.size})`);
});

// The wrap seam (last -> first column/row) must look like an ordinary neighbour pair:
// no more contrast than the 90th percentile of all interior pair steps (Commander review, T54).
test("tile is seamless: the wrap seams look like ordinary neighbour pairs (u and v)", () => {
  const p90 = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * 0.9)];
  const colSteps = [], rowSteps = [];
  for (let x = 0; x < W - 1; x++) { let s = 0; for (let y = 0; y < H; y++) s += diff(px(x, y), px(x + 1, y)) / H; colSteps.push(s); }
  for (let y = 0; y < H - 1; y++) { let s = 0; for (let x = 0; x < W; x++) s += diff(px(x, y), px(x, y + 1)) / W; rowSteps.push(s); }
  let seamU = 0, seamV = 0;
  for (let y = 0; y < H; y++) seamU += diff(px(W - 1, y), px(0, y)) / H;
  for (let x = 0; x < W; x++) seamV += diff(px(x, H - 1), px(x, 0)) / W;
  assert.ok(seamU <= p90(colSteps), `u seam ${seamU.toFixed(2)} <= p90 ${p90(colSteps).toFixed(2)}`);
  assert.ok(seamV <= p90(rowSteps), `v seam ${seamV.toFixed(2)} <= p90 ${p90(rowSteps).toFixed(2)}`);
});

test("mean is the average of the pixels (within 1 unit, as 0..1 values)", () => {
  assert.equal(tex.mean.length, 3);
  for (let ch = 0; ch < 3; ch++) {
    let s = 0;
    for (let i = 0; i < W * H; i++) s += D[i * 4 + ch];
    const avg = s / (W * H);
    assert.ok(Number.isFinite(tex.mean[ch]), `mean[${ch}] finite`);
    assert.ok(Math.abs(tex.mean[ch] * 255 - avg) <= 1, `mean[${ch}] ${(tex.mean[ch] * 255).toFixed(2)} vs avg ${avg.toFixed(2)}`);
  }
});

test("FOLIAGE_FLAG is 2000 and the tile sizes are positive numbers", () => {
  assert.equal(FOLIAGE_FLAG, 2000);
  for (const t of [FOLIAGE_TILE_CANOPY, FOLIAGE_TILE_HEDGE]) {
    assert.equal(typeof t, "number");
    assert.ok(Number.isFinite(t) && t > 0, `tile ${t} positive`);
  }
});

test("leafUVs: leaf-flagged triangle uvs have v > 1500 and are finite", () => {
  const g = geo([0, 0]);
  const a = [0, 0, 0], b = [1.2, 0.3, 0.1], c = [0.4, 0.9, 1.1];
  const uvs = leafUVs(g, a, b, c, FOLIAGE_TILE_CANOPY);
  assert.equal(uvs.length, 3);
  for (const [u, v] of uvs) {
    assert.ok(Number.isFinite(u) && Number.isFinite(v), "finite uv");
    assert.ok(v > 1500, `v ${v} > 1500`);
  }
  assert.equal(leafUVs(geo(), a, b, c, FOLIAGE_TILE_CANOPY), null, "no uv geometry gives null");
});

test("blob with the leaf option: every vertex uv.v > 1500 and finite; without it, not foliage", () => {
  const withLeaf = geo([0, 0]);
  blob(withLeaf, [2.7, 1.15, 2.7], [0, 4.6, 0], "#3fcf8e", { sides: 8, stacks: 3, leaf: FOLIAGE_TILE_CANOPY });
  const nVerts = withLeaf.p.length / 3;
  assert.ok(nVerts > 0, "blob has vertices");
  assert.equal(withLeaf.uv.length, nVerts * 2, "two uv values per vertex");
  for (let i = 0; i < nVerts; i++) {
    const u = withLeaf.uv[i * 2], v = withLeaf.uv[i * 2 + 1];
    assert.ok(Number.isFinite(u) && Number.isFinite(v), `vertex ${i} uv finite`);
    assert.ok(v > 1500, `vertex ${i} uv.v ${v} > 1500`);
  }

  const plain = geo([0, 0]);
  blob(plain, [1, 1, 1], [0, 0, 0], "#3fcf8e", { sides: 6, stacks: 2 });
  for (let i = 0; i < plain.p.length / 3; i++) {
    assert.ok(plain.uv[i * 2 + 1] < 1500, `plain blob vertex ${i} is not foliage`);
  }
});
