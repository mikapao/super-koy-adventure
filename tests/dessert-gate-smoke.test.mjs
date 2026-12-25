// T153: the purple-green pollution smoke on every hub spoke gate whose spoke is not done (src/world/dessert/riverMist.js gateSmokePlan /
// gateSmokeAt / fillGateSmoke, hubGeo.js dessert-gate-smoke on matDessertMist, driven by look.setGlow: smoke exactly where no glow shows).
//   - only on the not-done gates, gone (and the glow on) once done, live (setGlow at hub load, the dev buttons, the light-up, the fresh start);
//   - the name post (T146) clear, the opening only ever at a low density, the haze low (she walks through), calm, Graphics Low = fewer;
//   - the same material (no new one, never cloned), one mesh (+1 draw call), the same vertex layout as the river's mist (no new shader);
//   - the audit's hover tag.
// Run: node --test tests/dessert-gate-smoke.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleHub } from "../src/world/dessert/hubPlan.js";
import { gateSmokePlan, gateSmokeAt, fillGateSmoke, gateSmokeExtents, gateSmokeGeometry, gateLocalToWorld, mistBuffers, GATE_SMOKE, MIST } from "../src/world/dessert/riverMist.js";
import { MIST_TEX } from "../src/world/dessert/mistTex.js";
import { gateWorld, gateOpening } from "../src/logic/gate.js";
import { glowFlags } from "../src/logic/dessertKeys.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const stage = assembleHub(read("../public/stages/candy.json"));
const hub = stage.hub;
const plan = gateSmokePlan(hub);
const G = GATE_SMOKE, F = G.floorY;
const T = Array.from({ length: 600 }, (_, i) => i * 0.1); // a minute
const ALL = [true, true, true, true, true];

test("plan: every gate gets the same few puffs (haze, pillar wisps, faint wisps through the arch, a plume); small", () => {
  assert.equal(plan.gates.length, 5);
  assert.deepEqual(plan.gates.map((g) => g.id), hub.gates.map((g) => g.id));
  for (let g = 0; g < 5; g++) {
    const kinds = plan.puffs.filter((p) => p.g === g).map((p) => p.kind);
    assert.ok(kinds.filter((k) => k === "haze").length >= 2 && kinds.filter((k) => k === "pillar").length >= 4 && kinds.includes("through") && kinds.includes("plume"), `gate ${g + 1}: ${kinds.join(",")}`);
    assert.ok(kinds.length >= 10 && kinds.length <= 20, `a few puffs (${kinds.length})`);
  }
  assert.ok(plan.tris === plan.puffs.length * 2 && plan.tris <= 300, `${plan.tris} tris`);
  assert.equal(plan.nVerts, plan.puffs.length * 4);
  // the frame: gateLocalToWorld = gate.js gateWorld (x / z) and y over goal.y
  for (const g of hub.gates) {
    const a = gateLocalToWorld(g.goal, 1.3, 2, -0.7), b = gateWorld(g.goal, 1.3, -0.7);
    assert.ok(Math.abs(a[0] - b.x) < 1e-9 && Math.abs(a[2] - b.z) < 1e-9 && Math.abs(a[1] - (g.goal.y + 2)) < 1e-9);
    const o = gateOpening(g.goal, 0), c = gateLocalToWorld(g.goal, 0, 0, G.cz);
    assert.ok(Math.hypot(o.x - c[0], o.z - c[2]) < 1e-9, "the arch opening at z cz");
    assert.ok(Math.abs(g.goal.y + F - g.y) < 1e-9, "the gate floor is the tier floor (the gate is sunk 0.72 m)");
  }
});

test("only the not-done gates smoke: a gate that is off folds every puff (no area, alpha 0); Low shows fewer", () => {
  const right = [1, 0, 0], up = [0, 1, 0];
  const size = (b, k) => { const v = 4 * k; return Math.hypot(b.positions[v * 3] - b.positions[(v + 2) * 3], b.positions[v * 3 + 1] - b.positions[(v + 2) * 3 + 1], b.positions[v * 3 + 2] - b.positions[(v + 2) * 3 + 2]); };
  const alpha = (b, k) => Math.max(...[0, 1, 2, 3].map((j) => b.colors[(4 * k + j) * 4 + 3]));
  for (const on of [ALL, [true, false, true, false, true], [false, false, false, false, false], [false, true, false, false, false]]) {
    for (const t of [0, 3.3, 11.7, 40]) {
      const b = fillGateSmoke(plan, t, on, right, up, mistBuffers(plan));
      const shown = [0, 0, 0, 0, 0];
      plan.puffs.forEach((p, k) => {
        if (!on[p.g]) { assert.equal(size(b, k), 0, "off: folded"); assert.equal(alpha(b, k), 0, "off: alpha 0"); }
        else if (size(b, k) > 0 && alpha(b, k) > 0) shown[p.g]++;
      });
      on.forEach((o, g) => { if (o) assert.ok(shown[g] >= 6, `gate ${g + 1} smokes (${shown[g]} puffs at t ${t})`); });
    }
  }
  let hi = 0, lo = 0;
  for (const t of T.filter((_, i) => i % 20 === 0)) {
    const h = fillGateSmoke(plan, t, ALL, right, up, mistBuffers(plan), false), l = fillGateSmoke(plan, t, ALL, right, up, mistBuffers(plan), true);
    plan.puffs.forEach((p, k) => { if (size(h, k) > 0) hi++; if (size(l, k) > 0) { lo++; assert.ok(p.onLow, "Low keeps only its puffs"); } });
  }
  assert.ok(lo > 0 && lo < hi * 0.75, `Low: fewer puffs (${lo} vs ${hi})`);
});

test("the name post (T146) stays clear; the opening only ever sees a low density; the haze at the foot stays low", async () => {
  await loadMikoyEnv(); // (signs.js imports Babylon)
  const { SIGN_VIEW } = await import("../src/world/signs.js");
  // the post really stands where the frame says: local x 2.7, z about 0 (hubPlan.js signs { in 0.05, side 2.7 })
  for (const sg of hub.signs) {
    const g = hub.gates.find((q) => q.id === sg.gate), s = Math.sin(g.goal.yaw), c = Math.cos(g.goal.yaw), dx = sg.x - g.goal.x, dz = sg.z - g.goal.z;
    const lx = c * dx - s * dz, lz = s * dx + c * dz;
    assert.ok(Math.abs(lx - 2.7) < 0.01 && Math.abs(lz + 0.05) < 0.01, `${sg.id} at local (${lx.toFixed(2)}, ${lz.toFixed(2)})`);
    assert.ok(lx - SIGN_VIEW.boardW / 2 - 0.1 >= G.board.x, "the board's inner edge beyond board.x");
    assert.ok(SIGN_VIEW.boardY - SIGN_VIEW.boardH / 2 - 0.1 >= G.board.y0 && SIGN_VIEW.boardY + SIGN_VIEW.boardH / 2 + 0.35 <= G.board.y1, "board.y0 .. y1 holds the board, frame, cap and cherry");
  }
  // the opening: |x| <= 0.75 from 0.6 m over the floor up to the arch centre, then within 0.75 m of it (the view through the arch)
  const pts = [];
  for (let px = -0.75; px <= 0.75 + 1e-9; px += 0.05) for (let py = F + 0.6; py <= G.cy + 0.75 + 1e-9; py += 0.05) if (py <= G.cy || Math.hypot(px, py - G.cy) <= 0.75) pts.push([px, py]);
  let worst = 0, maxHaze = 0, maxBoard = 0, maxAny = 0, plumeTop = 0;
  for (let g = 0; g < 5; g++) for (const t of T) {
    const sums = new Float64Array(pts.length);
    for (const p of plan.puffs) {
      if (p.g !== g) continue;
      const S = gateSmokeAt(p, t);
      assert.ok([S.lx, S.ly, S.lz, S.r, S.a].every(Number.isFinite), "finite");
      assert.ok(S.a >= 0 && S.a <= 0.8, "soft (alpha <= 0.8)");
      if (S.a <= 0.002 || S.r <= 0) continue;
      const bot = S.ly - S.r * S.sq - F, top = S.ly + S.r * S.sq - F;
      if (bot < G.board.y1 && top > G.board.y0) maxBoard = Math.max(maxBoard, Math.abs(S.lx) + S.r);
      maxAny = Math.max(maxAny, Math.abs(S.lx) + S.r);
      if (p.kind === "haze") maxHaze = Math.max(maxHaze, top);
      if (p.kind === "plume") plumeTop = Math.max(plumeTop, top);
      // the sprite's visible body lies within 0.8 of its radius (mistTex.js: it fades out from 0.8 to 1.0)
      pts.forEach(([px, py], i) => { const dx = (px - S.lx) / (0.8 * S.r), dy = (py - S.ly) / (0.8 * S.r * S.sq); if (dx * dx + dy * dy <= 1) sums[i] += S.a; });
    }
    for (const v of sums) worst = Math.max(worst, v);
  }
  assert.ok(maxBoard <= G.board.x + 1e-9 && G.board.x < 2.0, `nothing reaches the board (${maxBoard.toFixed(2)} m out)`);
  assert.ok(maxAny <= G.postX + 1e-9 && G.postX < 2.7 - 0.14, `nothing reaches the post (${maxAny.toFixed(2)} m out)`);
  assert.ok(worst <= 0.25, `the opening stays see-through (alpha sum at most ${worst.toFixed(3)})`);
  assert.ok(maxHaze <= 0.45, `the haze at the foot is low (top ${maxHaze.toFixed(2)} m over the floor)`);
  assert.ok(plumeTop >= 5, `the plume rises high over the arch (top ${plumeTop.toFixed(2)} m over the floor; the arch is 3.65 m): readable from afar`);
  console.log(`  opening alpha sum <= ${worst.toFixed(3)}; board reach ${maxBoard.toFixed(2)} m, any ${maxAny.toFixed(2)} m; haze top ${maxHaze.toFixed(2)} m; plume top ${plumeTop.toFixed(2)} m`);
});

test("calm: alpha and size change slowly (no flashing); lime with a touch of lilac on the river's puff sprites", () => {
  for (const p of plan.puffs) for (let i = 1; i < T.length; i++) {
    const a = gateSmokeAt(p, T[i - 1]), b = gateSmokeAt(p, T[i]);
    const loop = p.kind !== "haze" && Math.floor(T[i] / p.life + p.phase) !== Math.floor(T[i - 1] / p.life + p.phase); // (the haze lies at the foot: no loop)
    if (loop) { assert.ok(a.a <= 0.01 && b.a <= 0.03, `a new loop starts and ends invisible (${a.a.toFixed(3)} -> ${b.a.toFixed(3)})`); continue; }
    assert.ok(Math.abs(b.a - a.a) <= 0.07, `alpha per 0.1 s (a fade takes over a second) (${(b.a - a.a).toFixed(3)}, ${p.kind})`);
    assert.ok(Math.abs(b.r - a.r) <= 0.06, `size per 0.1 s (${p.kind})`);
  }
  const lilac = plan.puffs.filter((p) => p.col === G.lilac).length, green = plan.puffs.filter((p) => p.col === G.green).length;
  assert.ok(lilac > 0 && green > lilac, `lime with a touch of lilac (${green} / ${lilac})`);
  assert.ok(G.green[1] > G.green[0] && G.green[1] > G.green[2] && G.lilac[2] > G.lilac[1] && G.lilac[0] > G.lilac[1], "lime / lilac");
  const b = fillGateSmoke(plan, 5, ALL, [1, 0, 0], [0, 1, 0], mistBuffers(plan));
  for (let v = 0; v < plan.nVerts; v++) {
    const u = b.uvs[v * 2], w = b.uvs[v * 2 + 1];
    assert.ok(w >= MIST_TEX.sprite.v0 - 1e-6 && w <= MIST_TEX.sprite.v1 + 1e-6 && u >= 0 && u <= 1, "the river's puff sprites");
  }
});

test("camera-facing; inside the mesh's bounding box at any view", () => {
  const f = [0.5, -0.45, 0.74], fl = Math.hypot(...f), Fv = f.map((x) => x / fl);
  const right = [Fv[2], 0, -Fv[0]].map((x, _, a) => x / Math.hypot(a[0], a[2]));
  const up = [Fv[1] * right[2] - Fv[2] * right[1], Fv[2] * right[0] - Fv[0] * right[2], Fv[0] * right[1] - Fv[1] * right[0]].map((x) => -x);
  const ex = gateSmokeExtents(plan);
  for (const t of [0, 7, 21]) {
    const b = fillGateSmoke(plan, t, ALL, right, up, mistBuffers(plan));
    for (let k = 0; k < plan.puffs.length; k++) {
      const P = (j) => [0, 1, 2].map((c) => b.positions[(4 * k + j) * 3 + c]);
      const e = P(1).map((x, c) => x - P(0)[c]);
      if (Math.hypot(...e) > 0) assert.ok(Math.abs(e[0] * Fv[0] + e[1] * Fv[1] + e[2] * Fv[2]) < 1e-5 * Math.max(1, Math.hypot(...e)), "no depth along the view");
      for (let j = 0; j < 4; j++) { const q = P(j); for (let c = 0; c < 3; c++) assert.ok(q[c] >= ex.min[c] - 1e-3 && q[c] <= ex.max[c] + 1e-3, "inside the bounding box"); }
    }
  }
});

test("wiring: setGlow drives the smoke (hub load, dev buttons, the light-up, the fresh start); the gate lighting up smokes until its burst", () => {
  const mn = src("../src/main.js");
  assert.ok(/stage\.look\.setGlow\(glowFlags\(getDessertDone\(progress\), lightGate\)\)/.test(mn), "hub load (before the warm-up)");
  assert.ok(/setAllSpokesDone\(progress, action === "done"\); if \(stage && stage\.kind === "hub" && stage\.look\) stage\.look\.setGlow\(glowFlags\(getDessertDone\(progress\), 0\)\)/.test(mn), "the dev buttons, live");
  assert.ok(/function lightGateUp\(n\) \{[\s\S]{0,200}stage\.look\.setGlow\(glowFlags\(getDessertDone\(progress\), 0\)\)/.test(mn), "the light-up");
  assert.ok(/onPlayFresh: \(id\) => \{ if \(busy\) return; resetDessert\(progress\); startStage\(id\); \}/.test(mn), "the fresh start reloads the hub (no spoke done: every gate smokes)");
  const s = src("../src/world/dessert/hubGeo.js");
  assert.ok(/smokeOn\[i\] = !gl\.on;/.test(s) && /smoke\.setEnabled\(smokeOn\.some\(Boolean\)\)/.test(s), "smoke exactly where no glow; off when every gate is done");
  assert.ok(/setMistLow\(on\) \{ mistLow = on === true; smokeLow = mistLow;/.test(s), "Graphics Low reaches the smoke");
  // the gate that lights up after a spoke's first finish: kept dark (glowFlags hideN), so it smokes until lightGateUp
  const flags = glowFlags([true, true, false, false, false], 2);
  assert.deepEqual(flags.map((f) => !f), [false, true, true, true, true]);
  const aud = src("../team/reports/T142-shots/tools/audit.mjs");
  assert.ok(/hub: \{ hover: \[[^\]]*"gateSmoke"/.test(aud) && /addGeo\(gateSmokeGeometry\(hub\), "mist"\)/.test(aud), "the audit builds it, hover-tagged");
  const g = gateSmokeGeometry(hub);
  assert.ok(g.part === "gateSmoke" && g.indices.length > 0 && g.indices.length / 3 <= plan.tris);
});

if (!globalThis.document) globalThis.document = { body: { style: {} } };
test("NullEngine: one smoke mesh on matDessertMist (no new material, same vertex layout as the river's mist), switched with setGlow", async () => {
  const env = await loadMikoyEnv();
  const { buildHubLook } = await import("../src/world/dessert/hubGeo.js");
  const scene = new env.Scene(new env.NullEngine());
  const mats0 = ["matDessertMist", "matDessertGlow"];
  const look = buildHubLook(scene, stage);
  const smoke = scene.getMeshByName("dessert-gate-smoke"), mist = scene.getMeshByName("dessert-river-mist");
  assert.ok(smoke && look.meshes.includes(smoke), "in the look's meshes");
  assert.equal(scene.meshes.filter((m) => m.name === "dessert-gate-smoke").length, 1, "one mesh for all 5 gates (+1 draw call)");
  assert.equal(smoke.material, mist.material, "the river's material itself");
  for (const n of mats0) assert.equal(scene.materials.filter((m) => m.name === n).length, 1, `${n} once`);
  assert.equal(look.materials.length, 8, "no new material");
  assert.deepEqual(smoke.getVerticesDataKinds().sort(), mist.getVerticesDataKinds().sort(), "the same vertex layout (the same shader)");
  assert.ok(smoke.hasVertexAlpha && mist.hasVertexAlpha && smoke.isWorldMatrixFrozen && !smoke.receiveShadows && !smoke.isPickable);
  assert.equal(smoke.getTotalIndices(), plan.indices.length);
  assert.ok(smoke.isEnabled(false) && look.smoking().length === 5, "built smoking (before setGlow)");
  look.setGlow([false, false, false, false, false]);
  assert.deepEqual(look.smoking(), ["S1", "S2", "S3", "S4", "S5"]);
  assert.deepEqual(look.glowing(), []);
  const lists = [[true, false, false, false, false], [false, true, true, false, true], [true, true, true, true, false], [false, false, false, false, true]];
  for (const l of lists) {
    look.setGlow(l);
    const sm = look.smoking(), gl = look.glowing();
    assert.deepEqual(gl, hub.gates.filter((_, i) => l[i]).map((g) => g.id));
    assert.deepEqual(sm, hub.gates.filter((_, i) => !l[i]).map((g) => g.id), "smoke exactly on the gates without glow");
    assert.equal(sm.filter((id) => gl.includes(id)).length, 0, "never both");
    assert.ok(smoke.isEnabled(false));
  }
  look.setGlow(ALL);
  assert.ok(!smoke.isEnabled(false) && look.smoking().length === 0 && look.glowing().length === 5, "every spoke done: no smoke, every gate glows");
  assert.equal(look.mistInfo().gateSmoke.on, false);
  look.setGlow([]);
  assert.ok(smoke.isEnabled(false) && look.smoking().length === 5, "reset: every gate smokes again");
  look.setRiverClean(true);
  assert.ok(smoke.isEnabled(false), "the river's flag does not touch the gates");
  look.setMistLow(true);
  assert.equal(look.mistInfo().gateSmoke.low, true);
  assert.equal(look.tris, look.hubTris + look.landTris + look.riverTris + look.skyTris, "not in the hub budgets");
  assert.ok(look.smokeTris === plan.tris);
  look.dispose();
  assert.ok(!scene.getMeshByName("dessert-gate-smoke"), "disposed");
});
