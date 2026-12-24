// T144: the baked chocolate sponge of the Dessert Town hub's giant cake walls (src/world/dessert/spongeTex.js, hubGeo.js spongeWall and the
// matDessertSponge wiring in buildHubLook, bump.js's sponge map).
//   - the texture: deterministic, no NaN, seamless round the drum (the tile drawn with its origin moved is the same tile rolled), a height
//     channel, pores only in the sponge rows (never in a cream stripe, none within SPONGE.margin texels of a border: crisp clean borders),
//     pores darker and lower than the crumb, the cream smooth (soft streaks, no pores), the crumb a little darker toward a layer's foot;
//   - the geometry: every Tier 2 drum side band (but the frosting band) and every Tier 3 column band is on the sponge geo, none left on the
//     opaque mesh; uvs continuous round each drum (shared corners get the same u, a whole number of repeats), the same texel size all round
//     and in both directions (no stretched holes), v = y / SPONGE.h (the bands stay at their heights and their borders match the texture's);
//   - the material: one shared matDessertSponge with the bump map set before the light plugin, a warm sample, a receiving mesh, no clones.
// Run: node --test tests/dessert-sponge.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleHub } from "../src/world/dessert/hubPlan.js";
import { spongeImage, spongeRows, spongeUV, SPONGE } from "../src/world/dessert/spongeTex.js";
import { bumpFrom, BUMPS, BUMP, normalFromHeight } from "../src/world/dessert/bump.js";
import { PALETTE } from "../src/world/dessert/kit.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const hub = assembleHub(read("../public/stages/candy.json")).hub;
const img = spongeImage();
const W = img.w, H = img.h, D = img.data;
const lum = (x, y) => { const o = (y * W + (((x % W) + W) % W)) * 4; return (D[o] + D[o + 1] + D[o + 2]) / 765; };

test("sponge texture: size, deterministic, no NaN, opaque, a height per texel; a texel is about as tall as it is wide", () => {
  assert.equal(W, SPONGE.w); assert.equal(H, SPONGE.px); assert.equal(D.length, W * H * 4);
  for (let i = 0; i < W * H; i++) assert.equal(D[i * 4 + 3], 255);
  assert.ok(img.mean.every((m) => Number.isFinite(m) && m > 0.8 && m <= 1.02), `mean ${img.mean}`);
  assert.ok(img.height && img.height.length === W * H && img.height.every((h) => Number.isFinite(h) && h >= 0 && h <= 1), "a height per texel (0..1)");
  assert.deepEqual(Array.from(spongeImage().data.slice(0, 8000)), Array.from(D.slice(0, 8000)), "deterministic");
  const tu = SPONGE.m / W, tv = SPONGE.h / H;
  assert.ok(Math.abs(tu / tv - 1) < 0.03, `texel ${tu.toFixed(4)} x ${tv.toFixed(4)} m`);
});

test("sponge texture: seamless round the drum (the tile drawn with its origin moved is the original rolled over, colour and height)", () => {
  for (const dx of [W / 2, 37]) {
    const sh = spongeImage(undefined, { shift: [dx, 0] });
    let worst = 0, hw = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      for (let c = 0; c < 4; c++) worst = Math.max(worst, Math.abs(sh.data[(y * W + x) * 4 + c] - D[(y * W + ((x + dx) % W)) * 4 + c]));
      hw = Math.max(hw, Math.abs(sh.height[y * W + x] - img.height[y * W + ((x + dx) % W)]));
    }
    assert.ok(worst <= 1 && hw < 1e-6, `shift ${dx}: the rolled tile differs by ${worst} (height ${hw})`);
  }
  // and the edge columns continue like any inner pair (no seam line at u = 0)
  let edge = 0, inner = 0;
  for (let y = 0; y < H; y++) { edge += Math.abs(lum(W - 1, y) - lum(0, y)); inner += Math.abs(lum(W / 2 - 1, y) - lum(W / 2, y)); }
  assert.ok(edge < inner * 1.5 + 1, `seam ${edge.toFixed(2)} vs inner ${inner.toFixed(2)}`);
});

test("sponge texture: pores (low, dark) only in the sponge rows, clear of every cream border; the cream smooth; a crisp border", () => {
  const rows = img.rows, M = SPONGE.margin;
  assert.equal(rows.length, H);
  const kinds = new Set(rows.map((r) => r.kind));
  assert.ok(kinds.has("sponge") && kinds.has("cream"));
  // the rows match the layers (their centres)
  for (let j = 0; j < H; j++) {
    const y = ((j + 0.5) / H) * SPONGE.h, l = SPONGE.layers.find((q) => y >= q.y0 && y < q.y1);
    assert.equal(rows[j].kind, l ? l.kind : null, `row ${j} (y ${y.toFixed(2)})`);
  }
  // pores: texels well under their row's crumb level
  const porous = (j) => { let n = 0; for (let x = 0; x < W; x++) if (img.height[j * W + x] < 0.45) n++; return n; };
  let poreTex = 0, sponTex = 0, poreLum = 0, crumbLum = 0, nCrumb = 0;
  for (let j = 0; j < H; j++) {
    const r = rows[j];
    if (r.kind !== "sponge") { assert.equal(porous(j), 0, `row ${j} (${r.kind}) has pores`); continue; }
    const nearBorder = [...Array(M).keys()].some((d) => (rows[j - d - 1] && rows[j - d - 1].kind !== "sponge") || (rows[j + d + 1] && rows[j + d + 1].kind !== "sponge"));
    if (nearBorder) { assert.equal(porous(j), 0, `row ${j}: a pore within ${M} texels of a border`); continue; }
    for (let x = 0; x < W; x++) {
      sponTex++;
      const h = img.height[j * W + x], L = lum(x, j);
      if (h < 0.45) { poreTex++; poreLum += L; } else if (h > 0.55) { crumbLum += L; nCrumb++; }
    }
  }
  const pf = poreTex / sponTex;
  assert.ok(pf > 0.04 && pf < 0.35, `${(pf * 100).toFixed(1)} % of the sponge is pores`);
  assert.ok(poreLum / poreTex < crumbLum / nCrumb - 0.05, `pores ${(poreLum / poreTex).toFixed(3)} vs crumb ${(crumbLum / nCrumb).toFixed(3)}`);
  // the cream: smooth (a small spread, no texel darker than the streaks allow) and a hair proud of the sponge
  for (let j = 0; j < H; j++) {
    if (rows[j].kind !== "cream") continue;
    let lo = 1, hi = 0, hmin = 1;
    for (let x = 0; x < W; x++) { const L = lum(x, j); lo = Math.min(lo, L); hi = Math.max(hi, L); hmin = Math.min(hmin, img.height[j * W + x]); }
    assert.ok(hi - lo < 0.08 && lo > 0.92, `cream row ${j}: ${lo.toFixed(3)}..${hi.toFixed(3)}`);
    assert.ok(hmin > 0.75, `cream row ${j} height ${hmin}`);
  }
  // a crisp border: the luminance step across each sponge / cream border happens within one texel row
  for (let j = 1; j < H; j++) {
    if (!rows[j].kind || !rows[j - 1].kind || rows[j].kind === rows[j - 1].kind) continue;
    const cream = rows[j].kind === "cream" ? j : j - 1, spon = cream === j ? j - 1 : j;
    let dc = 0, ds = 0; for (let x = 0; x < W; x++) { dc += lum(x, cream); ds += lum(x, spon); }
    assert.ok(dc / W - ds / W > 0.04, `border at row ${j}: cream ${(dc / W).toFixed(3)} vs sponge ${(ds / W).toFixed(3)}`);
  }
});

test("sponge texture: a little vertical variation (the crumb a little darker at a layer's foot than in its middle)", () => {
  const rows = img.rows, foot = [], mid = [];
  for (let j = 0; j < H; j++) {
    const r = rows[j];
    if (r.kind !== "sponge") continue;
    let s = 0; for (let x = 0; x < W; x++) s += lum(x, j);
    if (r.t < 0.12) foot.push(s / W); else if (r.t > 0.4 && r.t < 0.6) mid.push(s / W);
  }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(avg(foot) < avg(mid) - 0.01, `foot ${avg(foot).toFixed(3)} vs middle ${avg(mid).toFixed(3)}`);
});

test("sponge bump: a unit-normal map of the sponge's own height (seamless round the drum, the rows clamp), the pores catch the light", () => {
  const m = bumpFrom(img, "sponge");
  assert.equal(m.w, W); assert.equal(m.h, H);
  assert.ok(BUMP.sponge.clampV && BUMP.sponge.level > 0 && BUMP.sponge.level <= 1.5);
  assert.deepEqual(Array.from(m.data.slice(0, 4000)), Array.from(BUMPS.sponge().data.slice(0, 4000)), "BUMPS builds the same map");
  let tilted = 0;
  for (let i = 0; i < W * H; i++) {
    const x = m.data[i * 4] / 127.5 - 1, y = m.data[i * 4 + 1] / 127.5 - 1, z = m.data[i * 4 + 2] / 127.5 - 1;
    assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 0.03 && z > 0.2);
    if (z < 0.97) tilted++;
  }
  assert.ok(tilted / (W * H) > 0.03, `relief ${((tilted / (W * H)) * 100).toFixed(1)} %`);
  // seamless in u: the shifted tile's map is the map shifted
  const sh = bumpFrom(spongeImage(undefined, { shift: [37, 0] }), "sponge");
  let worst = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(sh.data[(y * W + x) * 4 + c] - m.data[(y * W + ((x + 37) % W)) * 4 + c]));
  assert.ok(worst <= 1, `bump seam ${worst}`);
  // the rows clamp: the bottom row's slope only looks up (not at the top row), and the square maps are unchanged by the new arguments
  const flatTopBottom = new Float32Array(4 * 8); for (let i = 0; i < 4; i++) flatTopBottom[7 * 4 + i] = 1; // the top row raised
  const clamp = normalFromHeight(flatTopBottom, 4, 2, 8, true), wrap = normalFromHeight(flatTopBottom, 4, 2, 8, false);
  assert.equal(clamp.data[1], 128, "clamped: the bottom row does not see the top row"); assert.notEqual(wrap.data[1], 128);
  const sq = Float32Array.from({ length: 64 }, (_, i) => (i * 7) % 5 / 5);
  assert.deepEqual(Array.from(normalFromHeight(sq, 8, 3).data), Array.from(normalFromHeight(sq, 8, 3, 8, false).data));
});

test("sponge walls: every drum band but the frosting band and every column band on the sponge geo; uvs continuous round each drum, the same texel size all round", async () => {
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub), S = g.sponge, T2 = hub.tiers[2], T3 = hub.tiers[3];
  assert.ok(S.uvs.length / 2 === S.positions.length / 3 && S.uvs.every(Number.isFinite));
  // the layers it draws are the texture's (shipped hub)
  assert.deepEqual(g.spongeLayers, SPONGE.layers);
  const nV = S.positions.length / 3, P = (i) => [S.positions[i * 3], S.positions[i * 3 + 1], S.positions[i * 3 + 2]], UV = (i) => [S.uvs[i * 2], S.uvs[i * 2 + 1]];
  // v = y / SPONGE.h everywhere (the bands at their own heights)
  for (let i = 0; i < nV; i++) assert.ok(Math.abs(UV(i)[1] - P(i)[1] / SPONGE.h) < 1e-9);
  // the faces: every band of each drum, all round (n faces x bands x 2 tris), upright, colours cocoa / cocoaD / van
  const T2bands = SPONGE.layers.filter((l) => l.y1 <= T2.top), T3bands = SPONGE.layers.filter((l) => l.y0 >= T3.bottom);
  assert.equal(S.indices.length / 3, 2 * (T2.n * T2bands.length + T3.n * T3bands.length));
  for (let i = 0; i < S.normals.length; i += 3) assert.ok(Math.abs(S.normals[i + 1]) < 1e-9, "upright");
  const isCol = (i, c) => [0, 1, 2].every((k) => Math.abs(S.colors[i * 4 + k] - c[k]) < 1e-9);
  for (let i = 0; i < nV; i++) assert.ok(isCol(i, PALETTE.cocoa) || isCol(i, PALETTE.cocoaD) || isCol(i, PALETTE.van), "cake colours");
  for (let i = 0; i < nV; i++) { const y = P(i)[1], l = SPONGE.layers.find((q) => y >= q.y0 - 1e-9 && y <= q.y1 + 1e-9); assert.ok(l, `a vertex at y ${y} outside the layers`); }
  // cream colour exactly on the cream layers (the texture's borders are the colour borders)
  for (let t = 0; t < S.indices.length; t += 3) {
    const ids = [S.indices[t], S.indices[t + 1], S.indices[t + 2]], ym = ids.reduce((s, i) => s + P(i)[1], 0) / 3;
    const l = SPONGE.layers.find((q) => ym > q.y0 && ym < q.y1);
    assert.equal(isCol(ids[0], PALETTE.van), l.kind === "cream", `triangle at y ${ym.toFixed(2)}`);
  }
  // no plain cake wall left on the opaque mesh: nothing upright in cocoa / cocoaD / van on the drums' faces
  const O = g.static, oCol = (i, c) => [0, 1, 2].every((k) => Math.abs(O.colors[i * 4 + k] - c[k]) < 1e-9);
  for (let i = 0; i < O.positions.length / 3; i++) {
    const x = O.positions[i * 3], y = O.positions[i * 3 + 1], z = O.positions[i * 3 + 2], ny = O.normals[i * 3 + 1];
    if (Math.abs(ny) > 1e-6 || !(oCol(i, PALETTE.cocoa) || oCol(i, PALETTE.cocoaD) || oCol(i, PALETTE.van))) continue;
    const onFace = (t, y0, y1) => { const a = t.r * Math.cos(Math.PI / t.n), r = Math.hypot(x, z); return y > y0 - 1e-6 && y < y1 + 1e-6 && r > a - 1e-3 && r < t.r + 1e-3; };
    assert.ok(!onFace(T2, 0, T2.top - 0.7) && !onFace(T3, T3.bottom, T3.top - 1.5), `a plain cake wall at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
  }
  // uvs round each drum: a shared corner (same x, y, z) has the same u (mod the whole repeats), each drum a whole number of repeats
  for (const [t, y0] of [[T2, 0], [T3, T3.bottom]]) {
    const side = 2 * t.r * Math.sin(Math.PI / t.n), per = t.n * side, reps = Math.round(per / SPONGE.m), um = per / reps;
    assert.ok(reps >= 1 && Math.abs(um / SPONGE.m - 1) < 0.05, `drum r ${t.r}: ${reps} repeats of ${um.toFixed(3)} m (texel ${(um / W).toFixed(4)} vs ${(SPONGE.h / H).toFixed(4)})`);
    const byKey = new Map();
    for (let i = 0; i < nV; i++) {
      const p = P(i), r = Math.hypot(p[0], p[2]);
      if (Math.abs(r - t.r) > 1e-6 || Math.abs(p[1] - y0) > 1e-6) continue;
      const key = `${p[0].toFixed(5)},${p[2].toFixed(5)}`, u = UV(i)[0];
      if (!byKey.has(key)) byKey.set(key, new Set());
      byKey.get(key).add(((u % 1) + 1) % 1 < 1e-6 || ((u % 1) + 1) % 1 > 1 - 1e-6 ? "0" : (((u % 1) + 1) % 1).toFixed(6));
    }
    assert.equal(byKey.size, t.n, "every corner of the drum's foot");
    for (const [k, us] of byKey) assert.equal(us.size, 1, `corner ${k}: u ${[...us]} (a seam)`);
    // the texel size: every edge's uv length x um / its length = 1 in u, SPONGE.h / um in v-scale terms (no stretch)
    for (let tt = 0; tt < S.indices.length; tt += 3) for (let k = 0; k < 3; k++) {
      const a = S.indices[tt + k], b = S.indices[tt + (k + 1) % 3], pa = P(a), pb = P(b);
      if (Math.abs(Math.hypot(pa[0], pa[2]) - t.r) > 1e-6 || Math.abs(Math.hypot(pb[0], pb[2]) - t.r) > 1e-6) continue;
      if (Math.abs(pa[1] - pb[1]) > 1e-9) continue; // a level edge: its u length in metres is its length
      const d = Math.hypot(pa[0] - pb[0], pa[2] - pb[2]), du = Math.abs(UV(a)[0] - UV(b)[0]) * um;
      assert.ok(Math.abs(du / d - 1) < 1e-6, `stretch ${du / d}`);
    }
  }
  assert.equal(spongeUV(SPONGE.m, SPONGE.h)[0], 1);
  // budgets: the hub stays under 30,000 with the sponge walls counted; one more mesh
  assert.ok(g.tris <= 30000, `hub ${g.tris}`);
  assert.equal(Object.values(g.counts).reduce((a, b) => a + b, 0), g.tris);
  const meshes = [g.static, g.glaze, g.wafer, g.rock, g.sponge, g.jelly, g.cabin, g.cogA, g.cogB, g.helix, ...g.lollies.map((l) => l.geo)];
  assert.ok(meshes.length + 3 <= 5 + 15, `${meshes.length} meshes + the land, sky and cloud meshes`);
});

test("sponge material: one matDessertSponge (the texture, its bump before the light plugin, the self-light, a receiver, a warm sample, no clones), AO kept", () => {
  const s = src("../src/world/dessert/hubGeo.js");
  assert.equal((s.match(/new StandardMaterial\("matDessertSponge"/g) || []).length, 1);
  assert.ok(s.indexOf("spongeMat.diffuseTexture = spongeTex") < s.indexOf("seeThrough(spongeMat)") && s.indexOf("spongeMat.bumpTexture = spongeBump") < s.indexOf("seeThrough(spongeMat)"), "texture and bump before the plugin");
  assert.ok(s.indexOf("seeThrough(spongeMat)") < s.indexOf('meshOf("dessert-sponge"'), "the plugin before the mesh");
  assert.ok(/meshOf\("dessert-sponge", geo\.sponge, true, true, spongeMat\)/.test(s), "frozen, tracked (camera / shadow rays)");
  assert.ok(/"dessert-warm-sponge"[^\n]*spongeMat/.test(s) && /warmSample\(warmSp\)/.test(s), "a warm sample");
  assert.ok(/shadowReceiver\(spongeMesh\)/.test(s) && /\[mat, waferMat, rockMat, spongeMat, glazeMat\]\) naturalMaterial/.test(s), "receives the near shadow; self-light from naturalLight");
  assert.ok(/const parts = \[geo\.static, geo\.glaze, geo\.wafer, geo\.rock, geo\.sponge\]/.test(s), "the baked AO covers the sponge walls");
  assert.ok(/spongeTex\.wrapV = Texture\.CLAMP_ADDRESSMODE/.test(s) && /spongeBump\.wrapV = Texture\.CLAMP_ADDRESSMODE/.test(s), "v clamps (one tile spans the cake)");
  assert.ok(/spongeMat\.dispose\(\); spongeTex\.dispose\(\); spongeBump\.dispose\(\)/.test(s), "disposed with the look");
  assert.ok(!/(?:[Mm]aterial|\bmat)\w*(?:\([^)]*\))?\s*\.clone\(/.test(s), "no clones");
});
