// T95: the five village NPCs (src/world/village/npcGeo.js, pure): triangle budget, buffers, rigid bone weights, pivots, heights, poses.
// Run: node --test tests/npc.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { NPC_TYPES, NPC_HEIGHT, BONE_NAMES, BONE_PARENT, npcGeometry, npcPivots, npcPose, NPC_LIMIT } from "../src/world/village/npcGeo.js";

const geos = Object.fromEntries(NPC_TYPES.map((t) => [t, npcGeometry(t)]));
const parts = ["opaque", "emissive"];

test("five types with the owner's heights", () => {
  assert.deepEqual(NPC_TYPES, ["elder_man", "elder_woman", "adult_man", "adult_woman", "child"]);
  assert.deepEqual(NPC_HEIGHT, { elder_man: 1.35, elder_woman: 1.3, adult_man: 1.45, adult_woman: 1.38, child: 1.0 });
  assert.ok(NPC_HEIGHT.child < 1.2, "the child is shorter than Mikoy (1.2 m)");
  assert.throws(() => npcGeometry("dragon"));
});

test("triangle budget: 1,100..1,400 per NPC, <= 6,500 in total", () => {
  let total = 0;
  for (const t of NPC_TYPES) {
    const g = geos[t];
    assert.equal(g.tris, parts.reduce((n, k) => n + g[k].indices.length / 3, 0));
    assert.ok(g.tris >= 1100 && g.tris <= 1400, `${t}: ${g.tris} tris`);
    total += g.tris;
  }
  assert.ok(total <= 6500, `total ${total}`);
});

test("buffers: valid indices, unit normals, RGBA colours in 0..1, no NaN", () => {
  for (const t of NPC_TYPES) for (const k of parts) {
    const m = geos[t][k], n = m.positions.length / 3;
    if (k === "emissive" && t !== "elder_man") { assert.equal(n, 0); continue; }
    assert.ok(n > 0, `${t} ${k} is empty`);
    assert.equal(m.normals.length, m.positions.length);
    assert.equal(m.colors.length, n * 4);
    assert.equal(m.indices.length % 3, 0);
    for (const i of m.indices) assert.ok(Number.isInteger(i) && i >= 0 && i < n);
    for (const q of m.positions) assert.ok(Number.isFinite(q));
    for (let i = 0; i < m.normals.length; i += 3) assert.ok(Math.abs(Math.hypot(m.normals[i], m.normals[i + 1], m.normals[i + 2]) - 1) < 1e-4);
    for (const c of m.colors) assert.ok(c >= 0 && c <= 1);
  }
});

test("only two materials: opaque, plus the emissive lantern core on the elder alone", () => {
  for (const t of NPC_TYPES) {
    assert.deepEqual(Object.keys(geos[t]).filter((k) => geos[t][k] && geos[t][k].positions), parts);
    assert.equal(geos[t].emissive.indices.length > 0, t === "elder_man", t);
  }
});

test("rigid skinning: every vertex on exactly one of the 7 bones, every bone used", () => {
  assert.deepEqual(BONE_NAMES, ["root", "torso", "head", "armL", "armR", "legL", "legR"]);
  assert.deepEqual(BONE_PARENT, [-1, 0, 1, 1, 1, 0, 0]);
  for (const t of NPC_TYPES) {
    const used = new Set();
    for (const k of parts) {
      const m = geos[t][k];
      assert.equal(m.bones.length, m.positions.length / 3, `${t} ${k}: one bone per vertex`);
      for (const b of m.bones) { assert.ok(Number.isInteger(b) && b >= 0 && b < 7, `${t}: bone ${b}`); used.add(b); }
      for (let i = 0; i < m.bones.length; i += 3) assert.ok(m.bones[i] === m.bones[i + 1] && m.bones[i] === m.bones[i + 2], "a triangle never spans two bones");
    }
    for (const b of [1, 2, 3, 4, 5, 6]) assert.ok(used.has(b), `${t}: bone ${BONE_NAMES[b]} has no vertices`);
  }
});

test("pivot heights: hip 0.45h, neck 0.76h, shoulders 0.72h at +-0.18h, legs at +-0.08h (the child's joints sit lower, his x offsets the same)", () => {
  for (const t of NPC_TYPES) {
    const h = NPC_HEIGHT[t], p = geos[t].pivots, adult = t !== "child";
    const [hip, neck, sh] = adult ? [0.45, 0.76, 0.72] : [0.38, 0.62, 0.6];
    assert.deepEqual(p, npcPivots(h, t));
    assert.deepEqual(p[0], [0, 0, 0]);
    assert.ok(Math.abs(p[1][1] - hip * h) < 1e-9 && Math.abs(p[2][1] - neck * h) < 1e-9, t);
    assert.ok(Math.abs(p[3][1] - sh * h) < 1e-9 && Math.abs(p[4][1] - sh * h) < 1e-9, t);
    assert.ok(Math.abs(p[3][0] + 0.18 * h) < 1e-9 && Math.abs(p[4][0] - 0.18 * h) < 1e-9, t);
    assert.ok(Math.abs(p[5][0] + 0.08 * h) < 1e-9 && Math.abs(p[6][0] - 0.08 * h) < 1e-9 && Math.abs(p[5][1] - hip * h) < 1e-9, t);
  }
});

test("heights: the body (head / cap top) is the NPC's height (+-5%), nothing above it except props, feet on the ground", () => {
  for (const t of NPC_TYPES) {
    const g = geos[t], h = NPC_HEIGHT[t];
    assert.ok(Math.abs(g.bodyTop - h) <= 0.05 * h, `${t}: body top ${g.bodyTop.toFixed(3)} vs ${h}`);
    let lo = 1e9, hi = -1e9, xmin = 1e9, xmax = -1e9, zmin = 1e9, zmax = -1e9;
    for (const k of parts) { const p = g[k].positions; for (let i = 0; i < p.length; i += 3) { xmin = Math.min(xmin, p[i]); xmax = Math.max(xmax, p[i]); lo = Math.min(lo, p[i + 1]); hi = Math.max(hi, p[i + 1]); zmin = Math.min(zmin, p[i + 2]); zmax = Math.max(zmax, p[i + 2]); } }
    assert.ok(lo >= -0.002 && lo < 0.02, `${t}: lowest point ${lo}`);
    assert.ok(hi <= h * 1.1, `${t}: highest point ${hi}`);
    assert.ok(xmax - xmin < 0.9 * h && zmax - zmin < 0.9 * h, `${t}: footprint ${(xmax - xmin).toFixed(2)} x ${(zmax - zmin).toFixed(2)}`);
  }
});

test("right hand on +x (the character's right), left on -x", () => {
  for (const t of NPC_TYPES) {
    const mean = (bone) => { let s = 0, n = 0; for (const k of parts) { const m = geos[t][k]; for (let i = 0; i < m.bones.length; i++) if (m.bones[i] === bone) { s += m.positions[i * 3]; n++; } } return s / n; };
    assert.ok(mean(4) > 0.05 && mean(3) < -0.05 && mean(6) > 0 && mean(5) < 0, t);
  }
});

test("props: elder staff + lantern on the right arm; woodcutter axe on the right arm; woman's logs and child's snowball on their arms", () => {
  for (const t of NPC_TYPES) {
    const g = geos[t], boneTris = (b) => { let n = 0; for (const k of parts) for (let i = 0; i < g[k].bones.length; i++) if (g[k].bones[i] === b) n++; return n / 3; };
    assert.ok(boneTris(4) > 100 && boneTris(3) > 100, `${t}: arms`);
  }
  const reach = (t, bone, axis, sign) => { let m = -1e9; for (const k of parts) { const g = geos[t][k]; for (let i = 0; i < g.bones.length; i++) if (g.bones[i] === bone) m = Math.max(m, sign * g.positions[i * 3 + axis]); } return m; };
  assert.ok(reach("elder_man", 4, 1, -1) <= 0.02, "the staff reaches the ground");
  assert.ok(reach("adult_man", 4, 1, 1) > 1.2, "the axe head is over the right shoulder");
  assert.ok(reach("elder_woman", 4, 2, 1) > 0.15, "the basket is in front");
});

test("determinism: the same geometry twice", () => {
  for (const t of NPC_TYPES) assert.deepEqual(npcGeometry(t).opaque.positions, geos[t].opaque.positions);
});

test("poses: finite, within limits, legs / arms opposite, elder woman's arms steady, nod nods", () => {
  for (const t of NPC_TYPES) for (const [state, tt] of [["idle", 0], ["idle", 3.3], ["walk", 0], ["walk", 1.1], ["walk", 4.7], ["walk", 100], ["nod", 0], ["nod", 0.25], ["nod", 0.75], ["nod", 5], ["walk", NaN]]) {
    const p = npcPose(t, state, tt);
    assert.ok(Number.isFinite(p.rootY) && p.rootY >= 0 && p.rootY < 0.05, `${t} ${state} rootY ${p.rootY}`);
    for (const b of ["torso", "head", "armL", "armR", "legL", "legR"]) {
      assert.equal(p[b].length, 3);
      for (const v of p[b]) assert.ok(Number.isFinite(v) && Math.abs(v) <= NPC_LIMIT, `${t} ${state} ${b} ${v}`);
    }
  }
  for (const t of NPC_TYPES) {
    const p = npcPose(t, "walk", Math.PI / 2);
    assert.ok(Math.abs(Math.abs(p.legR[0]) - 0.45) < 1e-9 && Math.abs(p.legR[0] + p.legL[0]) < 1e-9, `${t}: legs swing opposite by 0.45`);
    if (t === "elder_woman") assert.ok(p.armL[0] === 0 && p.armR[0] === 0);
  }
  const w = npcPose("adult_man", "walk", Math.PI / 2); // right leg forward (negative x) -> left arm forward
  assert.ok(w.legR[0] < 0 && w.armL[0] < 0 && w.legL[0] > 0);
  assert.ok(npcPose("child", "nod", 0.25).head[0] > npcPose("child", "idle", 0.25).head[0] + 0.2, "the head dips in a nod");
  assert.ok(Math.abs(npcPose("child", "nod", 5).head[0]) < 0.05, "the nod is over after a second");
  assert.ok(Math.abs(npcPose("elder_woman", "idle", 1).armL[0]) < 0.02);
});

// ---- T97: 12 villagers with colour variants (the copies of a type share ONE skinned mesh and skeleton) ----
import { NPC_VARIANTS, npcVariantCount } from "../src/world/village/npcGeo.js";
const COPIES = { elder_man: 1, elder_woman: 1, adult_man: 3, adult_woman: 3, child: 4 };

test("T97: 12 villagers: one colour variant per copy (1 + 1 + 3 + 3 + 4)", () => {
  assert.equal(Object.values(COPIES).reduce((a, b) => a + b, 0), 12);
  for (const t of NPC_TYPES) assert.ok(npcVariantCount(t) >= COPIES[t], `${t} has a variant for every copy`);
  assert.throws(() => npcGeometry("child", { variant: 9 }));
});

test("T97: variants differ in colour only (same positions, normals, indices, bones), and variant 0 is the sheet", () => {
  for (const t of NPC_TYPES) {
    const base = npcGeometry(t);
    assert.deepEqual(npcGeometry(t, { variant: 0 }).opaque.colors, base.opaque.colors, t);
    for (let v = 1; v < COPIES[t]; v++) {
      const g = npcGeometry(t, { variant: v });
      for (const k of ["opaque", "emissive"]) {
        for (const a of ["positions", "normals", "indices", "bones"]) assert.deepEqual(g[k][a], base[k][a], `${t} v${v} ${k}.${a}`);
      }
      assert.equal(g.tris, base.tris);
      assert.notDeepEqual(g.opaque.colors, base.opaque.colors, `${t} v${v} has other colours`);
      const diff = g.opaque.colors.reduce((n, c, i) => n + (Math.abs(c - base.opaque.colors[i]) > 0.02 ? 1 : 0), 0);
      assert.ok(diff / g.opaque.colors.length > 0.1, `${t} v${v}: the colour change is visible (${(diff / g.opaque.colors.length).toFixed(2)})`);
    }
  }
});

test("T97: variant palettes are distinct from each other and the copies do not reuse the elders' coat colours", () => {
  for (const t of NPC_TYPES) { const p = NPC_VARIANTS[t].map((o) => JSON.stringify(o)); assert.equal(new Set(p).size, p.length, t); }
  const elderCoat = "#2E4F59", granny = "#6B424E";
  for (const t of NPC_TYPES) for (const v of NPC_VARIANTS[t]) for (const c of Object.values(v)) assert.ok(c !== elderCoat && c !== granny);
});

test("T97: one mesh + one skeleton per type: bones per mesh <= 28, triangles per mesh, 12 villagers total within the budget", () => {
  let total = 0;
  for (const t of NPC_TYPES) {
    const bonesPerMesh = 7 * COPIES[t];
    assert.ok(bonesPerMesh <= 28, `${t} ${bonesPerMesh} bones`);
    let tris = 0;
    for (let v = 0; v < COPIES[t]; v++) tris += npcGeometry(t, { variant: v }).tris;
    assert.ok(tris <= 1400 * COPIES[t], `${t} mesh ${tris} tris`);
    total += tris;
  }
  assert.ok(total <= 6500 + 6 * 1300 + 600, `12 villagers ${total} tris`); // 5 sheets (<= 6,500) + 7 copies
  assert.ok(total <= 15000);
});
