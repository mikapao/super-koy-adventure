// T62: the skull-helmet bear boss geometry (src/actors/boss/bearModel.js) and its glb export (scripts/boss/export-glb.mjs).
// T65: the bear is now sculpted offline (scripts/boss/sculpt.mjs) and baked into src/actors/boss/bear-mesh.js: budget at
// most 4,000 triangles, per-face colours = a palette colour with a small value variation, the scar colour may differ
// between the sides (the chest scar is on the left only) while the geometry stays exactly mirror-symmetric.
// Pure Node: no Babylon, no DOM. Run: node --test tests/t62-bear.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBear, bearFaces, BEAR_COLORS, BEAR_HEIGHT, BEAR_JITTER } from "../src/actors/boss/bearModel.js";
import { buildGlb } from "../scripts/boss/export-glb.mjs";

const model = buildBear();
const faces = bearFaces(model);
const hexToRgba = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
const near = (a, b, e = 1e-5) => a.every((x, i) => Math.abs(x - b[i]) <= e);
// The palette key of a face colour: a BEAR_COLORS entry scaled by a whole-percent factor within the jitter (each channel
// capped at 1).
function keyOf(c) {
  const J = Math.round(BEAR_JITTER * 100);
  for (const [k, h] of Object.entries(BEAR_COLORS)) {
    const base = hexToRgba(h);
    for (let j = -J; j <= J; j++) {
      if (c[3] === 1 && base.slice(0, 3).every((x, i) => Math.abs(Math.min(1, x * (1 + j / 100)) - c[i]) < 1e-5)) return k;
    }
  }
  return null;
}

test("part names and joint pivots", () => {
  assert.deepEqual(model.parts.map((p) => p.name).sort(), ["armL", "armR", "body", "head", "jaw", "legL", "legR", "skirt", "tail"]);
  for (const p of model.parts) {
    assert.equal(p.pivot.length, 3);
    assert.equal(p.positions.length % 9, 0);
    assert.equal(p.colors.length, (p.positions.length / 3) * 4, p.name + " colors: RGBA per vertex");
  }
});

test("triangle budget: at most 4,000 in total (T65), leaf skirt at most 240", () => {
  assert.ok(model.tris >= 2500 && model.tris <= 4000, "tris " + model.tris);
  const skirt = model.parts.find((p) => p.name === "skirt");
  assert.ok(skirt.positions.length / 9 <= 240, "skirt tris " + skirt.positions.length / 9);
  assert.equal(model.tris, faces.length);
});

test("all positions and colours are finite", () => {
  for (const p of model.parts) {
    for (const v of p.positions) assert.ok(Number.isFinite(v), p.name);
    for (const v of p.colors) assert.ok(Number.isFinite(v), p.name);
    for (const v of p.pivot) assert.ok(Number.isFinite(v), p.name);
  }
});

test("left-right mirror symmetry (every vertex has a mirror within 1 mm; L/R parts mirror each other)", () => {
  const all = [];
  for (const f of faces) for (const v of f.v) all.push(v);
  const key = (x, y, z) => `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`; // 2 mm cells
  const cells = new Map();
  for (const v of all) { const k = key(v[0], v[1], v[2]); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(v); }
  const hasNear = (x, y, z) => {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const c = cells.get(`${Math.round(x * 500) + dx},${Math.round(y * 500) + dy},${Math.round(z * 500) + dz}`);
      if (c && c.some((v) => Math.hypot(v[0] - x, v[1] - y, v[2] - z) <= 0.001)) return true;
    }
    return false;
  };
  let bad = 0;
  for (const v of all) if (!hasNear(-v[0], v[1], v[2])) bad++;
  assert.equal(bad, 0, bad + " vertices without a mirror");
  for (const [l, r] of [["armL", "armR"], ["legL", "legR"]]) {
    const L = model.parts.find((p) => p.name === l), R = model.parts.find((p) => p.name === r);
    assert.ok(Math.abs(L.pivot[0] + R.pivot[0]) < 1e-6 && L.pivot[1] === R.pivot[1] && L.pivot[2] === R.pivot[2], l + " pivot mirrors " + r);
    assert.equal(L.positions.length, R.positions.length);
    const mirrored = (p) => { const out = []; for (let i = 0; i < p.positions.length; i += 3) out.push([Math.round(Math.abs(p.positions[i]) * 1000), Math.round(p.positions[i + 1] * 1000), Math.round(p.positions[i + 2] * 1000)].join()); return out.sort(); };
    assert.deepEqual(mirrored(L), mirrored(R), l + " is the mirror of " + r);
  }
  for (const name of ["body", "head", "jaw", "tail", "skirt"]) assert.equal(model.parts.find((p) => p.name === name).pivot[0], 0, name + " pivot on the centre plane");
});

test("pivot at the feet: lowest point y = 0, feet centred on x = z = 0", () => {
  let minY = Infinity;
  for (const f of faces) for (const v of f.v) minY = Math.min(minY, v[1]);
  assert.ok(Math.abs(minY) < 0.01, "lowest y " + minY);
  const feet = faces.flatMap((f) => f.v).filter((v) => v[1] < 0.1);
  const bb = [0, 1, 2].map((a) => [Math.min(...feet.map((v) => v[a])), Math.max(...feet.map((v) => v[a]))]);
  assert.ok(Math.abs((bb[0][0] + bb[0][1]) / 2) < 0.01, "feet centre x");
  assert.ok(Math.abs((bb[2][0] + bb[2][1]) / 2) < 0.15, "feet centre z " + (bb[2][0] + bb[2][1]) / 2);
});

test("height about 3x Mikoy (3.3 to 3.8 m) with the ears included", () => {
  let maxY = -Infinity;
  for (const f of faces) for (const v of f.v) maxY = Math.max(maxY, v[1]);
  assert.ok(maxY >= 3.3 && maxY <= 3.8, "height " + maxY);
  assert.ok(Math.abs(maxY - BEAR_HEIGHT) < 0.25, "BEAR_HEIGHT " + BEAR_HEIGHT + " is near the real height " + maxY);
});

test("faces +Z: the snout tip is the front-most point of the head", () => {
  const head = faces.filter((f) => f.part === "head");
  const top = Math.max(...head.flatMap((f) => f.v.map((v) => v[2])));
  const tipFaces = head.filter((f) => f.v.some((v) => v[2] > top - 0.001));
  assert.ok(tipFaces.some((f) => keyOf(f.color) === "nose"), "the front-most point of the head is the nose tip");
  const best = { z: top };
  const maxZ = Math.max(...faces.flatMap((f) => f.v.map((v) => v[2])));
  assert.ok(maxZ < best.z + 0.4, "nothing sticks out far in front of the snout");
});

test("every face is flat-coloured with palette colours only (a small value variation per face)", () => {
  const used = new Set();
  for (const p of model.parts) {
    for (let f = 0; f < p.positions.length / 9; f++) {
      const c0 = Array.from(p.colors.slice(f * 12, f * 12 + 4));
      for (let k = 1; k < 3; k++) assert.deepEqual(Array.from(p.colors.slice(f * 12 + k * 4, f * 12 + k * 4 + 4)), c0, p.name + " face " + f + " is not flat");
      const key = keyOf(c0);
      assert.ok(key, p.name + " face " + f + " colour is not in the palette: " + c0);
      used.add(key);
    }
  }
  for (const k of ["fur", "furDark", "tail", "muzzle", "bone", "socket", "eye", "eyeCore", "nose", "mouth", "palate", "tongue", "fang", "claw", "pad", "leaf", "leafDark", "belt", "scar"]) assert.ok(used.has(k), "palette colour never used: " + k);
});

test("fur colour follows the face direction: lit upper faces are the medium brown, faces pointing down the dark brown", () => {
  const fur = faces.filter((f) => ["body", "armL", "armR", "legL", "legR"].includes(f.part)).map((f) => {
    const [a, b, c] = f.v, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
    return { n: n.map((x) => x / l), key: keyOf(f.color) };
  }).filter((f) => ["fur", "furDark", "scar"].includes(f.key)); // claws and pads have their own colours
  const up = fur.filter((f) => f.n[1] > 0.6), down = fur.filter((f) => f.n[1] < -0.6);
  assert.ok(up.length > 50 && down.length > 50);
  assert.ok(up.filter((f) => f.key === "fur" || f.key === "scar").length / up.length > 0.9, "upward faces are medium brown");
  assert.ok(down.filter((f) => f.key === "furDark").length / down.length > 0.9, "downward faces are dark brown");
});

test("the scars: flush scar facets on the arms, thighs and back on both sides; the chest scar on the left (x < 0) only", () => {
  const scar = faces.filter((f) => keyOf(f.color) === "scar").map((f) => f.v.map((v) => v).reduce((s, v) => s.map((x, i) => x + v[i] / 3), [0, 0, 0]));
  const chest = (sx) => scar.filter((c) => c[0] * sx > 0.02 && c[2] > 0.25 && c[1] > 1.5 && c[1] < 2.5).length;
  assert.ok(chest(-1) >= 2, "chest scar faces on the left: " + chest(-1));
  assert.equal(chest(1), 0, "no chest scar on the right");
  for (const [name, test] of [["arm", (c) => Math.abs(c[0]) > 0.9 && c[1] > 1.6], ["thigh", (c) => Math.abs(c[0]) > 0.5 && c[1] < 1.0], ["back", (c) => c[2] < -0.3 && c[1] > 1.6 && Math.abs(c[0]) < 0.7]]) {
    for (const sx of [-1, 1]) assert.ok(scar.some((c) => test(c) && c[0] * sx > 0), name + " scar on side " + sx);
  }
});

test("faces point outwards (counter-clockwise from outside): normals agree with the part's volume", () => {
  // for the big convex-ish parts the outward normal must point away from the part's centroid on average
  for (const name of ["body", "legR", "armR", "head"]) {
    const fs = faces.filter((f) => f.part === name);
    let c = [0, 0, 0]; for (const f of fs) for (const v of f.v) c = c.map((x, i) => x + v[i] / (fs.length * 3));
    let good = 0;
    for (const f of fs) {
      const [a, b, d] = f.v, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const m = [(a[0] + b[0] + d[0]) / 3 - c[0], (a[1] + b[1] + d[1]) / 3 - c[1], (a[2] + b[2] + d[2]) / 3 - c[2]];
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0) good++;
    }
    assert.ok(good / fs.length > 0.8, name + ": " + good + "/" + fs.length + " faces point outward");
  }
});

// Ray test: is point p inside the closed triangle soup (odd number of crossings along +x)?
function inside(p, tris) {
  let hits = 0;
  for (const [a, b, c] of tris) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const d = [1, 0.0001, 0.0002];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(det) < 1e-12) continue;
    const s = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
    if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < 0 || u + v > 1) continue;
    if ((e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det > 0) hits++;
  }
  return hits % 2 === 1;
}

test("the rounded ears stick out above the skull and do not clip into it", () => {
  const head = faces.filter((f) => f.part === "head");
  const k = (f) => keyOf(f.color);
  // the skull helmet is one closed surface: bone, its shade, the sockets, the nose and the palate underneath
  const skull = head.filter((f) => ["bone", "boneShade", "socket", "nose", "palate"].includes(k(f))).map((f) => f.v);
  const ears = head.filter((f) => ["fur", "furDark"].includes(k(f)) && f.v.every((v) => v[1] > 3.1 && Math.abs(v[0]) > 0.25));
  assert.ok(ears.length >= 12, "ear faces found: " + ears.length);
  const verts = ears.flatMap((f) => f.v);
  const outside = verts.filter((v) => !inside(v, skull));
  // the ear roots tuck under the helmet; the rounded tops are clear of it
  assert.ok(outside.length / verts.length > 0.75, "ear vertices outside the skull: " + outside.length + "/" + verts.length);
  const earTop = Math.max(...verts.map((v) => v[1]));
  for (const v of verts) if (v[1] > earTop - 0.1) assert.ok(!inside(v, skull), "ear top vertex inside the skull at " + v.map((x) => x.toFixed(2)));
  const skullTop = Math.max(...skull.flatMap((t) => t.map((v) => v[1])));
  assert.ok(earTop > skullTop - 0.02, "the ears reach about the top of the skull or above it: " + earTop + " vs " + skullTop);
});

// distance from point p to triangle abc
function distTri(p, [a, b, c]) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  let q;
  if (d1 <= 0 && d2 <= 0) q = a;
  else {
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) q = b;
    else if (d6 >= 0 && d5 <= d6) q = c;
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); q = [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]; }
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); q = [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]; }
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); q = [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
    else { const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; q = [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]; }
  }
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

test("T65 owner: every fang is rooted in its own jaw (no floating teeth) and moves with it", () => {
  // split the fang-coloured faces into separate teeth (faces sharing a vertex belong to the same tooth)
  const fangFaces = faces.filter((f) => keyOf(f.color) === "fang");
  const key = (v) => v.map((x) => Math.round(x * 1e4)).join();
  const parent = fangFaces.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const owner = new Map();
  fangFaces.forEach((f, i) => f.v.forEach((v) => { const k = key(v); if (owner.has(k)) parent[find(i)] = find(owner.get(k)); else owner.set(k, i); }));
  const teeth = new Map();
  fangFaces.forEach((f, i) => { const r = find(i); if (!teeth.has(r)) teeth.set(r, []); teeth.get(r).push(f); });
  assert.ok(teeth.size >= 14, "teeth found: " + teeth.size); // 2 + 6 upper, 2 + 4 lower
  // the closed surfaces the teeth grow from: the skull helmet (head) and the lower jaw sculpt (jaw)
  const k = (f) => keyOf(f.color);
  const skull = faces.filter((f) => f.part === "head" && ["bone", "boneShade", "socket", "nose", "palate"].includes(k(f))).map((f) => f.v);
  const jawSolid = faces.filter((f) => f.part === "jaw" && k(f) !== "fang").map((f) => f.v);
  let upper = 0, lower = 0;
  for (const tooth of teeth.values()) {
    const part = tooth[0].part;
    assert.ok(tooth.every((f) => f.part === part), "a tooth is split over parts");
    assert.ok(part === "head" || part === "jaw", "tooth on part " + part);
    const solid = part === "head" ? skull : jawSolid;
    if (part === "head") upper++; else lower++;
    // the root: the vertices farthest from the tip (the tip is the vertex farthest from the tooth's centroid)
    const verts = [...new Map(tooth.flatMap((f) => f.v).map((v) => [key(v), v])).values()];
    const cen = verts.reduce((s, v) => s.map((x, i) => x + v[i] / verts.length), [0, 0, 0]);
    const tip = verts.reduce((b, v) => (Math.hypot(...v.map((x, i) => x - cen[i])) > Math.hypot(...b.map((x, i) => x - cen[i])) ? v : b));
    const dTip = (v) => Math.hypot(...v.map((x, i) => x - tip[i]));
    const far = Math.max(...verts.map(dTip));
    const root = verts.filter((v) => dTip(v) > far * 0.8);
    assert.ok(root.length >= 3, "root ring found");
    for (const v of root) {
      const ok = inside(v, solid) || Math.min(...solid.map((t) => distTri(v, t))) <= 0.01;
      assert.ok(ok, part + " tooth root vertex " + v.map((x) => x.toFixed(3)) + " is not in its jaw");
    }
  }
  assert.ok(upper >= 8 && lower >= 6, "upper " + upper + ", lower " + lower);
});

test("T65 owner round 3: the leaf skirt and belt never pass through the hips or legs (<= 1 cm)", () => {
  const k = (f) => keyOf(f.color);
  // the body surface: one closed fur surface over torso, arms, legs and tail (claws, pads and teeth left out)
  const solid = faces.filter((f) => ["body", "armL", "armR", "legL", "legR", "tail"].includes(f.part) && ["fur", "furDark", "tail", "scar"].includes(k(f))).map((f) => f.v);
  const skirt = faces.filter((f) => f.part === "skirt");
  assert.ok(skirt.filter((f) => ["leaf", "leafDark"].includes(k(f))).length >= 60, "leaf faces found");
  const pts = [];
  for (const f of skirt) {
    pts.push(...f.v);
    pts.push(f.v.reduce((s, v) => s.map((x, i) => x + v[i] / 3), [0, 0, 0])); // the centroid
  }
  const bad = [];
  for (const p of pts) {
    if (!inside(p, solid)) continue;
    const d = Math.min(...solid.map((t) => distTri(p, t)));
    if (d > 0.01) bad.push(p.map((x) => x.toFixed(3)).join(",") + " (" + (d * 100).toFixed(1) + " cm deep)");
  }
  assert.equal(bad.length, 0, bad.length + " skirt points inside the body, e.g. " + bad.slice(0, 5).join("; "));
});

test("glb export parses: header, JSON chunk, buffer lengths", () => {
  const glb = buildGlb(model);
  assert.equal(glb.readUInt32LE(0), 0x46546c67, "magic glTF");
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length, "total length");
  const jsonLen = glb.readUInt32LE(12);
  assert.equal(glb.readUInt32LE(16), 0x4e4f534a, "JSON chunk");
  assert.equal(jsonLen % 4, 0);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
  const binAt = 20 + jsonLen;
  const binLen = glb.readUInt32LE(binAt);
  assert.equal(glb.readUInt32LE(binAt + 4), 0x004e4942, "BIN chunk");
  assert.equal(binAt + 8 + binLen, glb.length);
  assert.equal(binLen % 4, 0);
  assert.ok(json.buffers[0].byteLength <= binLen && binLen - json.buffers[0].byteLength < 4);
  assert.equal(json.asset.version, "2.0");
  assert.ok(json.extensionsUsed.includes("KHR_materials_unlit"));
  assert.ok("KHR_materials_unlit" in json.materials[0].extensions);
  assert.deepEqual(json.materials[0].pbrMetallicRoughness.baseColorFactor, [1, 1, 1, 1]);
  const compSize = { 5126: 4 }, typeN = { VEC3: 3, VEC4: 4 };
  for (const bv of json.bufferViews) assert.ok(bv.byteOffset % 4 === 0 && bv.byteOffset + bv.byteLength <= json.buffers[0].byteLength);
  for (const a of json.accessors) {
    const bv = json.bufferViews[a.bufferView];
    assert.equal(a.count * typeN[a.type] * compSize[a.componentType], bv.byteLength, "accessor size");
  }
  assert.equal(json.nodes.length, 1 + model.parts.length);
  assert.deepEqual(json.nodes.slice(1).map((n) => n.name), model.parts.map((p) => p.name));
  assert.deepEqual(json.nodes[0].children, model.parts.map((_, i) => i + 1));
  json.nodes.slice(1).forEach((n, i) => assert.deepEqual(n.translation.map((x) => Math.round(x * 1000)), model.parts[i].pivot.map((x) => Math.round(x * 1000)), "node at its pivot"));
  const total = json.meshes.reduce((s, m) => s + json.accessors[m.primitives[0].attributes.POSITION].count / 3, 0);
  assert.equal(total, model.tris);
  for (const m of json.meshes) { const at = m.primitives[0].attributes; assert.ok("POSITION" in at && "NORMAL" in at && "COLOR_0" in at); }
});
