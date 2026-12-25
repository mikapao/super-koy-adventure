// T145: the polluted chocolate river of the Dessert Town hub (src/world/dessert/riverMist.js + mistTex.js, hubGeo.js matDessertMist /
// dessert-river-mist, progress.js dessert.riverClean, the dev panel's River polluted / River clean, main.js wiring).
//   - the flag: default false (polluted), saved / loaded, old saves, the saved shape, not touched by the spokes reset;
//   - the dev panel buttons and main.js (the flag at hub load, live switch, Graphics Low, the debug hook);
//   - the mist: only over the river (inside the water, under the cap near the hub), never over the bridge deck or a walk area, the tint
//     inside the water's chords, the sheet's edges clear, calm (alpha changes slowly), Graphics Low = fewer wisps;
//   - the texture: seamless in u, alpha 0 at the band edges;
//   - the material / mesh: one shared material (never cloned, the light plugin at creation, no shadows), one mesh (+1 draw call), on /
//     off with the flag on a NullEngine scene (built before the warm-up: the warm-up compiles every scene mesh, enabled or not).
// Run: node --test tests/dessert-river-mist.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleHub } from "../src/world/dessert/hubPlan.js";
import { riverOf } from "../src/world/dessert/hubLand.js";
import { riverMistPlan, wispAt, fillMist, mistBuffers, bridgeFade, riverMistGeometry, MIST } from "../src/world/dessert/riverMist.js";
import { mistImage, MIST_TEX } from "../src/world/dessert/mistTex.js";
import { createProgress, getDessertRiverClean, setDessertRiverClean, setAllSpokesDone, STORAGE_KEY, collectKey } from "../src/logic/progress.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const stage = assembleHub(read("../public/stages/candy.json"));
const hub = stage.hub;
const R = riverOf(hub);
const plan = riverMistPlan(hub);
const yW = hub.stream.y;
function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
}
const T = Array.from({ length: 240 }, (_, i) => i * 0.25); // a minute

// ---- the flag ----
test("flag: polluted by default; set clean / polluted saves and loads; old saves are polluted; only saved when clean", () => {
  const st = fakeStorage();
  const p = createProgress(st);
  assert.equal(getDessertRiverClean(p), false, "default: polluted");
  assert.equal(st.map.has(STORAGE_KEY), false, "nothing written by reading it");
  assert.equal(setDessertRiverClean(p, true), true);
  assert.equal(JSON.parse(st.map.get(STORAGE_KEY)).dessert.riverClean, true);
  assert.equal(getDessertRiverClean(createProgress(st)), true, "loads clean");
  assert.equal(setDessertRiverClean(p, false), false);
  assert.equal(getDessertRiverClean(createProgress(st)), false, "loads polluted again");
  assert.equal(JSON.parse(st.map.get(STORAGE_KEY)).dessert, undefined, "a polluted river with nothing else set saves no dessert block");
  // an old save (T137e shape, no riverClean) and junk values
  const old = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], dessert: { keys: [true, false, false, false, false], done: [true, false, false, false, false], introSeen: true } }) });
  assert.equal(getDessertRiverClean(createProgress(old)), false);
  for (const v of ["yes", 1, null, {}]) assert.equal(getDessertRiverClean(createProgress(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], dessert: { riverClean: v } }) }))), false, `riverClean ${JSON.stringify(v)}`);
  // the other dessert flags keep it (and it keeps them)
  const q = createProgress(fakeStorage());
  setDessertRiverClean(q, true); collectKey(q, 2); setAllSpokesDone(q, false);
  assert.equal(getDessertRiverClean(q), true, "the dev panel's Spokes reset leaves the river alone");
  const back = createProgress(q.storage);
  assert.equal(getDessertRiverClean(back), true);
  assert.equal(setDessertRiverClean(q, "true"), false, "only a real true is clean");
  assert.equal(getDessertRiverClean(createProgress(fakeStorage({ [STORAGE_KEY]: "{bad json" }))), false, "an unreadable save: polluted");
});

test("dev panel + main.js: River polluted / River clean buttons in the Dessert spokes section, the flag at hub load, live switch, Low", () => {
  const dp = src("../src/ui/devpanel.js"), mn = src("../src/main.js");
  assert.ok(/\["riverPolluted", "River polluted"\], \["riverClean", "River clean"\]/.test(dp), "the two buttons");
  assert.ok(/onSpokes: \(action\) => \{ if \(action === "riverPolluted" \|\| action === "riverClean"\) return applyRiverClean\(setDessertRiverClean\(progress, action === "riverClean"\)\)/.test(mn), "the buttons save the flag and apply it");
  assert.ok(/stage\.look\.setGlow\(glowFlags\(getDessertDone\(progress\), lightGate\)\); applyRiverClean\(getDessertRiverClean\(progress\)\);/.test(mn), "the hub load applies the saved flag (before the shader warm-up)");
  assert.ok(mn.indexOf("applyRiverClean(getDessertRiverClean(progress))") < mn.indexOf("const warm = await warmShaders(scene, { shadows: nearShadows, samples });"), "before the warm-up");
  assert.ok(/function applyRiverClean\(clean\) \{[^}]*stage\.look\.setMistLow\(graphics === "low"\);\s*stage\.look\.setRiverClean\(clean === true\);/.test(mn), "live: the look's switch + Graphics Low");
  assert.ok(/stage\.look\.setMistLow\(g === "low"\)/.test(mn), "Graphics High <-> Low reaches the mist");
  assert.ok(/riverClean: \(on\) =>/.test(mn), "the debug hook for the shot tools");
});

// ---- the mist plan ----
const walkAreas = stage.bounds; // Tier 1's circle, the portal pad, the bridge corridor (hubPlan.js)
const inWalk = (x, z) => walkAreas.circles.some((c) => Math.hypot(x - c.x, z - c.z) <= c.r) || walkAreas.rects.some((q) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1);
const B = MIST.bridge;
const inBridge = (x, z, pad = 0) => Math.abs(x) <= B.x + pad && z >= B.z0 - pad && z <= B.z1 + pad;

test("wisps: over the river only (inside the water, from the falls on), under the cap, never over the bridge deck or a walk area", () => {
  assert.ok(plan.wisps.length >= 36 && plan.wisps.length <= 72, `a few dozen wisps (${plan.wisps.length})`);
  const zones = MIST.zones.map((z) => z.n);
  assert.ok(zones[0] >= Math.max(...zones.slice(1)), "most by the waterfall");
  let shown = 0, nearFalls = 0, nearHub = 0, maxTopNear = -Infinity;
  for (const t of T) for (const w of plan.wisps) {
    const W = wispAt(plan, w, t);
    assert.ok([W.x, W.y, W.z, W.r, W.a, W.top].every(Number.isFinite), "finite");
    assert.ok(W.a >= 0 && W.a <= 0.9, "soft (alpha <= 0.9)");
    if (W.a <= 0.002 || W.r <= 0) continue;
    shown++;
    const nr = R.nearest(W.x, W.z), hw = R.hwAt(nr.s);
    assert.ok(nr.d <= hw * MIST.spread + 1e-6 + 0.5, `centre over the water (d ${nr.d.toFixed(2)}, hw ${hw.toFixed(2)})`);
    assert.ok(nr.s >= R.sFace - 1e-6, "not behind the waterfall's face");
    assert.ok(W.top <= plan.capAt(W.x, W.z) + 1e-6, "under the cap");
    assert.ok(W.y - W.r * W.sq >= yW - 2 * W.r * W.sq * MIST.under - 1e-6, "at most `under` of it under the water");
    // its whole reach (a camera-facing quad reaches r sideways in any view) off the bridge deck; over a walk area only far under its floor
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * 2 * Math.PI, x = W.x + Math.cos(a) * W.r, z = W.z + Math.sin(a) * W.r;
      assert.ok(!inBridge(x, z), `no mist over the bridge deck (${x.toFixed(1)}, ${z.toFixed(1)}, a ${W.a.toFixed(3)})`);
      if (inWalk(x, z)) assert.ok(W.top <= -0.1, `under the walk floor (top ${W.top.toFixed(2)})`);
    }
    if (nr.s < R.sFace + 20) nearFalls++;
    if (R.distB(W.x, W.z) < 50) { nearHub++; maxTopNear = Math.max(maxTopNear, W.top); }
  }
  assert.ok(shown > T.length * plan.wisps.length * 0.5, `most wisps show at any time (${shown})`);
  assert.ok(nearFalls > 0 && nearHub > 0, "mist at the waterfall and near the hub");
  assert.ok(maxTopNear <= MIST.capNear + 1e-6 && maxTopNear < 0, `near the hub under Tier 1's floor (top ${maxTopNear.toFixed(2)})`);
  console.log(`  ${plan.wisps.length} wisps, ${plan.tris} tris; ${(shown / T.length).toFixed(1)} shown on average; near-hub top ${maxTopNear.toFixed(2)}`);
});

test("wisps: calm (alpha and size change slowly, no flashing), Graphics Low folds every other one", () => {
  for (const w of plan.wisps) for (let i = 1; i < T.length; i++) {
    const a = wispAt(plan, w, T[i - 1]), b = wispAt(plan, w, T[i]);
    if (Math.abs(b.s - a.s) > 2) continue; // a new loop (it starts invisible)
    assert.ok(Math.abs(b.a - a.a) <= 0.25 * 0.6 + 1e-6, `alpha per 0.25 s (${(b.a - a.a).toFixed(3)})`);
  }
  const right = [1, 0, 0], up = [0, 1, 0];
  const hi = fillMist(plan, 12, right, up, mistBuffers(plan), false), lo = fillMist(plan, 12, right, up, mistBuffers(plan), true);
  let hiOn = 0, loOn = 0;
  for (let k = 0; k < plan.wisps.length; k++) {
    const v = plan.wisp0 + 4 * k, size = (b) => Math.hypot(b.positions[v * 3] - b.positions[(v + 2) * 3], b.positions[v * 3 + 1] - b.positions[(v + 2) * 3 + 1], b.positions[v * 3 + 2] - b.positions[(v + 2) * 3 + 2]);
    if (size(hi) > 0) hiOn++;
    if (size(lo) > 0) { loOn++; assert.equal(k % 2, 0, "Low keeps the even wisps only"); }
  }
  assert.ok(loOn <= Math.ceil(hiOn / 2) + 1 && loOn > 0, `Low: fewer wisps (${loOn} of ${hiOn})`);
});

test("wisps: camera-facing (the quad lies in the camera's right / up plane, flattened, with a slight sway only)", () => {
  const f = [0.6, -0.5, 0.62], fl = Math.hypot(...f), F = f.map((x) => x / fl);
  const right = [F[2], 0, -F[0]].map((x, _, a) => x / Math.hypot(a[0], a[2]));
  const up = [F[1] * right[2] - F[2] * right[1], F[2] * right[0] - F[0] * right[2], F[0] * right[1] - F[1] * right[0]].map((x) => -x);
  const b = fillMist(plan, 7, right, up, mistBuffers(plan));
  for (let k = 0; k < plan.wisps.length; k++) {
    const v = plan.wisp0 + 4 * k, P = (j) => [0, 1, 2].map((c) => b.positions[(v + j) * 3 + c]);
    const e = P(1).map((x, c) => x - P(0)[c]);
    if (Math.hypot(...e) === 0) continue;
    assert.ok(Math.abs(e[0] * F[0] + e[1] * F[1] + e[2] * F[2]) < 1e-6 * Math.max(1, Math.hypot(...e)), "no depth along the view");
    const along = Math.abs(e.reduce((s, x, c) => s + x * right[c], 0)) / Math.hypot(...e);
    assert.ok(along > Math.cos(0.2), "its width runs along the camera's right (sway <= 0.18 rad)");
  }
});

test("tint + sheet: inside the water's chords, at the river ribbon's own sections; the sheet's edges and the bridge corridor clear", () => {
  const b = fillMist(plan, 3, [1, 0, 0], [0, 1, 0], mistBuffers(plan));
  plan.stations.forEach((q, i) => {
    assert.ok(q.s >= R.sFace - 1e-6, "from the falls' face on");
    for (let j = 0; j < 2; j++) {
      const v = plan.tint0 + 2 * i + j, x = b.positions[v * 3], y = b.positions[v * 3 + 1], z = b.positions[v * 3 + 2];
      assert.ok(Math.abs(y - (yW + MIST.tint.lift)) < 1e-5, "6 cm over the water"); // (float32 buffers)
      assert.ok(Math.abs(Math.hypot(x - q.x, z - q.z) - q.hw * MIST.tint.width) < 1e-3 && MIST.tint.width < 1, "inside the water (93 % of its half width at the same section)");
      const vv = b.uvs[v * 2 + 1];
      assert.ok(vv >= MIST_TEX.swirl.v0 - 1e-6 && vv <= MIST_TEX.swirl.v1 + 1e-6, "the swirl band");
    }
    for (let j = 0; j < 3; j++) {
      const v = plan.sheet0 + 3 * i + j, x = b.positions[v * 3], y = b.positions[v * 3 + 1], z = b.positions[v * 3 + 2], a = b.colors[v * 4 + 3];
      assert.ok(Math.hypot(x - q.x, z - q.z) <= q.hw * MIST.sheet.width + 1e-3, "the sheet over the water");
      assert.ok(y <= plan.capAt(q.x, q.z) + 1e-5, "under the cap");
      if (j !== 1) assert.equal(a, 0, "its edges fade to nothing (thin at the banks)");
      if (inBridge(q.x, q.z, 0.5)) assert.equal(a, 0, "nothing over the bridge corridor");
    }
  });
  assert.equal(bridgeFade(0, -40, 0), 0);
  assert.equal(bridgeFade(30, -40, 2), 1);
  const used = new Set(plan.stations.map((q) => q.s.toFixed(6)));
  assert.ok(used.size === plan.stations.length, "distinct sections");
});

test("texture: 128 x 128, seamless in u, alpha 0 at the band edges and sprite borders, never black under alpha", () => {
  const img = mistImage(), W = img.w, H = img.h, A = (x, y) => img.data[(y * W + x) * 4 + 3];
  assert.equal(W, 128); assert.equal(H, 128);
  for (const y of [0, 63, 64, 95, 96, 127]) for (let x = 0; x < W; x++) assert.ok(A(x, y) <= 40, `band edge row ${y}: ${A(x, y)}`);
  for (let y = 96; y < 128; y++) for (const x of [0, 31, 32, 63, 64, 95, 96, 127]) assert.equal(A(x, y), 0, "sprite borders");
  for (let y = 1; y < 95; y++) { // seamless: the last column runs into the first like any two neighbours
    const d = Math.abs(A(127, y) - A(0, y)), typical = Math.max(...[10, 50, 90].map((x) => Math.abs(A(x, y) - A(x + 1, y))));
    assert.ok(d <= typical + 40, `row ${y}: seam ${d}`);
  }
  let dark = 0;
  for (let i = 0; i < W * 64; i++) if (img.data[i * 4] + img.data[i * 4 + 1] + img.data[i * 4 + 2] < 60) dark++;
  assert.equal(dark, 0, "the swirl band's colour is never black (no dark mip fringes)");
  let purple = 0, green = 0;
  for (let i = 0; i < W * 64; i++) { const r = img.data[i * 4], g = img.data[i * 4 + 1], b = img.data[i * 4 + 2], a = img.data[i * 4 + 3]; if (a > 120) { if (b > g && r > g) purple++; else if (g > r && g > b) green++; } }
  assert.ok(purple > 200 && green > 200, `purple (${purple}) and green (${green}) swirls`);
});

test("audit geometry: hover-tagged riverMist (the structure audit skips it), no folded triangles", () => {
  const g = riverMistGeometry(hub);
  assert.equal(g.part, "riverMist");
  assert.ok(g.indices.length / 3 <= plan.tris && g.indices.length > 0);
  const aud = src("../team/reports/T142-shots/tools/audit.mjs");
  assert.ok(/hub: \{ hover: \["lollipopDisc", "riverMist"[,\]]/.test(aud) && /addGeo\(riverMistGeometry\(hub\), "mist"\)/.test(aud), "the audit builds it, hover-tagged");
});

// ---- the material and the mesh ----
test("material: one matDessertMist (texture, alpha blend, unlit, the light plugin at creation, never cloned), no shadows, one mesh", () => {
  const s = src("../src/world/dessert/hubGeo.js");
  assert.equal((s.match(/new StandardMaterial\("matDessertMist"/g) || []).length, 1, "made once");
  const all = ["../src/world/dessert/riverMist.js", "../src/world/dessert/mistTex.js"].map(src).join("\n") + s;
  assert.ok(!/\.clone\(/.test(all), "no clones");
  assert.ok(/mistMat\.transparencyMode = 2;[^\n]*\n\s*seeThrough\(mistMat\);/.test(s), "the plugin at creation, after its flags");
  assert.ok(s.indexOf("seeThrough(mistMat)") < s.indexOf("mist.material = mistMat"), "before the mesh uses it");
  assert.ok(/mistMat\.disableLighting = true;/.test(s) && /mistMat\.disableDepthWrite = true;/.test(s) && /mistMat\.useAlphaFromDiffuseTexture = true;/.test(s) && /mist\.hasVertexAlpha = true;/.test(s));
  assert.ok(!/(shadowReceiver|shadowCaster|shadowDecorCaster)\(mist\b/.test(s), "neither casts nor receives");
  assert.equal((s.match(/new Mesh\("dessert-river-mist"/g) || []).length, 1, "one mesh");
  assert.ok(/mistMat\.dispose\(\); mistTex\.dispose\(\);/.test(s) && /onBeforeCameraRenderObservable\.remove\(mistCam\)/.test(s), "disposed with the look");
  assert.ok(/mist\.setEnabled\(!mistClean\)/.test(s), "clean = the mesh off (no shader change)");
});

if (!globalThis.document) globalThis.document = { body: { style: {} } };
test("NullEngine: the hub look has the mist mesh (+1 mesh, +1 material), polluted by default, setRiverClean switches it, setMistLow", async () => {
  const env = await loadMikoyEnv();
  const { buildHubLook } = await import("../src/world/dessert/hubGeo.js");
  const scene = new env.Scene(new env.NullEngine());
  const look = buildHubLook(scene, stage);
  const mist = scene.getMeshByName("dessert-river-mist");
  assert.ok(mist && look.meshes.includes(mist), "in the look's meshes");
  assert.ok(look.materials.some((m) => m.name === "matDessertMist") && scene.materials.filter((m) => m.name === "matDessertMist").length === 1);
  assert.equal(mist.material.name, "matDessertMist");
  assert.ok(mist.isEnabled(false) && look.riverClean() === false, "polluted by default");
  assert.ok(mist.isWorldMatrixFrozen && !mist.receiveShadows && mist.getTotalIndices() === plan.indices.length);
  look.setRiverClean(true);
  assert.ok(!mist.isEnabled(false) && look.riverClean() === true && look.mistInfo().on === false, "clean: off");
  look.setRiverClean(false);
  assert.ok(mist.isEnabled(false) && look.mistInfo().on === true, "polluted: on");
  look.setMistLow(true);
  assert.equal(look.mistInfo().low, true);
  assert.equal(look.tris, look.hubTris + look.landTris + look.riverTris + look.skyTris, "the mist is not in the hub / land / river budgets");
  assert.ok(look.mistTris === plan.tris && plan.tris < 600, `mist tris ${plan.tris}`);
  const n = scene.meshes.length;
  look.dispose();
  assert.ok(!scene.getMeshByName("dessert-river-mist") && !scene.materials.some((m) => m.name === "matDessertMist"), `disposed (${n} meshes before)`);
});
