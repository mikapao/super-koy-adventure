// T124: the Ice Wolf Guardian boss model (src/actors/boss/wolfModel.js, baked by scripts/boss/sculpt-wolf.mjs) and its glb
// export (scripts/boss/export-wolf-glb.mjs). Pure Node: no Babylon, no DOM. Run: node --test tests/t124-wolf.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildWolf, WOLF_COLORS, WOLF_HEIGHT, WOLF_JITTER, WOLF_SCALE } from "../src/actors/boss/wolfModel.js";
import { buildWolfGlb } from "../scripts/boss/export-wolf-glb.mjs";

const model = buildWolf();
const S = WOLF_SCALE; // T129: the wolf is 0.7x its T124 size; the size ranges below are the T124 ones times S
const N = model.tris;
const vert = (i) => [model.positions[i * 3], model.positions[i * 3 + 1], model.positions[i * 3 + 2]];
const face = (f) => [vert(f * 3), vert(f * 3 + 1), vert(f * 3 + 2)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalOf = (v) => cross(sub(v[1], v[0]), sub(v[2], v[0]));
const centroid = (v) => [0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a]) / 3);
const allVerts = Array.from({ length: N * 3 }, (_, i) => vert(i));
const boneName = (i) => model.bones[model.boneOf[i]].name;

const BONES = {
  Root: null, Pelvis: "Root", Spine1: "Pelvis", Spine2: "Spine1", Neck: "Spine2", Head: "Neck", Jaw: "Head", Ear_L: "Head", Ear_R: "Head",
  Tail1: "Pelvis", Tail2: "Tail1", Tail3: "Tail2",
};
for (const s of ["L", "R"]) {
  Object.assign(BONES, {
    [`FrontLeg_${s}_Clavicle`]: "Spine2", [`FrontLeg_${s}_UpperArm`]: `FrontLeg_${s}_Clavicle`, [`FrontLeg_${s}_Forearm`]: `FrontLeg_${s}_UpperArm`, [`FrontLeg_${s}_Paw`]: `FrontLeg_${s}_Forearm`,
    [`HindLeg_${s}_Thigh`]: "Pelvis", [`HindLeg_${s}_Calf`]: `HindLeg_${s}_Thigh`, [`HindLeg_${s}_Hock`]: `HindLeg_${s}_Calf`, [`HindLeg_${s}_Paw`]: `HindLeg_${s}_Hock`,
  });
}

test("triangle budget: 1,080 to 1,320 in total (eyes included), flat non-indexed arrays", () => {
  assert.ok(N >= 1080 && N <= 1320, "tris " + N);
  assert.equal(model.positions.length, N * 9);
  assert.equal(model.colors.length, N * 12);
  assert.equal(model.boneOf.length, N * 3);
  assert.equal(model.keys.length, N);
  for (const x of model.positions) assert.ok(Number.isFinite(x));
});

test("size (T129: 0.7x T124): ear tips 4.0-4.4 m (WOLF_HEIGHT), nose to tail tip 4.9-5.6 m, shoulder 2.94-3.36 m", () => {
  assert.equal(S, 0.7);
  const maxY = Math.max(...allVerts.map((v) => v[1]));
  assert.ok(maxY >= 5.7 * S && maxY <= 6.3 * S, "height " + maxY);
  assert.ok(Math.abs(maxY - WOLF_HEIGHT) < 0.05, "WOLF_HEIGHT " + WOLF_HEIGHT + " vs " + maxY);
  const top = allVerts.map((v, i) => [v, boneName(i)]).filter(([v]) => v[1] > maxY - 0.01);
  assert.ok(top.every(([, b]) => b.startsWith("Ear_")), "the highest points are the ear tips");
  const zs = allVerts.map((v) => v[2]);
  const length = Math.max(...zs) - Math.min(...zs);
  assert.ok(length >= 7.0 * S && length <= 8.0 * S, "length " + length);
  // shoulder: the top of the body over the front legs (withers + mane over the shoulders), head and neck left out
  const fz = (model.bounds.paws.FrontLeg_R_Paw.min[2] + model.bounds.paws.FrontLeg_R_Paw.max[2]) / 2;
  const sh = allVerts.filter((v, i) => Math.abs(v[2] - fz) < 1.2 * S && !/Head|Ear|Jaw|Neck/.test(boneName(i))).map((v) => v[1]);
  const shoulder = Math.max(...sh);
  assert.ok(shoulder >= 4.2 * S && shoulder <= 4.8 * S, "shoulder " + shoulder);
});

test("paws on the ground, root centred between the four paws, facing +Z (the nose is the front-most point)", () => {
  const minY = Math.min(...allVerts.map((v) => v[1]));
  assert.ok(Math.abs(minY) <= 0.02, "lowest y " + minY);
  const paws = model.bounds.paws;
  assert.deepEqual(Object.keys(paws).sort(), ["FrontLeg_L_Paw", "FrontLeg_R_Paw", "HindLeg_L_Paw", "HindLeg_R_Paw"]);
  const c = Object.values(paws).map((b) => [(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2]);
  const mx = c.reduce((s, p) => s + p[0], 0) / 4, mz = c.reduce((s, p) => s + p[1], 0) / 4;
  assert.ok(Math.abs(mx) < 0.01 && Math.abs(mz) < 0.1, `paw centre ${mx} ${mz}`);
  for (const b of Object.values(paws)) assert.ok(b.min[1] <= 0.02, "every paw touches the ground");
  assert.ok((paws.FrontLeg_R_Paw.min[2] + paws.FrontLeg_R_Paw.max[2]) / 2 > 1, "front paws at +z");
  assert.ok(paws.FrontLeg_R_Paw.min[0] > 0 && paws.FrontLeg_L_Paw.max[0] < 0, "*_R on +x, *_L on -x");
  const maxZ = Math.max(...allVerts.map((v) => v[2]));
  const front = allVerts.map((v, i) => [v, i]).filter(([v]) => v[2] > maxZ - 0.01);
  assert.ok(front.every(([v, i]) => boneName(i) === "Head" && Math.abs(v[0]) < 0.05 && v[1] > 4 * S), "the nose tip (Head bone, on the centre line) is the front-most point");
  assert.ok(front.some(([, i]) => model.keys[Math.floor(i / 3)] === "deep"), "the nose tip is the dark nose colour");
  const minZ = Math.min(...allVerts.map((v) => v[2]));
  assert.ok(allVerts.some((v, i) => v[2] < minZ + 0.01 && boneName(i) === "Tail3"), "the tail tip is the rear-most point");
  for (const a of [0, 1, 2]) for (const v of allVerts) assert.ok(v[a] >= model.bounds.min[a] - 1e-6 && v[a] <= model.bounds.max[a] + 1e-6, "bounds hold every vertex");
});

test("mirror-symmetric across x = 0 (every vertex has a mirror within 1 cm; bones mirror too)", () => {
  const cell = (x) => Math.round(x * 100);
  const grid = new Map();
  for (const v of allVerts) { const k = cell(v[0]) + "," + cell(v[1]) + "," + cell(v[2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(v); }
  const near = (x, y, z) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = grid.get(`${cell(x) + a},${cell(y) + b},${cell(z) + c}`);
      if (l && l.some((v) => Math.hypot(v[0] - x, v[1] - y, v[2] - z) <= 0.01)) return true;
    }
    return false;
  };
  let bad = 0;
  for (const v of allVerts) if (!near(-v[0], v[1], v[2])) bad++;
  assert.equal(bad, 0, bad + " vertices without a mirror");
  for (const b of model.bones) {
    if (b.name.includes("_R")) {
      const l = model.bones.find((o) => o.name === b.name.replace("_R", "_L"));
      assert.ok(Math.abs(l.pivot[0] + b.pivot[0]) < 1e-6 && l.pivot[1] === b.pivot[1] && l.pivot[2] === b.pivot[2], b.name + " mirrors " + l.name);
      assert.ok(b.pivot[0] > 0, b.name + " is on +x");
    } else if (!b.name.includes("_L")) assert.equal(b.pivot[0], 0, b.name + " on the centre plane");
  }
});

test("no degenerate triangles", () => {
  for (let f = 0; f < N; f++) {
    const v = face(f), n = normalOf(v);
    const area = Math.hypot(...n) / 2;
    assert.ok(area > 1e-5, "face " + f + " area " + area);
  }
});

// Closed pieces: group faces by shared vertex positions (union-find). Every closed piece must be wound outward: a point a
// little outside a face (along its normal) is outside the piece, a point a little inside is inside it (ray parity).
function pieces() {
  const key = (v) => v.map((x) => Math.round(x * 10000)).join();
  const id = new Map(), parent = [];
  const find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  const vid = (v) => { const k = key(v); if (!id.has(k)) { id.set(k, parent.length); parent.push(parent.length); } return id.get(k); };
  const fv = [];
  for (let f = 0; f < N; f++) { const ids = face(f).map(vid); fv.push(ids); parent[find(ids[1])] = find(ids[0]); parent[find(ids[2])] = find(ids[0]); }
  const groups = new Map();
  fv.forEach((ids, f) => { const r = find(ids[0]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(f); });
  return [...groups.values()].map((fs) => {
    const edges = new Map();
    for (const f of fs) for (let k = 0; k < 3; k++) { const a = fv[f][k], b = fv[f][(k + 1) % 3], e = a < b ? a + "," + b : b + "," + a; edges.set(e, (edges.get(e) || 0) + 1); }
    return { faces: fs, closed: [...edges.values()].every((c) => c === 2) };
  });
}
function inside(p, tris) {
  let hits = 0;
  const d = [0.5773, 0.5774, 0.5775];
  for (const [a, b, c] of tris) {
    const e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-14) continue;
    const s = sub(p, a), u = dot(s, h) / det;
    if (u < 0 || u > 1) continue;
    const q = cross(s, e1), v = dot(d, q) / det;
    if (v < 0 || u + v > 1) continue;
    if (dot(e2, q) / det > 0) hits++;
  }
  return hits % 2 === 1;
}

test("every closed piece (the body and each hand-built shard, ear, toe, nose, tail tip) is closed and wound outward", () => {
  const ps = pieces();
  const body = ps.reduce((a, b) => (b.faces.length > a.faces.length ? b : a));
  assert.ok(body.closed, "the body surface is closed (no holes)");
  assert.ok(body.faces.length > 600, "the body is one surface: " + body.faces.length);
  const open = ps.filter((p) => !p.closed);
  // only the eyes may be open (flush diamonds lying on the head)
  for (const p of open) for (const f of p.faces) assert.ok(f >= model.eyeStart, "an open piece that is not an eye: face " + f);
  let checked = 0;
  for (const p of ps.filter((q) => q.closed)) {
    const tris = p.faces.map(face);
    // every face of a small piece, every 4th face of the body
    const sample = p === body ? p.faces.filter((_, i) => i % 4 === 0) : p.faces;
    for (const f of sample) {
      const v = face(f), n = normalOf(v), l = Math.hypot(...n), c = centroid(v);
      const e = 0.002;
      const out = c.map((x, a) => x + (n[a] / l) * e), inn = c.map((x, a) => x - (n[a] / l) * e);
      assert.ok(!inside(out, tris) && inside(inn, tris), "face " + f + " is wound inward");
      checked++;
    }
  }
  assert.ok(checked > 400, "faces checked " + checked);
  // the eyes face away from the head
  const head = model.bones.find((b) => b.name === "Head").pivot;
  for (let f = model.eyeStart; f < N; f++) { const v = face(f); assert.ok(dot(normalOf(v), sub(centroid(v), head)) > 0, "eye face " + f + " faces out"); }
});

test("skeleton: every named bone with the right parent; every vertex rigidly bound to one bone", () => {
  assert.deepEqual(model.bones.map((b) => b.name).sort(), Object.keys(BONES).sort());
  for (const b of model.bones) {
    assert.equal(b.parent, BONES[b.name], b.name + " parent");
    assert.equal(b.pivot.length, 3);
    for (const x of b.pivot) assert.ok(Number.isFinite(x));
  }
  // parents come before their children (so a skeleton can be built in one pass)
  model.bones.forEach((b, i) => { if (b.parent) assert.ok(model.bones.findIndex((o) => o.name === b.parent) < i, b.name + " after its parent"); });
  for (let i = 0; i < N * 3; i++) assert.ok(model.boneOf[i] < model.bones.length, "vertex " + i + " has a bone");
  // every bone except the root / pelvis / clavicle-type joints carries geometry
  const used = new Set(model.boneOf);
  for (const name of ["Head", "Jaw", "Ear_L", "Ear_R", "Neck", "Spine1", "Spine2", "Tail1", "Tail2", "Tail3", "FrontLeg_L_Paw", "FrontLeg_R_Forearm", "HindLeg_L_Calf", "HindLeg_R_Hock", "HindLeg_R_Paw"]) {
    assert.ok(used.has(model.bones.findIndex((b) => b.name === name)), name + " carries vertices");
  }
  // the parts sit at their bones: paw vertices low, ear vertices high, tail vertices behind
  for (let i = 0; i < N * 3; i++) {
    const n = boneName(i), v = vert(i);
    if (n.endsWith("_Paw") && n.startsWith("Front")) assert.ok(v[1] < 0.8 * S, n + " vertex at " + v[1]);
    if (n.startsWith("Ear_")) assert.ok(v[1] > 4.7 * S && Math.sign(v[0]) === (n.endsWith("R") ? 1 : -1), n + " vertex at " + v);
    if (n.startsWith("Tail")) assert.ok(v[2] < -1.4 * S, n + " vertex at z " + v[2]);
  }
  // the eyes ride on the head
  for (let i = model.eyeStart * 3; i < N * 3; i++) assert.equal(boneName(i), "Head");
});

test("palette: flat faces, WOLF_COLORS keys only (small value variation); the eye colour only on the glow part", () => {
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const J = Math.round(WOLF_JITTER * 100);
  const used = new Set();
  for (let f = 0; f < N; f++) {
    const c = Array.from(model.colors.slice(f * 12, f * 12 + 4));
    for (let k = 1; k < 3; k++) assert.deepEqual(Array.from(model.colors.slice(f * 12 + k * 4, f * 12 + k * 4 + 4)), c, "face " + f + " is not flat");
    assert.equal(c[3], 1);
    const key = model.keys[f];
    assert.ok(key in WOLF_COLORS, "key " + key);
    const base = hex(WOLF_COLORS[key]);
    const ok = Array.from({ length: 2 * J + 1 }, (_, j) => j - J).some((j) => base.every((x, a) => Math.abs(Math.min(1, x * (1 + j / 100)) - c[a]) < 1e-5));
    assert.ok(ok, "face " + f + " colour is not " + key + " within the variation");
    assert.equal(key === "eye", f >= model.eyeStart, "face " + f + ": the eye colour only (and always) on the glow part");
    used.add(key);
  }
  for (const k of Object.keys(WOLF_COLORS)) assert.ok(used.has(k), "palette colour never used: " + k);
  assert.ok(N - model.eyeStart >= 4 && N - model.eyeStart <= 24, "eye faces " + (N - model.eyeStart));
  // lit upper planes frost white, the body mostly glacial ice blue, down-facing faces slate
  const share = (k) => model.keys.filter((x) => x === k).length / N;
  assert.ok(share("ice") > 0.3 && share("frost") > 0.07 && share("slate") > 0.1, "colour mix: " + ["ice", "frost", "slate"].map(share));
});

test("the glb parses: header, JSON + BIN chunks, accessor counts, the skin's named joints, unlit materials", () => {
  for (const glb of [buildWolfGlb(model), readFileSync(new URL("../public/models/ice-wolf.glb", import.meta.url))]) {
    assert.equal(glb.readUInt32LE(0), 0x46546c67, "magic glTF");
    assert.equal(glb.readUInt32LE(4), 2);
    assert.equal(glb.readUInt32LE(8), glb.length);
    const jlen = glb.readUInt32LE(12);
    assert.equal(glb.readUInt32LE(16), 0x4e4f534a);
    const json = JSON.parse(glb.subarray(20, 20 + jlen).toString("utf8"));
    const blen = glb.readUInt32LE(20 + jlen);
    assert.equal(glb.readUInt32LE(24 + jlen), 0x004e4942);
    const bin = glb.subarray(28 + jlen, 28 + jlen + blen);
    assert.ok(bin.length >= json.buffers[0].byteLength);
    for (const v of json.bufferViews) assert.ok(v.byteOffset % 4 === 0 && v.byteOffset + v.byteLength <= bin.length, "buffer view inside BIN");
    const size = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }, bytes = { 5121: 1, 5126: 4 };
    for (const a of json.accessors) assert.ok(a.count * size[a.type] * bytes[a.componentType] <= json.bufferViews[a.bufferView].byteLength, "accessor fits its view");
    // nodes
    const root = json.nodes[json.scenes[0].nodes[0]];
    assert.equal(root.name, "IceWolf_Root");
    const meshNode = json.nodes.find((n) => n.mesh !== undefined);
    assert.equal(meshNode.name, "IceWolf_Mesh");
    assert.equal(json.meshes[meshNode.mesh].name, "IceWolf_Mesh");
    for (const n of json.nodes) {
      assert.ok(!n.scale && !n.rotation && !n.matrix, n.name + ": identity rotation / scale");
    }
    // primitives: body + eyes, every attribute with the same count, total = the model's triangles
    const prims = json.meshes[0].primitives;
    assert.equal(prims.length, 2);
    let verts = 0;
    for (const p of prims) {
      const c = json.accessors[p.attributes.POSITION].count;
      for (const k of ["NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0"]) assert.equal(json.accessors[p.attributes[k]].count, c, k + " count");
      assert.equal(json.accessors[p.attributes.JOINTS_0].componentType, 5121);
      const jv = json.bufferViews[json.accessors[p.attributes.JOINTS_0].bufferView];
      for (let i = 0; i < c * 4; i++) assert.ok(bin[jv.byteOffset + i] < json.skins[0].joints.length, "joint index in range");
      verts += c;
    }
    assert.equal(verts, model.tris * 3);
    assert.equal(json.accessors[prims[1].attributes.POSITION].count, (model.tris - model.eyeStart) * 3, "the eyes primitive");
    // materials
    assert.deepEqual(json.materials.map((m) => m.name), ["IceWolf_Mat", "IceWolf_Eyes_Mat"]);
    assert.deepEqual(prims.map((p) => p.material), [0, 1]);
    for (const m of json.materials) {
      assert.ok(m.extensions && "KHR_materials_unlit" in m.extensions, m.name + " unlit");
      assert.equal(m.pbrMetallicRoughness.metallicFactor, 0);
      assert.equal(m.pbrMetallicRoughness.roughnessFactor, 1);
    }
    assert.deepEqual(json.materials[0].pbrMetallicRoughness.baseColorFactor, [1, 1, 1, 1]);
    // skin: the named joints, inverse bind matrices, joint hierarchy as in the model
    const skin = json.skins[0];
    assert.equal(meshNode.skin, 0);
    const names = skin.joints.map((j) => json.nodes[j].name);
    assert.deepEqual(names.slice().sort(), Object.keys(BONES).sort());
    assert.equal(json.accessors[skin.inverseBindMatrices].count, skin.joints.length);
    assert.equal(json.accessors[skin.inverseBindMatrices].type, "MAT4");
    for (const j of skin.joints) for (const c of json.nodes[j].children || []) assert.equal(BONES[json.nodes[c].name], json.nodes[j].name, json.nodes[c].name + " under its parent");
    assert.ok(root.children.includes(skin.skeleton) && json.nodes[skin.skeleton].name === "Root", "the joint tree hangs under the root node");
    // glTF's right is -x: the *_R joints sit there
    const world = (name) => { let p = [0, 0, 0]; let n = json.nodes.findIndex((o) => o.name === name); for (;;) { const t = json.nodes[n].translation || [0, 0, 0]; p = p.map((x, a) => x + t[a]); const par = json.nodes.findIndex((o) => (o.children || []).includes(n)); if (par < 0 || json.nodes[par].name === "IceWolf_Root") break; n = par; } return p; };
    assert.ok(world("FrontLeg_R_Paw")[0] < 0 && world("FrontLeg_L_Paw")[0] > 0, "the right legs on glTF's right (-x)");
  }
});
