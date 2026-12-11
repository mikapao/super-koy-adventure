// T124: offline sculpt of the Snow Mountain boss, the Ice Wolf Guardian. Run by hand (players never run it):
//   node scripts/boss/sculpt-wolf.mjs        -> writes src/actors/boss/wolf-mesh.js (baked, read by wolfModel.js)
// Same pipeline as the T65 bear (sculpt.mjs, sdf.mjs, mesher.mjs; the bear's files are not changed): SDF (smooth-blended
// ellipsoids and round cones, +x half only) -> surface nets -> quadric edge collapse to big, even facets -> hand-built
// low-poly pieces on top (mane / ice spikes, ears, eyes, nose, toes, tail crystal) -> per-face colour keys -> mirror -> bake.
// Every vertex is rigidly bound to one bone of the quadruped skeleton (the nearest SDF primitive decides for the sculpt,
// each hand-built piece belongs to one bone as a whole).
// Model space: metres, y up, the wolf faces +z, the root is on the ground centred between the four paws. +x is the wolf's
// right side in the game (Babylon, left-handed; like the bear): the *_R bones are on +x. Faces are counter-clockwise seen
// from outside (right-handed). The glb exporter (export-wolf-glb.mjs) mirrors x so the *_R side is glTF's right (-x).
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { makeShape, ellipsoid, roundCone, squashed } from "./sdf.mjs";
import { surfaceNetsHalf, decimate } from "./mesher.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "../../src/actors/boss/wolf-mesh.js");
const CELL = Number(process.env.CELL || 0.045);
const BODY_HALF = Number(process.env.BODY_HALF || 420);
const log = (...a) => console.log(...a);

// ---------- vector helpers ----------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const centroid = (v) => mul(add(add(v[0], v[1]), v[2]), 1 / 3);
const faceNormal = (v) => norm(cross(sub(v[1], v[0]), sub(v[2], v[0])));

// the head (cranium, cheeks, snout, jaw, ears, eyes, nose, cheek ruff) is modelled in its own space and placed with
// H(p) = HC + (p - HC) * HS: scaled up about the middle of the face, so the head reads as big as the reference's
const HS = Number(process.env.HEAD_SCALE || 1.18), HC = [0, 4.75, 2.9];
const H = (p) => add(HC, mul(sub(p, HC), HS));
const Hi = (p) => add(HC, mul(sub(p, HC), 1 / HS));
const hd = (fn) => (x, y, z) => { const q = Hi([x, y, z]); return fn(q[0], q[1], q[2]) * HS; };

// ================= skeleton =================
// Joint positions (+x side; the _L joints are their mirror). Front leg: shoulder, elbow, wrist; hind leg: hip, knee, hock.
const FL = { clav: [0.48, 3.75, 1.1], sh: [0.66, 3.2, 1.36], el: [0.72, 1.95, 1.22], wr: [0.78, 0.5, 1.5], paw: [0.8, 0.17, 1.7] };
const HL = { hip: [0.6, 3.25, -1.55], kn: [0.68, 1.85, -1.08], hk: [0.72, 1.15, -1.98], meta: [0.75, 0.34, -1.86], paw: [0.78, 0.17, -1.7] };
const NOSE = [0, 4.4, 3.84];
// [name, parent, pivot]; the _L bones mirror the _R ones
const BONES_R = [
  ["Root", null, [0, 0, 0]],
  ["Pelvis", "Root", [0, 3.3, -1.3]],
  ["Spine1", "Pelvis", [0, 3.25, -0.4]],
  ["Spine2", "Spine1", [0, 3.3, 0.6]],
  ["Neck", "Spine2", [0, 3.9, 1.55]],
  ["Head", "Neck", H([0, 4.7, 2.3])],
  ["Jaw", "Head", H([0, 4.5, 2.72])],
  ["Ear_L", "Head", null], ["Ear_R", "Head", H([0.36, 5.3, 2.42])],
  ["Tail1", "Pelvis", [0, 3.62, -1.95]],
  ["Tail2", "Tail1", [0, 2.95, -2.5]],
  ["Tail3", "Tail2", [0, 2.15, -3.12]],
  ...["L", "R"].flatMap((s) => [
    [`FrontLeg_${s}_Clavicle`, "Spine2", s === "R" ? FL.clav : null],
    [`FrontLeg_${s}_UpperArm`, `FrontLeg_${s}_Clavicle`, s === "R" ? FL.sh : null],
    [`FrontLeg_${s}_Forearm`, `FrontLeg_${s}_UpperArm`, s === "R" ? FL.el : null],
    [`FrontLeg_${s}_Paw`, `FrontLeg_${s}_Forearm`, s === "R" ? FL.wr : null],
    [`HindLeg_${s}_Thigh`, "Pelvis", s === "R" ? HL.hip : null],
    [`HindLeg_${s}_Calf`, `HindLeg_${s}_Thigh`, s === "R" ? HL.kn : null],
    [`HindLeg_${s}_Hock`, `HindLeg_${s}_Calf`, s === "R" ? HL.hk : null],
    [`HindLeg_${s}_Paw`, `HindLeg_${s}_Hock`, s === "R" ? HL.meta : null],
  ]),
];
const BONES = BONES_R.map(([name, parent, pivot]) => ({ name, parent, pivot: pivot ? pivot.slice() : null }));
for (const b of BONES) if (!b.pivot) { const r = BONES.find((o) => o.name === b.name.replace("_L", "_R")); b.pivot = [-r.pivot[0], r.pivot[1], r.pivot[2]]; }
const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b.name, i]));
// a side-less bone name ("FrontLeg_S_Paw", "Ear_S") -> the bone on the side of x
const sided = (name, x) => name.replace("_S", x < 0 ? "_L" : "_R");

// ================= the sculpt (+x half; the field is read at |x|) =================
const P = (label, d, k = 0.1, bias = 0) => ({ label, d, k, bias });
const bodyPrims = [
  P("chest", ellipsoid([0, 3.0, 1.0], [0.92, 1.05, 0.95]), 0.3),
  P("ribs", ellipsoid([0, 3.08, 0.05], [0.84, 0.86, 1.1]), 0.35),
  P("waist", roundCone([0, 3.28, -0.55], [0, 3.38, -1.2], 0.64, 0.62), 0.35),
  P("hips", ellipsoid([0, 3.38, -1.58], [0.7, 0.6, 0.74]), 0.3),
  P("scap", ellipsoid([0.52, 3.5, 1.12], [0.4, 0.66, 0.55]), 0.25),
  P("neck", roundCone([0, 3.75, 1.3], [0, 4.55, 2.2], 0.86, 0.6), 0.3),
  P("ruff", ellipsoid([0, 3.5, 2.08], [0.84, 1.05, 0.74]), 0.3),
  P("cranium", hd(ellipsoid([0, 4.98, 2.5], [0.6, 0.5, 0.58])), 0.25),
  P("cheek", hd(ellipsoid([0.4, 4.68, 2.74], [0.34, 0.32, 0.4])), 0.15),
  P("snout", hd(squashed(roundCone([0, 4.76, 2.95], [0, 4.4, 3.72], 0.33, 0.1), [0, 4.6, 3.3], [0.85, 1, 1])), 0.18),
  P("jaw", hd(roundCone([0, 4.46, 2.82], [0, 4.31, 3.5], 0.24, 0.08)), 0.12),
  P("upperArm", roundCone(FL.sh, FL.el, 0.46, 0.33), 0.2),
  P("forearm", roundCone(FL.el, FL.wr, 0.31, 0.24), 0.1),
  P("fpaw", ellipsoid(FL.paw, [0.32, 0.19, 0.4]), 0.1),
  P("thigh", roundCone(HL.hip, HL.kn, 0.55, 0.32), 0.2),
  P("haunch", ellipsoid([0.55, 2.65, -1.5], [0.44, 0.9, 0.72]), 0.2),
  P("calf", roundCone(HL.kn, HL.hk, 0.36, 0.23), 0.12),
  P("meta", roundCone(HL.hk, HL.meta, 0.22, 0.21), 0.08),
  P("hpaw", ellipsoid(HL.paw, [0.32, 0.19, 0.4]), 0.1),
  P("tail1", squashed(roundCone([0, 3.65, -1.95], [0, 2.95, -2.5], 0.3, 0.4), [0, 3.3, -2.2], [0.9, 1, 1]), 0.15),
  P("tail2", squashed(roundCone([0, 2.95, -2.5], [0, 2.15, -3.12], 0.44, 0.48), [0, 2.55, -2.8], [1, 1, 1]), 0.12),
  P("tail3", squashed(roundCone([0, 2.15, -3.12], [0, 1.78, -3.45], 0.48, 0.15), [0, 1.95, -3.3], [1, 1, 1]), 0.12),
];
const body = makeShape(bodyPrims, [], [(x, y) => -y]); // flat soles at y = 0
const BONE_OF_LABEL = {
  chest: "Spine2", ribs: "Spine1", waist: "Spine1", hips: "Pelvis", scap: "FrontLeg_S_Clavicle", neck: "Neck", ruff: "Neck",
  cranium: "Head", cheek: "Head", snout: "Head", jaw: "Jaw",
  upperArm: "FrontLeg_S_UpperArm", forearm: "FrontLeg_S_Forearm", fpaw: "FrontLeg_S_Paw",
  thigh: "HindLeg_S_Thigh", haunch: "HindLeg_S_Thigh", calf: "HindLeg_S_Calf", meta: "HindLeg_S_Hock", hpaw: "HindLeg_S_Paw",
  tail1: "Tail1", tail2: "Tail2", tail3: "Tail3",
};
const boneAt = (p) => BONE_INDEX[sided(BONE_OF_LABEL[body.label(p[0], p[1], p[2])], p[0])];

// ================= meshing =================
function sculpt(shape, box, h, target, opts = {}) {
  const t = Date.now();
  const half = surfaceNetsHalf(shape.field, box, h);
  const n0 = half.tris.length / 3;
  const dec = decimate(half, target, opts);
  log(`  ${opts.name}: ${n0} -> ${dec.tris.length / 3} tris (half) in ${((Date.now() - t) / 1000).toFixed(1)} s`);
  const faces = [];
  for (let f = 0; f < dec.tris.length / 3; f++) {
    faces.push({ v: [0, 1, 2].map((k) => { const i = dec.tris[f * 3 + k]; return [dec.pos[i * 3], dec.pos[i * 3 + 1], dec.pos[i * 3 + 2]]; }) });
  }
  return faces;
}
// first surface point along a ray (o outside the shape)
function hit(field, o, d, tmax = 5, step = 0.01) {
  d = norm(d);
  let prev = field(...o);
  for (let t = step; t <= tmax; t += step) {
    const p = add(o, mul(d, t)), f = field(...p);
    if (f < 0 && prev >= 0) {
      let a = t - step, b = t;
      for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (field(...add(o, mul(d, m))) < 0) b = m; else a = m; }
      return add(o, mul(d, (a + b) / 2));
    }
    prev = f;
  }
  return null;
}
const gradient = (field, p, e = 0.006) => norm([
  field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]),
  field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]),
  field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e)]);
const surf = (o, d) => { const p = hit(body.field, o, d); if (!p) throw new Error("no surface from " + o + " along " + d); return p; };

// ================= build =================
// A face: { v: [3 points], key, bone (index; null = per vertex from the sculpt), whole (built across x = 0: not mirrored) }
const half = [];
const whole = [];
// a closed piece: triangles given in any order, oriented outward from `inside`
const piece = (list, bone, whole_ = false) => (a, b, c, key, inside) => {
  let v = [a, b, c];
  if (dot(cross(sub(b, a), sub(c, a)), sub(centroid(v), inside)) < 0) v = [a, c, b];
  list.push({ v, key, bone });
};

log("sculpting (cell " + CELL + " m)");
const bodyFaces = sculpt(body, { min: [0, -0.05, -4.0], max: [1.4, 5.7, 4.0] }, CELL, BODY_HALF, { name: "body", lambda: Number(process.env.LAMBDA || 0.02) });

// ---- colour of a sculpt face: lit upper planes frost white, flanks ice blue, under / inner faces slate ----
function bodyKey(lab, n, c) {
  if (c[1] < 0.02 && n[1] < -0.9) return "deep"; // the flat paw soles (pads)
  const legs = ["upperArm", "forearm", "fpaw", "thigh", "haunch", "calf", "meta", "hpaw"].includes(lab);
  if (n[1] < -0.8 && !legs && c[1] > 1.5) return "slateDark"; // the underbelly
  const head = ["cranium", "cheek", "snout", "jaw"].includes(lab);
  if (n[1] < (head ? -0.8 : -0.45)) return "slate";
  if (head && n[1] < -0.2) return "ice";
  if (legs && c[1] < 2.6 && n[0] * Math.sign(c[0] || 1) < -0.45) return "slate"; // inner leg
  if (head) return n[1] > 0.72 || (lab === "cranium" && n[1] > 0.35 && n[2] > 0.3) ? "frost" : "ice"; // ice face, frost highlights
  if (n[1] > 0.66 && c[1] > 2.4) return "frost";
  if (["ruff", "neck", "scap"].includes(lab) && n[1] > 0.5) return "frost";
  return "ice";
}
for (const f of bodyFaces) {
  const c = centroid(f.v), n = faceNormal(f.v);
  const lab = body.label(...c);
  half.push({ v: f.v, key: bodyKey(lab, n, c), bone: null, lab });
}

// ---- mane (T124 pass 2): neat tiers of big triangular ice-fur plates that hug the neck, cheeks and chest like shingles ----
// A plate is a closed tetrahedron: two root corners sunk into the body, a raised ridge point and a tip. Every point is
// first projected onto the body surface (so a wide plate follows the curvature instead of spanning it) and then lifted
// along the surface normal: the ridge by h, the tip by `tipOff` (small: the outline stays a smooth ruff). Plates point
// along `flow` (down and back), projected onto the surface. Nothing of a plate stands more than MAX_OFF off the body.
const MAX_OFF = 0.35;
const project = (q) => { // the nearest body surface point (Newton steps along the field gradient)
  let p = q.slice();
  for (let it = 0; it < 8; it++) { const d = body.field(...p); if (Math.abs(d) < 1e-4) break; p = sub(p, mul(gradient(body.field, p), d)); }
  return p;
};
const onSurf = (q, off) => { const p = project(q); return add(p, mul(gradient(body.field, p), off)); };
function shard(list, p, flow, L, w, h, bone, { tipOff = 0.07, seam = false, hang = null } = {}) {
  const n = gradient(body.field, p);
  let f = norm(sub(flow, mul(n, dot(flow, n))));
  if (seam) f = norm([0, f[1], f[2]]);
  const s = seam ? [1, 0, 0] : norm(cross(n, f));
  const root = sub(p, mul(f, 0.15 * L));
  let Lr = onSurf(add(root, mul(s, w / 2)), -0.05), Rr = onSurf(add(root, mul(s, -w / 2)), -0.05);
  if (seam) Rr = [-Lr[0], Lr[1], Lr[2]];
  const Hr = onSurf(add(p, mul(f, 0.22 * L)), h);
  const T = hang ? add(p, mul(norm(hang), L)) : onSurf(add(p, mul(f, L)), tipOff);
  if (seam) { Hr[0] = 0; T[0] = 0; }
  if (!hang) for (const q of [Hr, T]) if (body.field(...q) > MAX_OFF) throw new Error("plate sticks out " + body.field(...q).toFixed(2) + " m at " + q);
  const inside = mul(add(add(Lr, Rr), add(Hr, T)), 0.25);
  const e = piece(list, bone);
  // colour by facing: the upper faces frost where they face the sky, else ice; the underside slate
  const top = (a, b, c) => { const nn = faceNormal([a, b, c]); return nn[1] > 0.6 ? "frost" : "ice"; };
  e(Lr, Hr, T, top(Lr, Hr, T), inside);
  e(Hr, Rr, T, top(Rr, Hr, T), inside);
  e(Lr, T, Rr, "slate", inside);
  e(Lr, Rr, Hr, "ice", inside);
}
// plates on the +x half: [centre, outward direction to cast from, flow, L, w, h, bone, tipOff]
const MANE = [];
const DOWN = [0, -1, 0];
{
  // cheek ruff (head): two big plates per side at jaw level, sweeping back and a little out
  for (const [y, z, dy, L, w, off] of [[4.72, 2.55, 0.0, 0.62, 0.8, 0.22], [4.36, 2.42, -0.35, 0.62, 0.78, 0.26]]) {
    MANE.push([H([0, y, z]), [1, dy, 0.1], norm([0.35, -0.75, -0.55]), L * HS, w * HS, 0.16, "Head", off]);
  }
  // neck ruff (T124 pass 3): three tiers of few, large, flat plates in a brick pattern; their overlapping tips make a
  // scalloped outline. The top plates flow back along the neck, the side ones down and back, the throat ones down.
  const A = [0, 3.75, 1.3], B = [0, 4.55, 2.2];
  const axis = norm(sub(B, A));
  const up = norm(sub([0, 1, 0], mul(axis, dot([0, 1, 0], axis))));
  for (const [t, phis, L, w] of [[0.82, [35, 80, 125], 0.88, 1.0], [0.5, [15, 58, 101, 144], 0.94, 1.06], [0.18, [35, 80, 125], 0.96, 1.08]]) {
    for (const phi of phis) {
      const a = (phi * Math.PI) / 180;
      const out = norm(add(mul(up, Math.cos(a)), mul([1, 0, 0], Math.sin(a))));
      const wb = 1 - phi / 200, wd = 0.25 + phi / 160;
      const flow = add(mul(axis, -wb), mul(DOWN, wd));
      MANE.push([lerp(A, B, t), out, flow, L, w, 0.14, t > 0.7 ? "Head" : t > 0.3 ? "Neck" : "Spine2", 0.12]);
    }
  }
  // the lowest tier over the shoulders
  for (const [c, out, flow, L] of [[[0.3, 3.55, 0.7], [0.5, 0.85, 0], [0.1, -0.6, -0.8], 0.9], [[0.55, 3.1, 1.05], [1, 0, 0.15], [0, -0.8, -0.6], 0.9]]) {
    MANE.push([c, out, flow, L, 1.0, 0.14, "Spine2", 0.12]);
  }
}
for (const [c, out, flow, L, w, h, bone, tipOff] of MANE) {
  const p = surf(add(c, mul(norm(out), 3)), mul(out, -1));
  shard(half, p, flow, L, w, h, BONE_INDEX[sided(bone, 1)], { tipOff });
}
// ---- chest (T124 pass 3): three big crisp chevrons (downward V shapes) stacked down the front, built whole across
// x = 0. Each is a closed slab: the chevron outline (two top corners, the notch between them, the tip below) projected
// onto the chest, its top lifted off the surface (most at the tip, so the lower edges stand out as slate walls) and its
// bottom sunk into the body.
const chevron = (yTop, halfW, depth, notch, bone) => {
  const at = (x, y) => surf([x, y, 5], [0, 0, -1]);
  const outline = [at(halfW, yTop), at(0, yTop - notch), at(-halfW, yTop), at(0, yTop - depth)]; // Lc, N, Rc, T
  outline[2] = [-outline[0][0], outline[0][1], outline[0][2]];
  const lift = [0.06, 0.08, 0.06, 0.17];
  const top = outline.map((p, k) => add(p, mul(gradient(body.field, p), lift[k])));
  const bot = outline.map((p) => sub(p, mul(gradient(body.field, p), 0.06)));
  for (const q of [top, bot]) { q[1][0] = 0; q[3][0] = 0; q[2] = [-q[0][0], q[0][1], q[0][2]]; }
  const inside = mul(add(add(top[1], top[3]), add(bot[1], bot[3])), 0.25); // between the notch and the tip: inside both arms
  const nAvg = norm(outline.map((p) => gradient(body.field, p)).reduce((a, b) => add(a, b), [0, 0, 0]));
  const behind = sub(inside, mul(nAvg, 3)), before = add(inside, mul(nAvg, 3)); // top faces out, bottom faces in
  const e = piece(whole, BONE_INDEX[bone]);
  e(top[0], top[1], top[3], "frost", behind); e(top[1], top[2], top[3], "frost", behind);
  e(bot[0], bot[1], bot[3], "slate", before); e(bot[1], bot[2], bot[3], "slate", before);
  for (const [a, b, key] of [[0, 1, "ice"], [1, 2, "ice"], [2, 3, "slate"], [3, 0, "slate"]]) {
    e(top[a], top[b], bot[b], key, inside); e(top[a], bot[b], bot[a], key, inside);
  }
};
chevron(3.98, 0.78, 0.82, 0.34, "Neck");
chevron(3.4, 0.74, 0.8, 0.32, "Spine2");
chevron(2.84, 0.62, 0.76, 0.3, "Spine2");
{ // the bib: a rigid plate (no projection) from the front of the chest, hanging to about 1.2 m between the front legs
  const p = surf([0, 2.6, 4], [0, 0, -1]), n = gradient(body.field, p);
  const Lr = add(sub(p, mul(n, 0.06)), [0.36, 0.1, 0]), Rr = [-Lr[0], Lr[1], Lr[2]];
  const Hr = add(add(p, mul(n, 0.26)), [0, -0.32, 0]); Hr[0] = 0;
  const T = add(p, mul(norm([0, -1, -0.28]), 1.42)); T[0] = 0;
  const inside = mul(add(add(Lr, Rr), add(Hr, T)), 0.25), e = piece(whole, BONE_INDEX.Spine2);
  e(Lr, Hr, T, "ice", inside); e(Hr, Rr, T, "ice", inside); e(Lr, T, Rr, "slate", inside); e(Lr, Rr, Hr, "frost", inside);
}
for (const [y, z, L, bone] of [[5.25, 2.1, 0.62, "Head"], [4.8, 1.65, 0.7, "Neck"], [4.35, 1.2, 0.72, "Neck"]]) {
  const p = surf([0, y + 2, z], [0, -1, 0]);
  shard(whole, p, [0, -0.35, -1], L, 0.8, 0.14, BONE_INDEX[bone], { seam: true, tipOff: 0.07 });
}

// ---- ears: tall sharp triangles with a hollow (darker) inner face ----
{
  const tip = H([0.58, 5.84, 2.45]);
  const sink = (p) => { const s = surf([p[0], 7, p[2]], [0, -1, 0]); return add(s, [0, -0.06, 0]); };
  const Bi = sink(H([0.14, 0, 2.62])), Bo = sink(H([0.6, 0, 2.52])), Bb = sink(H([0.36, 0, 2.15]));
  const front = mul(add(add(Bi, Bo), tip), 1 / 3);
  const hol = add(lerp(front, Bb, 0.32), [0, -0.05, 0]); // the recessed hollow, inside the ear's tetrahedron
  const inside = mul(add(add(Bi, Bo), add(Bb, tip)), 0.25);
  const e = piece(half, BONE_INDEX.Ear_R);
  // the front faces are oriented against the inside of the solid ear (the hollow is a dent, still facing forward)
  const fwd = (a, b, c, key) => { let v = [a, b, c]; if (dot(cross(sub(b, a), sub(c, a)), [0, 0, 1]) < 0) v = [a, c, b]; half.push({ v, key, bone: BONE_INDEX.Ear_R }); };
  fwd(Bi, Bo, hol, "slateDark"); fwd(Bo, tip, hol, "slate"); fwd(tip, Bi, hol, "slate");
  e(Bi, Bb, tip, "frost", inside); e(Bb, Bo, tip, "ice", inside); e(Bi, Bo, Bb, "slate", inside);
}

// ---- eyes: flush, slanted glowing diamonds (separate glow part) ----
const eyes = [];
{
  const p = surf(add(H([0.4, 4.86, 2.98]), mul(norm([0.45, 0.05, 0.5]), 2)), norm([-0.45, -0.05, -0.5]));
  const n = gradient(body.field, p);
  const along = norm(sub([0.85, 0.32, -0.42], mul(n, dot([0.85, 0.32, -0.42], n)))); // inner-low to outer-high
  const across = norm(cross(n, along));
  const c = add(p, mul(n, 0.012));
  const pts = [add(c, mul(along, 0.2 * HS)), add(c, mul(across, 0.075 * HS)), add(c, mul(along, -0.17 * HS)), add(c, mul(across, -0.075 * HS))];
  const mid = add(c, mul(n, 0.025));
  for (let k = 0; k < 4; k++) {
    let v = [pts[k], pts[(k + 1) % 4], mid];
    if (dot(faceNormal(v), n) < 0) v = [v[0], v[2], v[1]];
    eyes.push({ v, key: "eye", bone: BONE_INDEX.Head });
  }
}

// ---- nose: a dark faceted cap on the snout tip (built whole) ----
{
  // the front-most point of the snout (scanned over heights round the nose)
  let tipP = surf([0, H(NOSE)[1], 5], [0, 0, -1]);
  for (let dy = -0.15; dy <= 0.15; dy += 0.01) { const q = hit(body.field, [0, H(NOSE)[1] + dy, 5], [0, 0, -1]); if (q && q[2] > tipP[2]) tipP = q; }
  const c = add(tipP, [0, 0.01, -0.07]);
  const top = add(c, [0, 0.16, -0.06]), bot = add(c, [0, -0.1, -0.01]), r = add(c, [0.16, 0.03, -0.03]), l = add(c, [-0.16, 0.03, -0.03]);
  const fr = add(c, [0, 0.03, 0.15]), bk = add(c, [0, 0, -0.22]);
  const e = piece(whole, BONE_INDEX.Head);
  for (const [a, b] of [[top, r], [r, bot], [bot, l], [l, top]]) { e(a, b, fr, "deep", c); e(a, b, bk, "deep", c); }
}

// ---- toes: four small wedges at the front of each paw (the notches between them read as toes) ----
for (const [paw, bone] of [[FL.paw, "FrontLeg_S_Paw"], [HL.paw, "HindLeg_S_Paw"]]) {
  for (const dx of [-0.18, -0.06, 0.06, 0.18]) {
    const o = [paw[0] + dx, 0.09, paw[2] + 1];
    const p = surf(o, [0, 0, -1]);
    const base = add(p, [0, 0, -0.07]);
    const a = add(base, [-0.065, 0.0, 0]), b = add(base, [0.065, 0.0, 0]), t = add(base, [0, 0.16, -0.02]);
    const tip = add(p, [dx * 0.1, 0.02, 0.06]);
    const inside = mul(add(add(a, b), add(t, tip)), 0.25);
    const e = piece(half, BONE_INDEX[sided(bone, 1)]);
    e(a, t, tip, "ice", inside); e(t, b, tip, "ice", inside); e(a, tip, b, "slate", inside); e(a, b, t, "ice", inside);
  }
}

// ---- mouth (T124 pass 3): a thin dark line along each side of the muzzle, a calm closed mouth curving up a little at
// the back. A closed strip: an outer face lying 1 cm off the skin, walls sunk into the head, end caps. ----
{
  const pts = [[4.37, 3.62], [4.39, 3.3], [4.47, 2.98]].map(([y, z]) => { const c = H([0, y, z]); return surf([2, c[1], c[2]], [-1, 0, 0]); });
  const rows = pts.map((p) => {
    const n = gradient(body.field, p), v = norm(sub([0, 1, 0], mul(n, n[1]))), o = add(p, mul(n, 0.012));
    return [add(o, mul(v, 0.018)), sub(o, mul(v, 0.018)), sub(p, mul(n, 0.05))]; // upper, lower, inner
  });
  const inside = mul(rows.map((r) => r[2]).reduce((a, b) => add(a, b), [0, 0, 0]), 1 / 3);
  const e = piece(half, BONE_INDEX.Head);
  for (let k = 0; k < 2; k++) {
    const [u0, l0, i0] = rows[k], [u1, l1, i1] = rows[k + 1];
    const mid = mul(add(i0, i1), 0.5);
    e(u0, u1, l1, "deep", mid); e(u0, l1, l0, "deep", mid);
    e(u0, i0, i1, "deep", l0); e(u0, i1, u1, "deep", l0);
    e(l0, l1, i1, "deep", u0); e(l0, i1, i0, "deep", u0);
  }
  e(...rows[0], "deep", rows[1][2]); e(...rows[2], "deep", rows[1][2]);
}

// ---- tail crystal: a pointed four-sided tip (built whole) ----
{
  const end = [0, 1.78, -3.45], dir = norm([0, -0.4, -1]);
  const up = norm(cross(dir, [1, 0, 0])); // perpendicular in the yz plane
  const c = sub(end, mul(dir, 0.12));
  const ring = [add(c, mul(up, 0.15)), add(c, [0.13, 0, 0]), add(c, mul(up, -0.15)), add(c, [-0.13, 0, 0])];
  const tip = add(end, mul(dir, 0.3));
  const e = piece(whole, BONE_INDEX.Tail3);
  for (let k = 0; k < 4; k++) e(ring[k], ring[(k + 1) % 4], tip, k === 0 || k === 3 ? "frost" : "ice", c);
  e(ring[0], ring[1], ring[2], "slate", tip); e(ring[0], ring[2], ring[3], "slate", tip);
}

// ================= mirror and bake =================
const KEYS = ["frost", "ice", "slate", "slateDark", "deep", "eye"];
const hash = (c) => { // symmetric (|x|) per-facet value jitter, -3..3 (%)
  let h = (Math.round(Math.abs(c[0]) * 40) * 73856093) ^ (Math.round(c[1] * 40) * 19349663) ^ (Math.round(c[2] * 40) * 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); h ^= h >>> 15;
  return ((h >>> 0) % 7) - 3;
};
const mirrorBone = (b) => { const n = BONES[b].name; return n.includes("_R") ? BONE_INDEX[n.replace("_R", "_L")] : b; };
const all = [];
const pushFace = (f, mirror) => {
  const jit = f.key === "eye" ? 0 : hash(centroid(f.v));
  const bones = f.v.map((p) => (f.bone == null ? boneAt(p) : f.bone));
  all.push({ v: f.v, key: f.key, bones, jit, eye: f.key === "eye" });
  if (!mirror) return;
  const mv = [f.v[0], f.v[2], f.v[1]].map((p) => [p[0] === 0 ? 0 : -p[0], p[1], p[2]]);
  const mb = f.bone == null ? mv.map((p) => boneAt(p)) : [0, 0, 0].map(() => mirrorBone(f.bone));
  all.push({ v: mv, key: f.key, bones: mb, jit, eye: f.key === "eye" });
};
for (const f of half) pushFace(f, true);
for (const f of whole) pushFace(f, false);
for (const f of eyes) pushFace(f, true);
// fit: the ear tips at exactly TOP (one uniform scale about the origin)
const TOP = Number(process.env.TOP || 6.0);
const G = TOP / Math.max(...all.flatMap((f) => f.v.map((p) => p[1])));
for (const f of all) f.v = f.v.map((p) => mul(p, G));
for (const b of BONES) b.pivot = mul(b.pivot, G);
log(`  whole-wolf fit ${G.toFixed(4)}`);
const q = (x) => Math.sign(x) * Math.round(Math.abs(x) * 10000); // 0.1 mm, rounded symmetrically
const order = [...all.filter((f) => !f.eye), ...all.filter((f) => f.eye)];
const map = new Map(), pos = [], idx = [], key = [], jit = [], bone = [];
for (const f of order) {
  f.v.forEach((p, k) => {
    const id = q(p[0]) + "," + q(p[1]) + "," + q(p[2]);
    if (!map.has(id)) { map.set(id, pos.length / 3); pos.push(q(p[0]), q(p[1]), q(p[2])); }
    idx.push(map.get(id)); bone.push(f.bones[k]);
  });
  key.push(KEYS.indexOf(f.key)); jit.push(f.jit);
}
if (key.includes(-1)) throw new Error("unknown colour key");
const eyeStart = order.findIndex((f) => f.eye);
const count = (k) => order.filter((f) => f.key === k).length;
log(`total ${order.length} tris (sculpt ${half.filter((f) => f.lab).length * 2}, eyes ${order.length - eyeStart}); keys ` + KEYS.map((k) => k + " " + count(k)).join(", "));
const bones = BONES.map((b) => ({ name: b.name, parent: b.parent, pivot: b.pivot.map((x) => Math.round(x * 1e6) / 1e6) }));
const src = `// T124: baked Ice Wolf Guardian mesh. GENERATED by scripts/boss/sculpt-wolf.mjs - do not edit by hand.
// pos: positions in units of 0.1 mm (indexed by idx, 3 per face); bone: bone index per face corner (rigid skinning);
// key: colour key per face (index into keys); jit: per-face value variation in percent; faces from eyeStart on are the
// glowing eyes. wolfModel.js turns this into flat-shaded, non-indexed triangles.
export default ${JSON.stringify({ keys: KEYS, tris: order.length, eyeStart, bones, pos, idx, bone, key, jit })};
`;
writeFileSync(OUT, src);
log(`wrote ${OUT} (${(src.length / 1024).toFixed(0)} KB)`);
