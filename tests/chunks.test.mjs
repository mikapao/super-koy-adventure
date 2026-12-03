// T24 checks: chunk streaming (src/world/chunks.js) and the 5-checkpoint test stage (public/stages/m2a-test.json).
// planChunks() is pure. createChunks() and buildStage() build real meshes under a Babylon NullEngine, so
// chunks.js and stage.js are imported only after loadMikoyEnv() (tests/babylon-node.mjs) installs the import hook.
// The walk oracle (which chunks should be enabled, built or disposed) is written here from the spec, with its own
// rail maths from src/logic/rail.js, not copied from chunks.js.
// Run: node --test tests/chunks.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closestOnRail } from "../src/logic/rail.js";
import { assembleStage } from "../src/world/assemble.js";
import { createRibbon, sampleCentreline } from "../src/world/ribbon.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const m2aJson = read("../public/stages/m2a-test.json");
const m2a = assembleStage(m2aJson);
const RAIL = m2a.rail.map((p) => [p.x, p.y || 0, p.z]);

// T34: v2 ribbons are not chunked as ribbons. stage.js cuts each ribbon into ~20 m "ribbonPart" pieces (with a
// centre x/z) before it calls createChunks. renderParts() below mirrors that temporary split in stage.js (not
// exported there), so these tests plan and stream the same pieces the game does. If stage.js changes its split,
// change this copy too.
const RIBBON_PART = 20;
function renderParts(p) {
  if (p.type !== "ribbon") return [p];
  const rb = createRibbon(p);
  if (!rb) return [];
  const samples = sampleCentreline(rb, 0.5);
  const n = Math.max(1, Math.ceil(rb.length / RIBBON_PART)), per = Math.ceil((samples.length - 1) / n);
  const parts = [];
  for (let i = 0; i < samples.length - 1; i += per) {
    const part = samples.slice(i, Math.min(samples.length, i + per + 1));
    const mid = part[Math.floor(part.length / 2)];
    parts.push({ type: "ribbonPart", x: mid.x, y: mid.y, z: mid.z, samples: part, width: p.width, color: p.color, role: p.role || (p.bridge ? "platform" : undefined) });
  }
  return parts;
}
const M2A_PARTS = m2a.pieces.flatMap(renderParts);
const SIZE = 40, ACTIVE = 80, KEEP = 120;   // spec: chunks of 40 m, enabled within +-80 m, disposed beyond 120 m
const STAGE_ID = "chunktest";

// Rail segments and the point at arc length s (written here, not taken from chunks.js).
function railSegs() {
  const segs = [];
  let acc = 0;
  for (let i = 0; i < RAIL.length - 1; i++) {
    const a = RAIL[i], b = RAIL[i + 1];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (len < 1e-9) continue;
    segs.push({ a, b, len, start: acc });
    acc += len;
  }
  return { segs, total: acc };
}
const RS = railSegs();
const RAIL_LEN = RS.total;
function railXZ(s) {
  const c = Math.max(0, Math.min(RAIL_LEN, s));
  const seg = RS.segs.find((q) => c <= q.start + q.len) || RS.segs[RS.segs.length - 1];
  const f = (c - seg.start) / seg.len;
  return { x: seg.a[0] + (seg.b[0] - seg.a[0]) * f, z: seg.a[2] + (seg.b[2] - seg.a[2]) * f };
}
const railT = (x, z) => closestOnRail(RAIL, { x, y: 0, z }).t;
const centre = (p) => (p.type === "ramp" ? { x: (p.from.x + p.to.x) / 2, z: (p.from.z + p.to.z) / 2 } : { x: p.x, z: p.z });
const chunksModule = async () => { await loadMikoyEnv(); return import("../src/world/chunks.js"); };

// ---- planChunks (pure) ----

test("planChunks (m2a-test): chunk i covers rail distance [40 i, 40 (i+1)) and there are ceil(length / 40) chunks", async () => {
  const { planChunks } = await chunksModule();
  const plan = planChunks(m2a.pieces, RAIL, SIZE);
  assert.equal(plan.chunks.length, Math.ceil(RAIL_LEN / SIZE - 1e-9));
  assert.ok(Math.abs(plan.total - RAIL_LEN) < 1e-6, `plan.total ${plan.total} vs ${RAIL_LEN}`);
  plan.chunks.forEach((c, i) => {
    assert.equal(c.index, i);
    assert.equal(c.t0, i * SIZE);
    assert.equal(c.t1, (i + 1) * SIZE);
  });
  console.log(`# planChunks m2a-test: ${plan.chunks.length} chunks over ${RAIL_LEN.toFixed(1)} m of rail, ${m2a.pieces.length} pieces`);
});

// T34: m2a-test (v2) has no seam or barrier pieces any more (joins are merged ribbons), so the skip is tested by
// adding one seam and one barrier box to the real m2a-test parts, placed on the rail.
test("planChunks (m2a-test): no seam or barrier piece is in any chunk", async () => {
  const { planChunks } = await chunksModule();
  const seam = { type: "box", x: 30, y: 0, z: 0, w: 6, h: 0.1, d: 2.4, seam: true };
  const barrier = { type: "box", x: 30, y: 0, z: 0, w: 6, h: 2, d: 0.6, barrier: true };
  const injected = [...M2A_PARTS, seam, barrier];
  const plan = planChunks(injected, RAIL, SIZE);
  const hidden = injected.filter((p) => p.seam || p.barrier).length;
  assert.equal(hidden, 2, "the two injected seam/barrier boxes are there, so the skip is tested");
  const entries = plan.chunks.flatMap((c) => c.pieces);
  const bad = entries.filter((e) => e.piece.seam || e.piece.barrier);
  assert.equal(bad.length, 0, `seam/barrier pieces in chunks: ${bad.map((e) => e.index).join(",")}`);
  assert.ok(entries.length >= M2A_PARTS.length, "the other pieces are still planned");
  console.log(`# planChunks m2a-test: ${hidden} injected seam/barrier pieces skipped`);
});

test("planChunks (m2a-test): every drawable piece is in exactly one chunk (sliced long boxes keep their full area)", async () => {
  const { planChunks } = await chunksModule();
  const plan = planChunks(M2A_PARTS, RAIL, SIZE); // T34: the ribbon parts, as stage.js plans them
  const drawn = new Map(); // stage piece index -> [{ piece, chunk }]
  const seenPiece = new Set();
  for (const c of plan.chunks) {
    for (const { piece, index } of c.pieces) {
      assert.ok(!seenPiece.has(piece), `piece ${index} appears in two chunks`);
      seenPiece.add(piece);
      if (!drawn.has(index)) drawn.set(index, []);
      drawn.get(index).push({ piece, chunk: c.index });
    }
  }
  let drawable = 0, sliced = 0;
  M2A_PARTS.forEach((p, i) => {
    if (p.seam || p.barrier) { assert.ok(!drawn.has(i), `hidden piece ${i} drawn`); return; }
    drawable++;
    const list = drawn.get(i);
    assert.ok(list, `drawable piece ${i} is in no chunk`);
    if (list.length === 1) {
      assert.equal(list[0].piece, p, `piece ${i} should be the same object when not sliced`);
    } else {
      sliced++;
      assert.equal(p.type, "box", `only boxes are sliced (piece ${i})`);
      const area = list.reduce((s, e) => s + e.piece.w * e.piece.d, 0);
      assert.ok(Math.abs(area - p.w * p.d) < 1e-6, `slices of piece ${i} cover ${area} m2, want ${p.w * p.d}`);
    }
  });
  assert.equal(drawn.size, drawable);
  console.log(`# planChunks m2a-test: ${drawable} drawable pieces, ${sliced} long boxes sliced for rendering`);
});

test("planChunks (m2a-test): each piece sits in chunk floor(t / 40) of its own rail distance t (last chunk clamps)", async () => {
  const { planChunks } = await chunksModule();
  const plan = planChunks(M2A_PARTS, RAIL, SIZE); // T34: the ribbon parts stage.js really plans (they have a centre x/z)
  const last = plan.chunks.length - 1;
  let checked = 0;
  for (const c of plan.chunks) {
    for (const { piece } of c.pieces) {
      const ce = centre(piece);
      const t = railT(ce.x, ce.z);
      const want = Math.min(last, Math.floor(t / SIZE));
      assert.equal(c.index, want, `piece centre (${ce.x}, ${ce.z}) at rail ${t.toFixed(3)} m is in chunk ${c.index}, want ${want}`);
      checked++;
    }
  }
  // T34: was "> 1000" for the v1 piece list. The v2 render parts give 458 entries, so check that every planned entry was visited.
  assert.ok(checked >= M2A_PARTS.length, `only ${checked} entries checked of ${M2A_PARTS.length}`);
});

test("planChunks (synthetic 200 m rail): boundary at 40 m goes to chunk 1, barrier and seam skipped, far piece clamps to the last chunk", async () => {
  const { planChunks } = await chunksModule();
  const rail = [[0, 0, 0], [0, 0, 200]];
  const box = (z, extra = {}) => ({ type: "box", x: 0, y: 0, z, w: 6, h: 1, d: 2, ...extra });
  const pieces = [
    box(10),                                   // 0 -> chunk 0
    box(40),                                   // 1 -> t = 40 exactly -> chunk 1
    box(10, { barrier: true }),                // 2 skipped
    box(50, { seam: true }),                   // 3 skipped
    box(199),                                  // 4 -> chunk 4
    box(400),                                  // 5 beyond the rail end -> clamps to t = 200 -> chunk 4
    { type: "ramp", from: { x: -2, y: 0, z: 160 }, to: { x: 2, y: 1, z: 170 }, w: 4, h: 0.3 }, // 6 centre z = 165 -> chunk 4
  ];
  const plan = planChunks(pieces, rail, SIZE);
  assert.equal(plan.chunks.length, 5);
  const idx = plan.chunks.map((c) => c.pieces.map((e) => e.index));
  assert.deepEqual(idx, [[0], [1], [], [], [4, 5, 6]]);
});

test("planChunks (synthetic 200 m rail along x): a 100 m box (x 50..150) is sliced into one slice per chunk it crosses", async () => {
  const { planChunks } = await chunksModule();
  const plan = planChunks([{ type: "box", x: 100, y: 0, z: 0, w: 100, h: 1, d: 6 }], [[0, 0, 0], [200, 0, 0]], SIZE);
  // The box spans rail distance 50..150 m, so it crosses chunks 1, 2 and 3 (slice centres 66.7, 100, 133.3 m).
  const slices = plan.chunks.map((c) => c.pieces.length);
  assert.deepEqual(slices, [0, 1, 1, 1, 0]);
  const total = plan.chunks.flatMap((c) => c.pieces).reduce((s, e) => s + e.piece.w, 0);
  assert.ok(Math.abs(total - 100) < 1e-6, `slice widths sum to ${total}`);
});

// ---- createChunks under NullEngine: a walk along m2a-test, checked against the spec ----

// Walks the rail forward, then back, calling update() each step. Records violations instead of throwing so the
// result can be asserted by several tests. Shared by the streaming tests below (run once).
let walkPromise = null;
function runWalk() {
  if (walkPromise) return walkPromise;
  walkPromise = (async () => {
    const env = await loadMikoyEnv();
    const { createChunks } = await import("../src/world/chunks.js");
    const { buildPiece } = await import("../src/world/pieces.js");
    const { resolveTheme } = await import("../src/world/themes.js");
    const engine = new env.NullEngine();
    const scene = new env.Scene(engine);
    const theme = resolveTheme("forest");
    const chunks = createChunks({
      pieces: M2A_PARTS, rail: RAIL, stageId: STAGE_ID,
      buildPiece: (p, i) => buildPiece(scene, p, theme, i),
    });
    const plan = chunks.plan;
    const meshesOf = (index) => scene.meshes.filter((m) => !m.isDisposed() && m.name.startsWith(`stage-${STAGE_ID}-c${index}-`));

    const out = {
      visits: 0, maxOn: 0, maxBuilt: 0, bandVisits: 0, maxKeptGap: 0, maxKeptGapAt: null,
      violations: { window: [], identity: [], band: [], disposed: [], counts: [] },
    };
    const present = new Map(); // chunk index -> meshes seen after the previous visit

    function visit(s) {
      const { x, z } = railXZ(s);
      chunks.update(x, z);
      const t = railT(x, z);
      out.visits++;
      let on = 0, built = 0;
      for (const c of plan.chunks) {
        if (!c.pieces.length) continue;
        const ms = meshesOf(c.index);
        const inWindow = c.t1 > t - ACTIVE && c.t0 <= t + ACTIVE;
        const gap = Math.max(c.t0 - t, t - c.t1);
        if (ms.length) built++;
        const tag = `chunk ${c.index} (${c.t0}-${c.t1} m) at t=${t.toFixed(1)}`;
        if (inWindow) {
          on++;
          if (!ms.length || !ms.every((m) => m.isEnabled())) out.violations.window.push(`${tag}: not enabled`);
          const before = present.get(c.index);
          if (before && !(before.length === ms.length && before.every((m) => ms.includes(m)))) out.violations.identity.push(`${tag}: rebuilt instead of re-enabled`);
        } else if (ms.length) {
          if (!ms.every((m) => !m.isEnabled())) out.violations.band.push(`${tag}: outside the window but enabled`);
          if (gap > ACTIVE && gap <= KEEP) out.bandVisits++;
          if (gap > out.maxKeptGap) { out.maxKeptGap = gap; out.maxKeptGapAt = `${tag}, gap ${gap.toFixed(1)} m`; }
        } else if (present.has(c.index) && gap <= KEEP) {
          out.violations.disposed.push(`${tag}: disposed at gap ${gap.toFixed(1)} m (<= ${KEEP})`);
        }
        if (ms.length) present.set(c.index, ms); else present.delete(c.index);
      }
      const k = chunks.counts();
      if (k.active !== on || k.built !== built) out.violations.counts.push(`t=${t.toFixed(1)}: counts() says active ${k.active} built ${k.built}, scene has ${on} / ${built}`);
      out.maxOn = Math.max(out.maxOn, on);
      out.maxBuilt = Math.max(out.maxBuilt, built);
    }

    const step = 23.7; // not a multiple of 40, so window edges never sit exactly on a chunk edge
    for (let s = 0; s <= RAIL_LEN; s += step) visit(s);
    for (let s = RAIL_LEN; s >= 0; s -= step) visit(s);
    chunks.dispose();
    out.afterDispose = scene.meshes.filter((m) => !m.isDisposed() && m.name.startsWith(`stage-${STAGE_ID}-`)).length;
    return out;
  })();
  return walkPromise;
}

test("createChunks update() (m2a-test walk): at most 5 chunks are enabled at any point", async () => {
  const run = await runWalk();
  console.log(`# createChunks walk: ${run.visits} visits, max enabled ${run.maxOn}, max built ${run.maxBuilt}, band visits ${run.bandVisits}`);
  assert.ok(run.maxOn <= 5, `${run.maxOn} chunks enabled at once`);
  assert.ok(run.maxOn >= 3, `only ${run.maxOn} enabled: the window is not being applied`);
});

test("createChunks update() (m2a-test walk): exactly the chunks within +-80 m of Mikoy are enabled", async () => {
  const run = await runWalk();
  assert.deepEqual(run.violations.window, [], run.violations.window.slice(0, 5).join("; "));
});

test("createChunks update() (m2a-test walk): chunks 80-120 m away stay built but disabled, and re-entry re-enables the same mesh", async () => {
  const run = await runWalk();
  assert.ok(run.bandVisits > 0, "the walk never had a built chunk in the 80-120 m band");
  assert.deepEqual(run.violations.band, [], run.violations.band.slice(0, 5).join("; "));
  assert.deepEqual(run.violations.identity, [], run.violations.identity.slice(0, 5).join("; "));
  assert.deepEqual(run.violations.disposed, [], run.violations.disposed.slice(0, 5).join("; "));
});

test("createChunks update() (m2a-test walk): chunks beyond 120 m of rail distance are disposed", async () => {
  const run = await runWalk();
  console.log(`# createChunks walk: largest gap of a built, disabled chunk = ${run.maxKeptGap.toFixed(1)} m (${run.maxKeptGapAt})`);
  assert.ok(run.maxKeptGap <= KEEP, `a built chunk is kept at ${run.maxKeptGap.toFixed(1)} m (${run.maxKeptGapAt})`);
});

test("createChunks counts() agrees with the meshes in the scene on every visit; dispose() removes them", async () => {
  const run = await runWalk();
  assert.deepEqual(run.violations.counts, [], run.violations.counts.slice(0, 5).join("; "));
  assert.equal(run.afterDispose, 0, "meshes left after dispose()");
});

// ---- buildStage (src/world/stage.js) on m2a-test ----

test("assembleStage (m2a-test): 5 checkpoints, a goal, and a rail that runs start to goal", () => {
  assert.equal(m2a.checkpoints.length, 5, `checkpoints: ${m2a.checkpoints.length}`);
  assert.ok(m2a.goal && Number.isFinite(m2a.goal.x) && Number.isFinite(m2a.goal.z), "goal set");
  assert.equal(m2a.theme, "forest");
  assert.ok(RAIL.length > 2, "rail has points");
});

test("buildStage (m2a-test): wires chunks in, keeps every piece for collision, and reports chunk counts", async () => {
  const env = await loadMikoyEnv();
  const { buildStage } = await import("../src/world/stage.js");
  const engine = new env.NullEngine();
  const scene = new env.Scene(engine);
  const stage = buildStage(scene, m2aJson, cfg.player);
  assert.equal(stage.checkpoints.length, 5);
  assert.equal(stage.pieces.length, m2a.pieces.length);
  const k0 = stage.chunkCounts();
  assert.ok(k0.active >= 1 && k0.active <= 5, `active at start ${k0.active}`);
  assert.equal(k0.chunks, Math.ceil(RAIL_LEN / SIZE - 1e-9));

  // Draw-call proxy: enabled meshes in the scene (stage chunks plus checkpoint and goal meshes).
  // Triangles: enabled index count / 3. Sampled every 25 m of rail, a NullEngine count, not a browser count.
  const samples = [];
  for (let s = 0; s <= RAIL_LEN; s += 25) {
    const { x, z } = railXZ(s);
    stage.update(x, z);
    const en = scene.meshes.filter((m) => m.isEnabled() && !m.isDisposed() && m.getTotalIndices() > 0);
    const tris = en.reduce((a, m) => a + m.getTotalIndices() / 3, 0);
    samples.push({ meshes: en.length, tris });
  }
  const avg = (k) => samples.reduce((a, s) => a + s[k], 0) / samples.length;
  const max = (k) => Math.max(...samples.map((s) => s[k]));
  console.log(`# buildStage m2a-test (NullEngine, every 25 m): enabled meshes avg ${avg("meshes").toFixed(1)} max ${max("meshes")}; triangles avg ${avg("tris").toFixed(0)} max ${max("tris")}; ${RAIL_LEN.toFixed(0)} m, ${stage.pieces.length} pieces`);
  assert.ok(max("meshes") < 60, `enabled meshes peak ${max("meshes")}`);
  stage.dispose();
});

// ---- Spawn facing (src/main.js startStage, faceAlongRail) ----

// The Commander's fix: startStage() calls faceAlongRail() right after respawn(-1), and faceAlongRail() sets
// yaw = atan2(tangent.x, tangent.z) from closestOnRail(stage.rail, pos). main.js imports Babylon and the DOM, so
// these are source checks plus the same maths run on each stage's spawn. Mikoy's front is +Z at yaw 0
// (src/actors/mikoy.js header), so yaw = atan2(x, z) turns her onto the rail direction.
const MAIN = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
const angleDiff = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

test("main.js startStage(): calls faceAlongRail() right after respawn(-1) (source check)", () => {
  assert.match(MAIN, /respawn\(-1\);\s*\n\s*faceAlongRail\(\);/, "startStage no longer calls faceAlongRail() after respawn(-1)");
});

test("main.js faceAlongRail(): derives yaw from the rail tangent at the player's position (source check)", () => {
  const m = MAIN.match(/function faceAlongRail\(\)\s*\{([\s\S]*?)\n  \}/);
  assert.ok(m, "faceAlongRail() not found");
  assert.match(m[1], /closestOnRail\(stage\.rail,\s*pos\)\.tangent/, "faceAlongRail does not read the rail tangent");
  assert.match(m[1], /yaw = Math\.atan2\(t\.x, t\.z\)/, "faceAlongRail does not set yaw = atan2(t.x, t.z)");
});

for (const id of ["forest", "sections-demo", "m2a-test"]) {
  test(`spawn facing (${id}): yaw from faceAlongRail's maths at the spawn matches the rail start`, () => {
    const st = assembleStage(read(`../public/stages/${id}.json`));
    const rail = st.rail.map((p) => [p.x, p.y || 0, p.z]);
    // What faceAlongRail() computes: the rail tangent at the spawn, then atan2(x, z).
    const tan = closestOnRail(rail, { x: st.spawn.x, y: st.spawn.y, z: st.spawn.z }).tangent;
    const yawFromSpawn = Math.atan2(tan.x, tan.z);
    // The rail start: direction of the first non-degenerate rail segment (independent of closestOnRail).
    let a = null, b = null;
    for (let i = 0; i < rail.length - 1 && !b; i++) {
      if (Math.hypot(rail[i + 1][0] - rail[i][0], rail[i + 1][2] - rail[i][2]) > 1e-9) { a = rail[i]; b = rail[i + 1]; }
    }
    const railStartYaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
    const diff = angleDiff(yawFromSpawn, railStartYaw);
    console.log(`# spawn facing ${id}: spawn (${st.spawn.x}, ${st.spawn.z}), faceAlongRail yaw ${(yawFromSpawn * 180 / Math.PI).toFixed(1)} deg, rail start yaw ${(railStartYaw * 180 / Math.PI).toFixed(1)} deg, difference ${(diff * 180 / Math.PI).toFixed(2)} deg`);
    assert.ok(Math.abs(diff) < 0.01, `faceAlongRail yaw ${(yawFromSpawn * 180 / Math.PI).toFixed(1)} deg vs rail start ${(railStartYaw * 180 / Math.PI).toFixed(1)} deg`);
  });
}
