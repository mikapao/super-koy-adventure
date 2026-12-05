// T53: the shared procedural wood texture (src/world/textures/wood.js) and the wood UVs of the decor and edging geometry.
// Pure: no Babylon, no DOM. Checks the texture size, seamless edges in u and v (the wrap step is no harsher than any
// step inside the texture), finite colours, the flat mean-colour 5x5 block at the neutral UV, the warm brown range
// (r > g > b on average), frustum wood uvs (trunk uv.v >= WOOD_FLAG) and growth-ring caps, and edging logs with uvs.
// Run: node --test tests/t53-wood.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildWoodTexture, WOOD_W, WOOD_H, WOOD_FLAG, WOOD_NEUTRAL_UV, DEFAULT_WOOD, WOOD_U, WOOD_V } from "../src/world/textures/wood.js";
import { hex } from "../src/world/textures/trail.js";
import { NEUTRAL_UV as GROUND_NEUTRAL_UV } from "../src/world/textures/ground.js";
import { geo, frustum, decorTemplate, rgb } from "../src/world/decor/models.js";
import { createRibbon } from "../src/world/ribbon.js";
import { edgingLayout, edgingGeometry } from "../src/world/decor/edging.js";

const tex = buildWoodTexture();
const W = tex.w, H = tex.h, D = tex.data;
const px = (x, y) => { const o = (y * W + x) * 4; return [D[o], D[o + 1], D[o + 2]]; };
const diff = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

// Largest colour step between neighbouring texels inside the texture (not across the wrap).
function maxInteriorStep() {
  let m = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W - 1; x++) m = Math.max(m, diff(px(x, y), px(x + 1, y)));
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) m = Math.max(m, diff(px(x, y), px(x, y + 1)));
  return m;
}

test("texture is 128 x 64 with RGBA data of that size", () => {
  assert.equal(W, 128);
  assert.equal(H, 64);
  assert.equal(WOOD_W, 128);
  assert.equal(WOOD_H, 64);
  assert.equal(D.length, W * H * 4);
});

test("texture is seamless in u: the wrap step (col W-1 to col 0) is no harsher than any interior step", () => {
  const lim = maxInteriorStep();
  let worst = 0;
  for (let y = 0; y < H; y++) worst = Math.max(worst, diff(px(W - 1, y), px(0, y)));
  assert.ok(worst <= lim, `wrap step ${worst} exceeds interior max ${lim}`);
});

test("texture is seamless in v: the wrap step (row H-1 to row 0) is no harsher than any interior step", () => {
  const lim = maxInteriorStep();
  let worst = 0;
  for (let x = 0; x < W; x++) worst = Math.max(worst, diff(px(x, H - 1), px(x, 0)));
  assert.ok(worst <= lim, `wrap step ${worst} exceeds interior max ${lim}`);
});

test("texture colours are finite bytes, alpha opaque, and inside the palette range", () => {
  const pal = DEFAULT_WOOD.map(hex);
  const lo = [0, 1, 2].map((c) => Math.min(...pal.map((p) => p[c])));
  const hi = [0, 1, 2].map((c) => Math.max(...pal.map((p) => p[c])));
  for (let i = 0; i < W * H; i++) {
    for (let c = 0; c < 3; c++) {
      const v = D[i * 4 + c];
      assert.ok(Number.isInteger(v) && v >= 0 && v <= 255, `texel ${i} channel ${c} = ${v}`);
      assert.ok(v >= lo[c] && v <= hi[c] || v === Math.round(tex.mean[c] * 255), `texel ${i} channel ${c} = ${v} outside palette`);
    }
    assert.equal(D[i * 4 + 3], 255, `texel ${i} alpha`);
  }
  assert.ok(tex.mean.every((m) => Number.isFinite(m) && m >= 0 && m <= 1), `mean ${tex.mean}`);
});

test("the 5 x 5 block around texel (4,4) is flat, equal to mean, and WOOD_NEUTRAL_UV points into it", () => {
  const m = tex.mean.map((c) => Math.round(c * 255));
  for (let y = 2; y <= 6; y++) for (let x = 2; x <= 6; x++) {
    assert.deepEqual(px(x, y), m, `block texel (${x},${y})`);
  }
  // neutral UV is the centre of that block (texel 4,4 centre)
  assert.equal(Math.floor(WOOD_NEUTRAL_UV[0] * W), 4);
  assert.equal(Math.floor(WOOD_NEUTRAL_UV[1] * H), 4);
});

test("warm brown: mean colour has r > g > b", () => {
  const [r, g, b] = tex.mean;
  assert.ok(r > g && g > b, `mean rgb ${tex.mean}`);
  assert.ok(r > 0.3 && r < 0.9, `red ${r}`);
});

test("warm brown: most texels have r > g > b (not only the mean)", () => {
  let warm = 0;
  for (let i = 0; i < W * H; i++) {
    const c = [D[i * 4], D[i * 4 + 1], D[i * 4 + 2]];
    if (c[0] > c[1] && c[1] > c[2]) warm++;
  }
  assert.ok(warm / (W * H) > 0.95, `warm texel share ${(warm / (W * H)).toFixed(3)}`);
});

test("the texture is cached per colours (same object for the default palette)", () => {
  assert.equal(buildWoodTexture(), buildWoodTexture());
});

test("wood constants: WOOD_FLAG is 1000 and metres per tile are positive", () => {
  assert.equal(WOOD_FLAG, 1000);
  assert.ok(WOOD_U > 0 && WOOD_V > 0);
});

test("frustum with wood: side uvs carry uv.v >= WOOD_FLAG, u runs along the axis, the uv array matches the vertices", () => {
  const g = geo(GROUND_NEUTRAL_UV, WOOD_FLAG);
  frustum(g, { r0: 0.55, r1: 0.32, y0: -0.4, y1: 4.6, c0: "#6f4a38", c1: "#9c6d4e", sides: 7, wood: true });
  const nv = g.p.length / 3;
  assert.ok(g.uv, "geometry has uv");
  assert.equal(g.uv.length, nv * 2, "two uv floats per vertex");
  assert.ok(g.uv.every(Number.isFinite), "all uv finite");
  let flagged = 0;
  for (let v = 0; v < nv; v++) if (g.uv[v * 2 + 1] >= WOOD_FLAG) flagged++;
  assert.equal(flagged, nv, "every trunk side vertex is wood (v >= WOOD_FLAG)");
  // along the axis the u goes from 0 to len / WOOD_U (trunk length 5 m)
  const us = Array.from({ length: nv }, (_, v) => g.uv[v * 2]);
  assert.ok(Math.min(...us) < 1e-9, "u starts at the bottom of the trunk");
  assert.ok(Math.max(...us) > 2, `u reaches the top (${Math.max(...us).toFixed(2)})`);
});

test("frustum without wood gives neutral uvs (no flag)", () => {
  const g = geo(GROUND_NEUTRAL_UV, WOOD_FLAG);
  frustum(g, { r0: 0.5, r1: 0.3, y0: 0, y1: 2, c0: "#6f4a38", c1: "#9c6d4e", sides: 6, wood: false, cap: true });
  const nv = g.p.length / 3;
  for (let v = 0; v < nv; v++) {
    assert.equal(g.uv[v * 2], GROUND_NEUTRAL_UV[0]);
    assert.equal(g.uv[v * 2 + 1], GROUND_NEUTRAL_UV[1]);
  }
});

test("frustum with capRings draws the top cap as growth rings in the two cap colours (not wood)", () => {
  const light = rgb("#e3c9a8"), dark = rgb("#c9a487");
  const g = geo(GROUND_NEUTRAL_UV, WOOD_FLAG);
  frustum(g, { r0: 0.3, r1: 0.3, y0: 0, y1: 0.5, c0: "#6f4a38", c1: "#9c6d4e", sides: 7, cap: true, wood: true, capRings: [light, dark] });
  const nv = g.p.length / 3;
  // Cap ring vertices face straight up (shade factor 1), so their colours are exactly the ring colours. The side wall's
  // top rim also lies at y = 0.5 but is wood (it carries the rim colour c1), so only the ring-coloured vertices are checked.
  const key = (c) => c.map((x) => x.toFixed(4)).join(",");
  const ringKeys = new Set([key(light), key(dark)]);
  const capCols = new Set();
  let ringVerts = 0;
  for (let v = 0; v < nv; v++) {
    if (Math.abs(g.p[v * 3 + 1] - 0.5) > 1e-9) continue;
    const ck = key([g.c[v * 4], g.c[v * 4 + 1], g.c[v * 4 + 2]]);
    if (!ringKeys.has(ck)) continue;
    ringVerts++;
    capCols.add(ck);
    assert.equal(g.uv[v * 2 + 1] >= WOOD_FLAG, false, `ring vertex ${v} must not be wood`);
  }
  assert.ok(ringVerts >= 7 * 3 * 3, `ring triangles present (${ringVerts} ring vertices)`);
  for (const w of ringKeys) assert.ok(capCols.has(w), `ring colour ${w} present on the cap`);
});

test("decor tree trunk (variant 0 puff) has wood uvs with uv.v >= WOOD_FLAG on its trunk", () => {
  const t = decorTemplate("tree", 0).solid;
  assert.ok(t.uv, "solid geometry carries uv");
  assert.equal(t.uv.length, (t.p.length / 3) * 2);
  let wood = 0, neutral = 0;
  for (let v = 0; v < t.p.length / 3; v++) {
    if (t.uv[v * 2 + 1] >= WOOD_FLAG) wood++;
    else neutral++;
  }
  assert.ok(wood > 0, "some wood vertices (trunk, root flare)");
  assert.ok(neutral > 0, "some non-wood vertices (canopy)");
});

test("edging geometry of a closed straight log stretch carries uv: wood on logs and stumps, neutral elsewhere", () => {
  const def = { points: [{ x: 0, z: 0 }, { x: 60, z: 0 }], width: 4, y: 0 };
  const rb = createRibbon(def);
  assert.ok(rb, "ribbon built");
  const part = { rb, s0: 0, s1: rb.length, samples: [], bridge: false };
  const kinds = new Set([...edgingLayout(rb, 1), ...edgingLayout(rb, -1)].map((e) => e.kind));
  assert.ok(kinds.has("log") || kinds.has("stump"), `a log or stump on the stretch: ${[...kinds].join(", ")}`);
  const g = edgingGeometry(part);
  const nv = g.p.length / 3;
  assert.ok(nv > 0, "edging has vertices");
  assert.ok(g.uv, "edging geometry carries uv");
  assert.equal(g.uv.length, nv * 2);
  assert.ok(g.uv.every(Number.isFinite), "edging uv finite");
  let wood = 0;
  for (let v = 0; v < nv; v++) {
    const u = g.uv[v * 2], w = g.uv[v * 2 + 1];
    if (Math.abs(u - WOOD_NEUTRAL_UV[0]) > 1e-9 || Math.abs(w - WOOD_NEUTRAL_UV[1]) > 1e-9) wood++;
  }
  assert.ok(wood > 0, "some edging vertices are wood (logs, stumps)");
  assert.ok(wood < nv, "some edging vertices are neutral (hedges, rocks, moss)");
});
