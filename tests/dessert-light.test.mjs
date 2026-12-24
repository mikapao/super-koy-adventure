// T143: ambient natural light, baked AO, soft shadows and bump maps of Dessert Town (the hub and the spokes candy-s1..s5).
//   - ao.js: the height field, the AO factor (within AO.min .. 1, darker at a wall's foot / in a corner / under a ledge, open ground and tops
//     untouched), bakeAO on every look's cells (ranges; the look builders keep their palette colours), contact blobs, caster extraction;
//   - bump.js: every bump map is a unit-normal map of its colour map's own height data (same size), seamless across the tile edges, and its
//     relief matches the painted one (grooves / holes / gaps dark and low);
//   - the stage files: a sane naturalLight block in the six Dessert Town files only (the T42 light blocks unchanged), no overexposure on
//     a lit top, readable shaded sides;
//   - lookLight.js: every caster / blob kind exists in its look; casters near the path per stage, within budget; the decor-caster caps;
//   - pieces.js applyStageLight / naturalMaterial / createNearShadows configure on a NullEngine scene (other stages get today's values back);
//   - the render rules in the source (no clone, bump maps set before the light plugin, warm samples, the hub / spoke meshes receive).
// Run: node --test tests/dessert-light.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { assembleHub } from "../src/world/dessert/hubPlan.js";
import { AO, aoField, aoAt, bakeAO, contactBlobs, castGeo, splitGeo, nearMask, aoSteps, runSteps, withOwnColours } from "../src/world/dessert/ao.js";
import { BUMPS, BUMP, normalFromHeight, bumpFrom } from "../src/world/dessert/bump.js";
import { LOOK_LIGHT, NEAR_PATH } from "../src/world/dessert/lookLight.js";
import { TRACE, newGeo, box, KIT, PALETTE } from "../src/world/dessert/kit.js";
import { riverbankPlan, buildRiverbankCell } from "../src/world/dessert/riverbank.js";
import { meadowPlan, buildMeadowCell } from "../src/world/dessert/meadow.js";
import { cliffsPlan, buildCliffsCell } from "../src/world/dessert/cliffs.js";
import { ruinsPlan, buildRuinsCell } from "../src/world/dessert/ruins.js";
import { skyPlan, buildSkyCell } from "../src/world/dessert/skybridge.js";
import { waferImage } from "../src/world/dessert/waferTex.js";
import { rockImage } from "../src/world/dessert/rockTex.js";
import { biscuitImage } from "../src/world/dessert/biscuitTex.js";
import { crumbImage } from "../src/world/dessert/crumbTex.js";
import { creamImage } from "../src/world/dessert/creamTex.js";
import { cloudImage } from "../src/world/dessert/cloudTex.js";
import { naturalShadowProfile, shadowProfile } from "../src/settings.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const LOOKS = { 1: ["riverbank", riverbankPlan, buildRiverbankCell], 2: ["meadow", meadowPlan, buildMeadowCell], 3: ["cliffs", cliffsPlan, buildCliffsCell], 4: ["ruins", ruinsPlan, buildRuinsCell], 5: ["sky", skyPlan, buildSkyCell] };
const spokes = {};
const spoke = (n) => {
  if (spokes[n]) return spokes[n];
  const json = read(`../public/stages/candy-s${n}.json`), st = assembleStage(json), [look, plan, cell] = LOOKS[n];
  const p = plan({ ...st, key: json.key || null }), cells = new Map();
  TRACE.on = true;
  try { for (const k of p.cells.keys()) cells.set(k, cell(p, k)); } finally { TRACE.on = false; }
  return (spokes[n] = { json, st, look, plan: p, cells });
};
const partsOf = (c) => [c.opaque, c.glaze, c.recv, c.sugar, c.biscuit].filter((g) => g && g.indices.length);
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;

// ---- ao.js on a small scene: a ground plane, a wall and a ledge ----
function scene() {
  const g = newGeo({}); g.part = "ground";
  for (let i = -6; i < 6; i++) for (let j = -6; j < 6; j++) KIT.plane(g, { x: i + 0.5, y: 0, z: j + 0.5, w: 1, d: 1, colour: "wafer" });
  g.part = "wall"; box(g, 0, 1.5, 3, 8, 3, 0.6, 0, PALETTE.cocoa); // a 3 m wall along x at z 3
  g.part = "ledge"; box(g, -3, 1.0, -2, 2, 0.2, 2, 0, PALETTE.straw); // a slab hanging 0.9 .. 1.1 m over the ground
  return g;
}
test("ao: the factor stays within AO.min .. 1; darker at a wall's foot and under a ledge than on open ground; a wall's top and open ground untouched", () => {
  TRACE.on = true; const g = scene(); TRACE.on = false;
  const f = aoField([g]);
  const open = aoAt(f, [3, 0, -4], [0, 1, 0]), foot = aoAt(f, [0, 0, 2.5], [0, 1, 0]), under = aoAt(f, [-3, 0, -2], [0, 1, 0]);
  const wallFoot = aoAt(f, [0, 0.05, 2.7], [0, 0, -1]), wallHigh = aoAt(f, [0, 2.9, 2.7], [0, 0, -1]), top = aoAt(f, [0, 3, 3], [0, 1, 0]);
  const ledgeUnder = aoAt(f, [-3, 0.9, -2], [0, -1, 0]);
  for (const v of [open, foot, under, wallFoot, wallHigh, top, ledgeUnder]) assert.ok(v >= AO.min && v <= 1, `${v} in range`);
  assert.ok(open > 0.97 && top > 0.97, `open ground ${open}, wall top ${top}`);
  assert.ok(foot < open - 0.08, `the ground at the wall's foot is darker (${foot.toFixed(2)} < ${open.toFixed(2)})`);
  assert.ok(under < open - 0.1, `the ground under the ledge is darker (${under.toFixed(2)})`);
  assert.ok(wallFoot < wallHigh - 0.1, `a wall darkens toward its foot (${wallFoot.toFixed(2)} < ${wallHigh.toFixed(2)})`);
  assert.ok(ledgeUnder < 0.85, `a face looking down is darker (${ledgeUnder.toFixed(2)})`);
  // bakeAO multiplies the colours (alpha kept); withOwnColours leaves the source geometry's palette colours alone
  const copy = withOwnColours(g), before = g.colors.slice();
  bakeAO(copy, f);
  assert.deepEqual(g.colors, before, "the source keeps its colours");
  for (let i = 0; i < before.length; i += 4) {
    if (before[i + 1] < 0.02) continue;
    const k = copy.colors[i + 1] / before[i + 1];
    assert.ok(k >= AO.min - 1e-6 && k <= 1 + 1e-6, `k ${k}`);
    assert.ok(Math.abs(copy.colors[i] / Math.max(1e-6, before[i]) - k) < 1e-4 || before[i] < 0.02, "one factor for r, g, b");
    assert.equal(copy.colors[i + 3], before[i + 3]);
  }
});

test("ao: contact blobs on the drawn ground round a prop (darker centre, ground colour at the rim, just over the ground, facing up); none on open ground", () => {
  TRACE.on = true; const g = scene(); g.part = "post"; KIT.cylinder(g, { x: 3, z: -3, y0: 0, y1: 1.6, r: 0.25, n: 8, side: "caneR", top: "pepW" }); TRACE.on = false;
  const f = aoField([g]), dst = { positions: [], normals: [], colors: [], indices: [], counts: {} };
  assert.equal(contactBlobs(dst, f, [{ x: 3, z: -3 }, { x: 4.5, z: 4.5 }]), 1, "one blob (the post), none where nothing stands");
  const ground = PALETTE.wafer;
  let minK = 1, maxK = 0;
  for (let v = 0; v < dst.positions.length / 3; v++) {
    const y = dst.positions[v * 3 + 1];
    assert.ok(y > 0.005 && y < 0.04, `just over the ground (${y})`);
    const k = dst.colors[v * 4] / ground[0]; minK = Math.min(minK, k); maxK = Math.max(maxK, k);
  }
  assert.ok(Math.abs(minK - AO.blob) < 1e-6 && Math.abs(maxK - 1) < 1e-6, `centre x ${minK}, rim x ${maxK}`);
  for (let t = 0; t < dst.indices.length; t += 3) { // the kit's winding: (p1 - p0) x (p2 - p0) points down for an up face
    const P = (i) => [dst.positions[dst.indices[t + i] * 3], dst.positions[dst.indices[t + i] * 3 + 2]];
    const [a, b, c] = [P(0), P(1), P(2)], cy = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
    assert.ok(cy <= 1e-9, "faces up");
  }
});

test("ao: on every spoke's cells the baked factor stays in AO.min .. 1, many corners darken, the glow is not baked; the builders keep palette colours", () => {
  for (let n = 1; n <= 5; n++) {
    const { cells } = spoke(n);
    let all = 0, dark = 0;
    for (const c of cells.values()) {
      const parts = partsOf(c), copies = parts.map(withOwnColours);
      runSteps(aoSteps([...copies, ...(c.glow && c.glow.indices.length ? [c.glow] : [])], copies));
      copies.forEach((cp, i) => {
        const B = parts[i].colors;
        for (let v = 0; v < B.length; v += 4) {
          if (B[v + 1] < 0.03) continue;
          const k = cp.colors[v + 1] / B[v + 1];
          assert.ok(k >= AO.min - 1e-6 && k <= 1 + 1e-6, `S${n}: ${k}`);
          all++; if (k < 0.9) dark++;
        }
      });
      for (const p of parts) for (let v = 0; v < p.colors.length; v += 4) { // the look's own colours: the palette (or a plain shade of it), alpha 1
        assert.ok(p.colors[v + 3] === 1 && p.colors[v] <= 1 && p.colors[v] >= 0, "a plain colour");
      }
    }
    assert.ok(dark / all > 0.04 && dark / all < 0.6, `S${n}: ${((dark / all) * 100).toFixed(1)} % of the corners darken by > 10 %`);
  }
});

// ---- bump.js ----
test("bump: every map is a unit-normal tangent map of its colour map's own height (same size), pointing out of the face", () => {
  const imgs = { wafer: waferImage(), rock: rockImage(), biscuit: biscuitImage(), crumb: crumbImage(), cream: creamImage(), cloud: cloudImage() };
  for (const [name, img] of Object.entries(imgs)) {
    assert.ok(img.height && img.height.length === img.w * img.h, `${name}: a height per texel`);
    const m = bumpFrom(img, name);
    assert.equal(m.w, img.w); assert.equal(m.h, img.h);
    assert.deepEqual(Array.from(m.data.slice(0, 2000)), Array.from(BUMPS[name]().data.slice(0, 2000)), `${name}: BUMPS builds the same map`);
    assert.ok(m.level > 0 && m.level <= 1.5 && BUMP[name].k > 0, `${name}: strength`);
    let tilted = 0;
    for (let i = 0; i < m.w * m.h; i++) {
      const x = m.data[i * 4] / 127.5 - 1, y = m.data[i * 4 + 1] / 127.5 - 1, z = m.data[i * 4 + 2] / 127.5 - 1;
      assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 0.03 && z > 0.2, `${name}: a unit normal out of the face`);
      if (z < 0.97) tilted++;
    }
    assert.ok(tilted / (m.w * m.h) > 0.05, `${name}: relief (${((tilted / (m.w * m.h)) * 100).toFixed(1)} % tilted texels)`);
  }
});

test("bump: seamless (a shifted colour tile gives the same map shifted) and the relief matches the painting (grooves / holes / gaps / folds dark and low)", () => {
  const S = 128;
  for (const [name, make] of Object.entries({ rock: (o) => rockImage(S, o), biscuit: (o) => biscuitImage(S, o), crumb: (o) => crumbImage(S, o), cream: (o) => creamImage(S, o), cloud: (o) => cloudImage(S, o) })) {
    const a = bumpFrom(make({}), name), b = bumpFrom(make({ shift: [37, 81] }), name);
    let worst = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(b.data[(y * S + x) * 4 + c] - a.data[(((y + 81) % S) * S + ((x + 37) % S)) * 4 + c]));
    assert.ok(worst <= 2, `${name}: the shifted tile's map is the map shifted (wraps without a seam: ${worst})`);
  }
  { // the wafer has no shift option: its edge rows / columns continue like any inner one (the grid repeats)
    const m = BUMPS.wafer(), W = m.w, d = (x0, x1, y) => Math.abs(m.data[(y * W + x0) * 4] - m.data[(y * W + x1) * 4]);
    let edge = 0, inner = 0; for (let y = 0; y < W; y++) { edge = Math.max(edge, d(W - 1, 0, y)); inner = Math.max(inner, d(W / 2 - 1, W / 2, y)); }
    assert.ok(edge <= inner + 2, `wafer seam ${edge} vs a cell border inside ${inner}`);
  }
  // matching: the height and the painted brightness rise together (correlation) where the painting is shading of the relief
  for (const [name, img] of Object.entries({ wafer: waferImage(), rock: rockImage(128), biscuit: biscuitImage(), cloud: cloudImage() })) {
    const n = img.w * img.h, L = new Float64Array(n);
    for (let i = 0; i < n; i++) L[i] = lum(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2]);
    const mean = (a) => a.reduce((s, v) => s + v, 0) / n, mh = mean(img.height), ml = mean(L);
    let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { const a = img.height[i] - mh, b = L[i] - ml; sxy += a * b; sxx += a * a; syy += b * b; }
    const r = sxy / Math.sqrt(sxx * syy);
    assert.ok(r > 0.3, `${name}: height ~ painted brightness (r = ${r.toFixed(2)})`);
  }
  { const img = biscuitImage(); for (const [x, y] of img.holes) { const i = Math.floor(y) * img.w + Math.floor(x), j = ((Math.floor(y) + 16) % img.w) * img.w + ((Math.floor(x) + 16) % img.w); assert.ok(img.height[i] < img.height[j] - 0.2, "a docker hole is a dent in the height"); } }
  { const n = normalFromHeight(new Float32Array(16 * 16).fill(0.5), 16, 3); assert.ok(n.data.every((v, i) => (i % 4 === 2 ? v === 255 : i % 4 === 3 ? v === 255 : v === 128)), "a flat height: the flat normal (128, 128, 255)"); }
});

// ---- the stage files ----
const DESSERT = ["candy", "candy-s1", "candy-s2", "candy-s3", "candy-s4", "candy-s5"];
const hexC = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
test("stage files: a sane naturalLight block in the six Dessert Town files (the T42 light blocks unchanged), none in the other stages", () => {
  const hub = read("../public/stages/candy.json");
  for (const id of DESSERT) {
    const j = read(`../public/stages/${id}.json`), N = j.naturalLight;
    assert.ok(N && typeof N === "object", `${id}: naturalLight`);
    assert.deepEqual(j.light, hub.light, `${id}: the light block stays the hub's (dessert theme)`);
    for (const k of ["sunColor", "sky", "ground", "rimColor"]) assert.ok(/^#[0-9a-f]{6}$/i.test(N[k]), `${id}.${k}`);
    assert.ok(N.sunIntensity >= 0.3 && N.sunIntensity <= 0.9 && N.hemiIntensity >= 0.25 && N.hemiIntensity <= 0.7 && N.rimIntensity >= 0 && N.rimIntensity <= 0.4, `${id}: intensities`);
    assert.ok(N.selfLight > 0.4 && N.selfLight <= 1, `${id}: selfLight ${N.selfLight}`);
    assert.ok(Array.isArray(N.rimDir) && N.rimDir.length === 3 && Math.hypot(...N.rimDir) > 0.5, `${id}: rimDir`);
    assert.equal(N.dapple, false, `${id}: no leaf light`);
    const S = N.shadow;
    assert.ok(S.darkness >= 0.4 && S.darkness <= 0.85 && ["high", "medium", "low"].includes(S.quality) && S.size >= 12 && S.size <= 24 && S.ahead >= 0 && S.ahead <= 6, `${id}: shadow ${JSON.stringify(S)}`);
    assert.ok(S.decorCasters >= 1 && S.decorCasters <= naturalShadowProfile(false).decorCasters, `${id}: decor casters ${S.decorCasters}`);
    // the light sum on a lit top / a shaded side / a bottom face of the plain look (emissive 0.4 x selfLight), per channel
    const sun = hexC(N.sunColor), sky = hexC(N.sky), gr = hexC(N.ground), rim = hexC(N.rimColor);
    const sd = j.light.sunDir, sl = Math.hypot(...sd), up = -sd[1] / sl, rd = N.rimDir, rl = Math.hypot(...rd);
    const E = 0.4 * N.selfLight;
    for (let c = 0; c < 3; c++) {
      const top = E + N.hemiIntensity * sky[c] + N.sunIntensity * up * sun[c] + N.rimIntensity * Math.max(0, -rd[1] / rl) * rim[c];
      const side = E + N.hemiIntensity * 0.5 * (sky[c] + gr[c]); // a face turned from the sun and the fill
      const bottom = E + N.hemiIntensity * gr[c];
      assert.ok(top >= 0.95 && top <= 1.35, `${id}: a lit top ${top.toFixed(2)} (the palette colour, no washed-out sum far over 1)`);
      assert.ok(side >= 0.55 && side < top - 0.2, `${id}: a shaded side ${side.toFixed(2)} (readable, clearly darker than the top)`);
      assert.ok(bottom >= 0.5, `${id}: a bottom face ${bottom.toFixed(2)}`);
    }
  }
  for (const id of ["forest", "snow", "village", "m2a-test"]) {
    let j = null; try { j = read(`../public/stages/${id}.json`); } catch (e) { continue; }
    assert.equal(j.naturalLight, undefined, `${id}: no natural light (looks as before)`);
  }
});

// ---- lookLight.js: casters, blobs, budgets ----
test("lookLight: every caster / blob / roof kind exists in its look; casters near the path per spoke within budget; the decor-caster caps", () => {
  const caps = { desktop: naturalShadowProfile(false), phone: naturalShadowProfile(true) };
  assert.ok(caps.phone.decorCasters <= 2 && caps.phone.quality === "low" && caps.desktop.decorCasters <= 6 && caps.desktop.quality === "high");
  assert.deepEqual(shadowProfile(true), { phone: true, mapSize: 512, quality: "low", maxCasters: 10, mikoyProxy: true }, "the T49 phone profile unchanged");
  const out = [];
  for (let n = 1; n <= 5; n++) {
    const { look, cells, st } = spoke(n), LL = LOOK_LIGHT[look], kinds = new Set();
    for (const c of cells.values()) for (const p of partsOf(c)) for (const k of p.trace) kinds.add(k);
    for (const k of [...LL.cast, ...LL.blobs, ...(LL.roofs || [])]) assert.ok(kinds.has(k), `S${n} ${look}: "${k}" is a kind of the look`);
    assert.ok(!LL.cast.includes("ground") && !LL.cast.includes("bits"), `S${n}: no ground / sprinkles cast`);
    const near = nearMask(st.rail, NEAR_PATH), castKinds = new Set(LL.cast), roofs = new Set(LL.roofs || []);
    let total = 0, worst = 0;
    for (const c of cells.values()) {
      const cg = castGeo(partsOf(c), castKinds, near, roofs);
      total += cg.tris; worst = Math.max(worst, cg.tris);
      for (let i = 0; i < cg.positions.length; i += 9) { // every caster triangle near the path
        const x = (cg.positions[i] + cg.positions[i + 3] + cg.positions[i + 6]) / 3, z = (cg.positions[i + 2] + cg.positions[i + 5] + cg.positions[i + 8]) / 3;
        assert.ok(near.has(x, z));
      }
    }
    assert.ok(total > 300, `S${n}: props cast (${total} tris)`);
    assert.ok(worst <= 12000, `S${n}: the largest caster mesh ${worst} tris (one shadow-pass draw a cell; a phone draws at most 2)`);
    out.push(`S${n} ${total}/${worst}`);
    console.log(`casters ${out[out.length - 1]}`);
  }
  const hub = assembleHub(read("../public/stages/candy.json"));
  return loadMikoyEnv().then(async () => {
    const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
    TRACE.on = true; let g; try { g = hubGeometry(hub.hub); } finally { TRACE.on = false; }
    const kinds = new Set([g.static, g.glaze, g.wafer, g.rock].flatMap((p) => p.trace));
    for (const k of LOOK_LIGHT.hub.cast) assert.ok(kinds.has(k), `hub: "${k}" is a part of the hub`);
    const tiles = splitGeo(castGeo([g.static, g.glaze, g.wafer, g.rock], new Set(LOOK_LIGHT.hub.cast)), LOOK_LIGHT.hub.tile);
    const tris = tiles.reduce((s, t) => s + t.geo.tris, 0);
    assert.ok(tiles.length >= 4 && tris > 2000 && Math.max(...tiles.map((t) => t.geo.tris)) <= 12000, `hub: ${tiles.length} caster tiles, ${tris} tris`);
    for (const t of tiles) for (let i = 0; i < t.geo.positions.length; i += 9) { const x = (t.geo.positions[i] + t.geo.positions[i + 3] + t.geo.positions[i + 6]) / 3; assert.ok(Math.abs(x - t.x) <= LOOK_LIGHT.hub.tile / 2 + 1e-6, "a triangle in its tile"); }
  });
});

test("ao: the AO pass of one spoke cell runs in small steps (a cell built ahead is baked a few ms a frame) and the blobs stay within budget", () => {
  for (let n = 1; n <= 5; n++) {
    const { cells, plan, look } = spoke(n), LL = LOOK_LIGHT[look], near = nearMask(spoke(n).st.rail, NEAR_PATH);
    let worstBlob = 0;
    for (const [key, c] of cells) {
      const copies = partsOf(c).map(withOwnColours), dst = { positions: [], normals: [], colors: [], indices: [], counts: {} };
      const spots = (plan.cells.get(key).items || []).filter((it) => LL.blobs.includes(it.kind) && near.has(it.x, it.z)).slice(0, 70);
      const it = aoSteps(copies, copies, { spots, blobDst: dst });
      let steps = 0; for (;;) { const r = it.next(); steps++; if (r.done) break; }
      if (c.tris > 3000) assert.ok(steps > 3, `S${n} ${key}: ${steps} steps`);
      worstBlob = Math.max(worstBlob, dst.indices.length / 3);
    }
    assert.ok(worstBlob <= 70 * AO.blobSeg * 3, `S${n}: blob tris a cell ${worstBlob}`);
  }
});

// ---- pieces.js on a NullEngine scene ----
if (!globalThis.document) globalThis.document = { body: { style: {} } };
test("pieces: applyStageLight applies a naturalLight block and gives the other stages today's values back; naturalMaterial scales the self-light; configure caps the shadows", async () => {
  const env = await loadMikoyEnv();
  const P = await import("../src/world/pieces.js");
  const { applyTheme } = await import("../src/world/stage.js");
  const { THEMES } = await import("../src/world/themes.js");
  const { StandardMaterial } = await import("@babylonjs/core/Materials/standardMaterial.js");
  const { Color3 } = await import("@babylonjs/core/Maths/math.color.js");
  const cfg = read("../src/config.json");
  const scene = new env.Scene(new env.NullEngine());
  const sun = P.buildLight(scene, cfg.world), rim = scene.getLightByName("rim"), sky = scene.getLightByName("sky");
  const rim0 = { d: rim.direction.clone(), c: rim.diffuse.clone(), i: rim.intensity };
  const m = new StandardMaterial("t", scene); m.emissiveColor = new Color3(0.4, 0.4, 0.4); P.naturalMaterial(m);
  const g = new StandardMaterial("g", scene); g.emissiveColor = new Color3(0.6, 0.6, 0.6); P.naturalMaterial(g, 0.5);
  const calls = []; const shadows = { configure: (o) => calls.push(o) };
  const hub = read("../public/stages/candy.json"), N = hub.naturalLight;
  applyTheme({ ...THEMES.dessert, light: { ...THEMES.dessert.light, ...hub.light } }, scene);
  P.applyStageLight(scene, hub.light, N, shadows);
  assert.ok(Math.abs(sun.intensity - N.sunIntensity) < 1e-9 && Math.abs(sky.intensity - N.hemiIntensity) < 1e-9 && Math.abs(rim.intensity - N.rimIntensity) < 1e-9);
  assert.equal(sky.diffuse.toHexString().toLowerCase(), N.sky.toLowerCase());
  assert.ok(Math.abs(m.emissiveColor.r - 0.4 * N.selfLight) < 1e-6, "self-light x selfLight");
  assert.ok(Math.abs(g.emissiveColor.r - 0.6 * N.selfLight * 0.5) < 1e-6, "x the material's extra factor");
  assert.ok(P.LIGHT_FX.face === 1 && P.LIGHT_FX.dapple === false && Math.abs(Math.hypot(...P.LIGHT_FX.sun) - 1) < 1e-6, "the face-to-sun shadow, no dapple");
  assert.deepEqual(calls.pop(), N.shadow);
  // a stage without the block (the forest after Dessert Town): the rim, the self-light, the shadow defaults come back
  P.LIGHT_FX.dapple = true;
  applyTheme(THEMES.forest, scene);
  P.applyStageLight(scene, THEMES.forest.light, null, shadows);
  assert.ok(rim.direction.subtract(rim0.d).length() < 1e-9 && rim.diffuse.equals(rim0.c) && rim.intensity === rim0.i, "the rim as buildLight made it");
  assert.ok(Math.abs(m.emissiveColor.r - 0.4) < 1e-9 && Math.abs(g.emissiveColor.r - 0.6) < 1e-9, "self-light as made");
  assert.ok(P.LIGHT_FX.face === 0 && P.LIGHT_FX.dapple === true, "the T44 shadow multiply, the leaf light as the stage file says");
  assert.equal(calls.pop(), null, "the T44 shadow numbers");
  // createNearShadows configure: the device profile caps a stage's asks; null = the T44 numbers
  const ns = P.createNearShadows(scene, sun, { ...shadowProfile(true), natural: naturalShadowProfile(true) });
  ns.configure({ quality: "high", decorCasters: 6, darkness: 0.6, size: 20 });
  const G = ns.generator;
  assert.equal(G.filteringQuality, 2 /* QUALITY_LOW */, "a phone keeps the one-lookup filter");
  assert.ok(Math.abs(G.darkness - 0.6) < 1e-9 && sun.shadowFrustumSize === 20);
  ns.configure(null);
  assert.ok(Math.abs(G.darkness - P.SHADOW.darkness) < 1e-9 && sun.shadowFrustumSize === P.SHADOW.size, "the T44 numbers back");
  const nd = P.createNearShadows(scene, sun, { ...shadowProfile(false), natural: naturalShadowProfile(false) });
  nd.configure({ quality: "high" }); assert.equal(nd.generator.filteringQuality, 0 /* QUALITY_HIGH */, "desktop: the high filter");
  nd.configure(null); assert.equal(nd.generator.filteringQuality, 1 /* QUALITY_MEDIUM */, "back to medium");
  scene.dispose();
});

// ---- the render rules in the source ----
test("source: bump maps set before the light plugin, no clones, warm samples for the new variants, receivers and shadow-only casters wired", () => {
  const sd = src("../src/world/dessert/spokeDecor.js"), hg = src("../src/world/dessert/hubGeo.js"), hz = src("../src/actors/hazards.js"), pc = src("../src/world/pieces.js"), mn = src("../src/main.js");
  for (const s of [sd, hg, hz]) assert.ok(!/(?:[Mm]aterial|\bmat)\w*(?:\([^)]*\))?\s*\.clone\(/.test(s), "no material clone");
  assert.ok(sd.indexOf("glazeMat.bumpTexture = glazeBump") < sd.indexOf("seeThrough(glazeMat)") && sd.indexOf("biscuitMat.bumpTexture = biscuitBump") < sd.indexOf("seeThrough(biscuitMat)"), "spoke bumps before the plugin");
  assert.ok(hg.indexOf("waferMat.bumpTexture = waferBump") < hg.indexOf("seeThrough(waferMat)") && hg.indexOf("rockMat.bumpTexture = rockBump") < hg.indexOf("seeThrough(rockMat)"), "hub bumps before the plugin");
  assert.ok(/spoke-warm-glaze-recv/.test(sd) && /spoke-warm-cast/.test(sd) && /shadowDecorCaster\(c\)/.test(sd), "warm samples: the receiving glaze and the decor caster's depth shader");
  assert.ok(/shadowReceiver\(opaqueMesh\)/.test(sd) && /shadowReceiver\(glazeMesh\)/.test(sd) && /m\.layerMask = HIDDEN_LAYER;\s*shadowDecorCaster\(m\)/.test(sd), "spoke receivers and shadow-only casters");
  assert.ok(/for \(const m of \[main, glaze, wafer, rockMesh, jelly, cabin\]\) shadowReceiver\(m\)/.test(hg) && /m\.layerMask = HIDDEN_LAYER; \/\/ drawn only into the shadow map\s*shadowDecorCaster\(m\)/.test(hg), "hub receivers and shadow-only casters");
  assert.ok(/applyStageLight\(scene, stage\.theme\.light, data\.naturalLight \|\| null, nearShadows\)/.test(mn) && mn.indexOf("applyStageLight(scene") < mn.indexOf("const warm = await warmShaders"), "main.js applies the block before the shader warm-up");
  assert.ok(/naturalShadowProfile\(phone\)/.test(mn), "the device caps reach createNearShadows");
  assert.ok(/sunFace/.test(pc) && /mix\(1\.0,sh,mix\(1\.0,fl,sunFace\.w\)\)/.test(pc), "the face-to-sun shadow is a uniform (no new shader variant per stage)");
});
