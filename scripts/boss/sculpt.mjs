// T65: offline sculpt of the boss bear. Run by hand (players never run it):
//   node scripts/boss/sculpt.mjs            -> writes src/actors/boss/bear-mesh.js (baked, read by bearModel.js)
// Steps: SDF (smooth-blended ellipsoids and round cones, +x half only, mirrored) -> surface nets (2 cm cells) ->
// quadric edge collapse to big, even facets -> label each face by its nearest primitive (colour region + animation part)
// -> hand-built low-poly pieces on top (eyes, teeth, tongue in the jaw sculpt, claws, pads, leaf ring, belt, tufts)
// -> flush scar facets -> per-face colour keys -> mirror -> bake.
// Model space: metres, y up, the bear faces +z, origin on the ground between the soles. +x is the bear's right side
// (armR / legR); the mirror half (x < 0) is the left. Faces are counter-clockwise seen from outside.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { makeShape, ellipsoid, roundCone, squashed, frame } from "./sdf.mjs";
import { surfaceNetsHalf, decimate } from "./mesher.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "../../src/actors/boss/bear-mesh.js");
const CELL = Number(process.env.CELL || 0.02);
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

// ================= the sculpt =================
// Every primitive sits on the +x half (or on x = 0); the field is read at |x|, so the shape is mirror-symmetric.
const P = (label, d, k = 0.1, bias = 0) => ({ label, d, k, bias });

// ---- the head transform: the head (fur, ears, skull, jaw, eyes, teeth) is modelled in its own space and placed with
// H(p) = HN + (p - HN) * HS + HT: scaled up about the neck and lifted forward on a short thick neck ----
const HS = Number(process.env.HEAD_SCALE || 1.17), HN = [0, 2.55, 0.3], HT = [0, 0.1, -0.03];
const H = (p) => add(add(HN, mul(sub(p, HN), HS)), HT);
const Hi = (p) => add(HN, mul(sub(sub(p, HT), HN), 1 / HS));
const hd = (fn) => (x, y, z) => { const q = Hi([x, y, z]); return fn(q[0], q[1], q[2]) * HS; }; // an SDF placed with H

// ---- body: torso, head fur, ears, arms, legs, tail ----
const ARM = { sh: [0.86, 2.3, -0.06], el: [1.17, 1.84, -0.14], wr: [1.5, 1.32, 0.22], hand: [1.58, 1.12, 0.36] };
const LEG = { hip: [0.46, 1.08, -0.2], knee: [0.49, 0.56, 0.05], ankle: [0.48, 0.2, -0.1], foot: [0.48, 0.1, 0.02] };
const bodyPrims = [
  P("torso", squashed(roundCone([0, 1.18, -0.11], [0, 2.12, -0.04], 0.62, 0.74), [0, 1.6, -0.08], [1, 1, 0.74]), 0.1),
  P("belly", ellipsoid([0, 1.62, 0.16], [0.55, 0.46, 0.44]), 0.12),
  P("pelvis", ellipsoid([0, 1.12, -0.18], [0.64, 0.34, 0.52]), 0.25),
  P("back", ellipsoid([0, 2.0, -0.24], [0.6, 0.6, 0.38]), 0.25),
  P("pec", ellipsoid([0.3, 2.12, 0.2], [0.34, 0.2, 0.3]), 0.06),
  P("trap", ellipsoid([0.4, 2.52, -0.1], [0.4, 0.27, 0.34]), 0.2),
  P("hump", ellipsoid([0, 2.55, -0.15], [0.38, 0.32, 0.32]), 0.2),
  P("neck", roundCone([0, 2.3, 0.1], H([0, 2.6, 0.36]), 0.42, 0.4), 0.15),
  P("head", hd(ellipsoid([0, 2.8, 0.3], [0.42, 0.3, 0.36])), 0.1),
  P("cheek", hd(ellipsoid([0.3, 2.7, 0.42], [0.17, 0.19, 0.22])), 0.1),
  P("throat", hd(roundCone([0, 2.3, 0.15], [0, 2.45, 0.42], 0.4, 0.26)), 0.12),
  P("earStem", hd(roundCone([0.2, 3.05, 0.25], [0.375, 3.3, 0.14], 0.06, 0.07)), 0.04),
  P("ear", hd(ellipsoid([0.385, 3.32, 0.14], [0.13, 0.13, 0.09], frame([0, 1, 0], norm([0.35, 0, 1])))), 0.04),
  P("deltoid", ellipsoid([0.75, 2.3, -0.08], [0.26, 0.27, 0.29]), 0.12),
  P("upperArm", roundCone(ARM.sh, ARM.el, 0.22, 0.2), 0.1),
  P("forearm", roundCone(ARM.el, ARM.wr, 0.24, 0.17), 0.1),
  P("forearmBulge", ellipsoid(lerp(ARM.el, ARM.wr, 0.3), [0.25, 0.22, 0.25], frame(sub(ARM.wr, ARM.el))), 0.08),
  P("hand", ellipsoid(ARM.hand, [0.19, 0.22, 0.26], frame(sub(ARM.hand, ARM.wr), [0, 0, 1])), 0.08),
  P("thigh", roundCone(LEG.hip, LEG.knee, 0.33, 0.26), 0.12),
  P("thighBulge", ellipsoid([0.47, 0.86, -0.12], [0.29, 0.32, 0.38]), 0.1),
  P("shin", roundCone(LEG.knee, LEG.ankle, 0.25, 0.22), 0.1),
  P("foot", ellipsoid(LEG.foot, [0.25, 0.16, 0.42]), 0.08),
  P("tail", ellipsoid([0, 1.14, -0.68], [0.13, 0.19, 0.09]), 0.06),
];
const SOLE_Y = 0.012;
const body = makeShape(bodyPrims, [], [(x, y) => SOLE_Y - y]);
const PART_OF = {
  torso: "body", pelvis: "body", belly: "body", back: "body", chest: "body", pec: "body", trap: "body", hump: "body", neck: "body", throat: "head",
  head: "head", cheek: "head", earStem: "head", ear: "head",
  deltoid: "armR", upperArm: "armR", forearm: "armR", forearmBulge: "armR", hand: "armR",
  thigh: "legR", thighBulge: "legR", shin: "legR", foot: "legR", tail: "tail",
};

// ---- skull helmet: cranium, brow ridges, cheekbones (zygomatic arches) and cheek plates, a long snout; angry eye
// sockets and the nasal opening carved in; the underside cut flat (the upper teeth line) ----
// SOCKET.F: local x runs out and up (the outer corner is higher: an angry slant), local z looks out of the skull
const SOCKET = { c: [0.2, 3.06, 0.8], r: [0.13, 0.08, 0.1], F: (() => {
  const Z = norm([0.5, 0.12, 1]), X0 = norm([1, 0.38, -0.3]), X = norm(sub(X0, mul(Z, dot(X0, Z))));
  return [X, cross(Z, X), Z];
})() };
const NOSE = [0, 2.94, 1.07];
const SKULL_BOTTOM = (z) => 2.8 - 0.18 * Math.max(0, z - 0.8); // the flat underside dips toward the snout tip (upper lip)
const skullLocal = makeShape([
  P("bone", ellipsoid([0, 3.1, 0.33], [0.45, 0.325, 0.44]), 0.1), // domed crown
  P("bone", roundCone([0.05, 3.17, 0.8], [0.36, 3.21, 0.6], 0.075, 0.07), 0.05), // brow ridge
  P("bone", roundCone([0.3, 2.94, 0.86], [0.45, 2.96, 0.42], 0.07, 0.09), 0.06), // cheekbone
  P("bone", ellipsoid([0.4, 2.9, 0.5], [0.1, 0.12, 0.22]), 0.06), // cheek plate
  P("bone", roundCone([0, 2.99, 0.7], [0, 2.9, 1.0], 0.24, 0.135), 0.1), // snout: the bridge slopes down to the nose
  P("bone", ellipsoid([0.1, 2.83, 0.86], [0.11, 0.08, 0.18]), 0.06), // upper jaw rim (maxilla): the canines root in it
], [
  { d: ellipsoid(SOCKET.c, SOCKET.r, SOCKET.F), k: 0.015, label: "socket" },
  { d: ellipsoid(NOSE, [0.1, 0.07, 0.09]), k: 0.015, label: "nasal" },
], [(x, y, z) => SKULL_BOTTOM(z) - y]);
const placed = (shape) => ({ ...shape, field: hd(shape.field), label: (x, y, z, eps) => shape.label(...Hi([x, y, z]), eps / HS), local: shape });
const skull = placed(skullLocal);

// ---- lower jaw: open about 30 degrees, a mouth scoop carved into its top, the tongue lying in it ----
const JAW = { hinge: [0, 2.72, 0.32], tip: [0, 2.38, 0.88] }; // hinged under the ear, angled down about 30 degrees
const jawLocal = makeShape([
  P("jaw", roundCone(JAW.hinge, JAW.tip, 0.25, 0.135), 0.1),
], [
  { d: roundCone([0, 2.86, 0.36], [0, 2.53, 0.88], 0.18, 0.065), k: 0.03, label: "mouth" },
], [], [
  P("tongue", ellipsoid([0, 2.58, 0.68], [0.13, 0.05, 0.23], frame([0, 1, 0.65], [0, -0.65, 1])), 0.03),
]);
const jaw = placed(jawLocal);

// ================= meshing =================
function sculpt(shape, box, h, target, opts = {}) {
  let t = Date.now();
  const half = surfaceNetsHalf(shape.field, box, h);
  const n0 = half.tris.length / 3;
  const dec = decimate(half, target, opts);
  log(`  ${opts.name}: ${n0} -> ${dec.tris.length / 3} tris (half) in ${((Date.now() - t) / 1000).toFixed(1)} s`);
  const faces = [];
  for (let f = 0; f < dec.tris.length / 3; f++) {
    const v = [0, 1, 2].map((k) => { const i = dec.tris[f * 3 + k]; return [dec.pos[i * 3], dec.pos[i * 3 + 1], dec.pos[i * 3 + 2]]; });
    faces.push({ v });
  }
  return faces;
}

// first surface point along a ray (o outside the shape)
function hit(field, o, d, tmax = 3, step = 0.005) {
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
const gradient = (field, p, e = 0.004) => norm([
  field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]),
  field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]),
  field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e)]);

// ================= build =================
// A half face: { v: [3 points], part, key, keyL (colour on the mirrored side, default key), jit }
const half = [];
let XF = null; // while set, hand-built points are given in head space and placed with H
const piece = (part, key) => (a, b, c, out) => { // `out`: outward direction (or a point inside: {inside})
  if (XF) { a = XF(a); b = XF(b); c = XF(c); if (out.inside) out = { inside: XF(out.inside) }; }
  let v = [a, b, c];
  const n = cross(sub(b, a), sub(c, a));
  const o = out.inside ? sub(centroid(v), out.inside) : out;
  if (dot(n, o) < 0) v = [a, c, b];
  half.push({ v, part, key });
};

log("sculpting (cell " + CELL + " m)");
const BODY_HALF = Number(process.env.BODY_HALF || 950);
const bodyFaces = sculpt(body, { min: [0, -0.02, -1.1], max: [1.85, 3.95, 1.6] }, CELL, BODY_HALF, { name: "body", lambda: 0.02 });
const skullFaces = sculpt(skull, { min: H([0, 2.6, -0.15]), max: H([0.6, 3.45, 1.5]) }, CELL * 0.75, Number(process.env.SKULL_HALF || 160), { name: "skull", lambda: 0.02 });
const jawFaces = sculpt(jaw, { min: H([0, 1.95, 0.1]), max: H([0.45, 2.95, 1.35]) }, CELL * 0.75, Number(process.env.JAW_HALF || 110), { name: "jaw", lambda: 0.02 });

// ---- colour keys ----
const hash = (c) => { // symmetric (|x|) per-facet value jitter, -4..4 (%)
  let h = (Math.round(Math.abs(c[0]) * 50) * 73856093) ^ (Math.round(c[1] * 50) * 19349663) ^ (Math.round(c[2] * 50) * 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); h ^= h >>> 15;
  return ((h >>> 0) % 9) - 4;
};
function furKey(lab, n, c) {
  if (lab === "tail") return "tail";
  const part = PART_OF[lab];
  if (n[1] < -0.45) return "furDark"; // under the chest, belly, arms, jaw
  if (part === "armR" && n[0] < -0.35) return "furDark"; // inner arm
  if (part === "legR" && n[0] < -0.3 && c[1] < 1.0) return "furDark"; // inner leg
  if ((lab === "belly" || lab === "pelvis") && n[1] < -0.3) return "furDark"; // under the belly
  if (lab === "ear" && n[2] > 0.5 && n[0] < 0.6) return "furDark"; // inner ear cup
  return "fur";
}

for (const f of bodyFaces) {
  const c = centroid(f.v), n = faceNormal(f.v);
  // faces hidden inside the skull or the jaw are dropped
  if (f.v.every((p) => skull.field(...p) < -0.008 || jaw.field(...p) < -0.008)) continue;
  const lab = body.label(...c);
  let key = furKey(lab, n, c);
  // the back of the mouth, between the jaw and the skull
  const cl = Hi(c);
  if ((lab === "head" || lab === "cheek" || lab === "throat") && Math.abs(cl[0]) < 0.17 && cl[1] > 2.5 && cl[1] < 2.85 && cl[2] > 0.42 && n[2] > 0.2) key = "mouth";
  half.push({ v: f.v, part: PART_OF[lab], key, lab });
}
for (const f of skullFaces) {
  const c = centroid(f.v), n = faceNormal(f.v);
  const lab = skull.label(...c, 0.012), cl = Hi(c);
  let key = n[1] > -0.25 ? "bone" : "boneShade";
  if (lab === "socket") key = "socket";
  else if (lab === "nasal" || cl[2] > 1.12) key = "nose"; // the nasal opening and the black nose tip
  else if (n[1] < -0.6 && cl[2] > 0.55 && Math.abs(cl[0]) < 0.22) key = "palate"; // the roof of the mouth seen through the open jaw
  half.push({ v: f.v, part: "head", key });
}
for (const f of jawFaces) {
  const c = centroid(f.v), n = faceNormal(f.v);
  const lab = jaw.label(...c, 0.012), cl = Hi(c);
  let key = n[1] < -0.45 ? "furDark" : "fur";
  if (lab === "tongue") key = "tongue";
  else if (lab === "mouth") key = "mouth";
  else if (n[1] > -0.2 && jawLocal.carves[0].d(Math.abs(cl[0]), cl[1], cl[2]) < 0.06) key = "muzzle"; // the lip rim
  half.push({ v: f.v, part: "jaw", key });
}

// ---- eyes: a glowing, slanted lens filling each socket (an 8-sided bipyramid set into the carved hollow) ----
{
  const [X, Y, Z] = SOCKET.F;
  const c = sub(SOCKET.c, mul(Z, 0.015));
  const ring = Array.from({ length: 8 }, (_, k) => { const a = (k * Math.PI) / 4; return add(c, add(mul(X, 0.115 * Math.cos(a)), mul(Y, 0.062 * Math.sin(a)))); });
  const front = add(c, mul(Z, 0.05)), back = sub(c, mul(Z, 0.03));
  XF = H;
  const e = piece("head", "eye"), g = piece("head", "eyeCore");
  // the front of the lens: an outer red ring and a hot orange core
  const inner = ring.map((p) => add(lerp(c, p, 0.5), mul(Z, 0.03)));
  for (let k = 0; k < 8; k++) {
    const k2 = (k + 1) % 8;
    e(ring[k], ring[k2], inner[k2], { inside: c }); e(ring[k], inner[k2], inner[k], { inside: c });
    g(inner[k], inner[k2], front, { inside: c });
    e(ring[k], ring[k2], back, { inside: c });
  }
  XF = null;
}

// ---- teeth: big upper and lower canines plus small incisors (bases hidden in the skull / jaw) ----
function fang(part, base, dir, w, L, sides = 4, bend = [0, 0, 0]) {
  dir = norm(dir);
  const [X, , Z] = frame(dir, [0, 0, 1]);
  const ringAt = (c, r) => Array.from({ length: sides }, (_, k) => { const a = (2 * Math.PI * k) / sides + Math.PI / sides; return add(c, add(mul(X, r * Math.cos(a)), mul(Z, r * Math.sin(a)))); });
  const mid = add(add(base, mul(dir, L * 0.5)), mul(bend, 0.5));
  const tip = add(add(base, mul(dir, L)), bend);
  const r0 = ringAt(base, w), r1 = ringAt(mid, w * 0.62);
  const e = piece(part, "fang");
  for (let k = 0; k < sides; k++) {
    const k2 = (k + 1) % sides;
    e(r0[k], r0[k2], r1[k2], { inside: lerp(base, mid, 0.5) }); e(r0[k], r1[k2], r1[k], { inside: lerp(base, mid, 0.5) });
    e(r1[k], r1[k2], tip, { inside: mid });
  }
}
XF = H;
// Every tooth is rooted: its base is found by a ray onto the jaw it grows from and sunk 4 cm into it (owner fix round 2),
// so no gap shows from any side; upper teeth belong to the head (skull), lower teeth to the jaw part.
const upperRoot = (x, z, sink = 0.04) => { const h = hit(skullLocal.field, [x, 2.4, z], [0, 1, 0]); if (!h) throw new Error("no upper jaw at " + x + "," + z); return add(h, [0, sink, 0]); };
const lowerRoot = (x, z, sink = 0.04) => { const h = hit(jawLocal.field, [x, 2.9, z], [0, -1, 0]); if (!h) throw new Error("no lower jaw at " + x + "," + z); return sub(h, [0, sink, 0]); };
fang("head", upperRoot(0.12, 0.92), [0, -1, 0.08], 0.05, 0.31, 4, [0, 0, -0.03]); // upper canines
for (const [x, z] of [[0.03, 1.02], [0.065, 1.0], [0.095, 0.97]]) fang("head", upperRoot(x, z, 0.03), [0, -1, 0], 0.022, 0.105, 3);
fang("jaw", lowerRoot(0.1, 0.78, 0.07), [0, 1, 0.35], 0.04, 0.27, 4, [0, 0, -0.02]); // lower canines
for (const [x, z] of [[0.035, 0.86], [0.07, 0.84]]) fang("jaw", lowerRoot(x, z, 0.03), [0, 1, 0.45], 0.02, 0.095, 3);
XF = null;

// ---- claws: curved charcoal wedges ----
function claw(part, base, dir, curl, w, L) {
  dir = norm(dir);
  const [X, , Z] = frame(dir, curl);
  const tri = (c, r) => [0, 1, 2].map((k) => { const a = (2 * Math.PI * k) / 3 + Math.PI / 2; return add(c, add(mul(X, r * Math.cos(a) * 0.7), mul(Z, r * Math.sin(a)))); });
  const mid = add(base, mul(dir, L * 0.5));
  const d2 = norm(add(dir, mul(norm(curl), 0.7)));
  const tip = add(mid, mul(d2, L * 0.55));
  const r0 = tri(base, w), r1 = tri(add(mid, mul(norm(curl), w * 0.15)), w * 0.6);
  const e = piece(part, "claw");
  for (let k = 0; k < 3; k++) {
    const k2 = (k + 1) % 3;
    e(r0[k], r0[k2], r1[k2], { inside: lerp(base, mid, 0.5) }); e(r0[k], r1[k2], r1[k], { inside: lerp(base, mid, 0.5) });
    e(r1[k], r1[k2], tip, { inside: mid });
  }
}
{ // hands: five claws round the bottom front of the paw, hooking down and in
  const fwd = norm([0.35, 0, 1]);
  for (let i = 0; i < 5; i++) {
    const a = (-70 + 35 * i) * (Math.PI / 180);
    const d = norm([fwd[0] * Math.cos(a) + fwd[2] * Math.sin(a), 0, fwd[2] * Math.cos(a) - fwd[0] * Math.sin(a)]);
    const o = add(add(ARM.hand, mul(d, 0.13)), [0, -0.6, 0]);
    const b = hit(body.field, o, [0, 1, 0]);
    if (!b) continue;
    claw("armR", add(b, [0, 0.03, 0]), add([0, -1, 0], mul(d, 0.35)), mul(d, -1), 0.05, 0.25);
  }
}
{ // feet: five short claws at the toes
  for (const dx of [-0.16, -0.08, 0, 0.08, 0.16]) {
    const o = [LEG.foot[0] + dx, 0.085, 1.0];
    const b = hit(body.field, o, [0, 0, -1]);
    if (!b) continue;
    claw("legR", add(b, [0, 0.01, -0.03]), [dx * 0.6, -0.3, 1], [0, -1, 0], 0.05, 0.17);
  }
}

// ---- palm pads: a dark hexagon on the underside of each front paw, lifted 3 mm off the surface ----
{
  const b = hit(body.field, add(ARM.hand, [0, -0.8, 0]), [0, 1, 0]);
  if (b) {
    const n = gradient(body.field, b);
    const [X, , Z] = frame(n, [0, 0, 1]);
    const c = add(b, mul(n, 0.004));
    const pts = Array.from({ length: 6 }, (_, k) => { const a = (k * Math.PI) / 3; return add(c, add(mul(X, 0.1 * Math.cos(a)), mul(Z, 0.12 * Math.sin(a)))); });
    const e = piece("armR", "pad");
    for (let k = 1; k < 5; k++) e(pts[0], pts[k], pts[k + 1], n);
  }
}

// ---- paw pads under the hind feet (just below the flat sole) ----
{
  const e = piece("legR", "pad");
  const y = 0.004, down = [0, -1, 0];
  const poly = (cx, cz, rx, rz, n, rot = 0) => {
    const pts = Array.from({ length: n }, (_, k) => { const a = (2 * Math.PI * k) / n + rot; return [cx + rx * Math.cos(a), y, cz + rz * Math.sin(a)]; });
    for (let k = 1; k < n - 1; k++) e(pts[0], pts[k], pts[k + 1], down);
  };
  const fx = LEG.foot[0];
  poly(fx, -0.12, 0.14, 0.16, 6, Math.PI / 6); // heel pad
  poly(fx, 0.12, 0.15, 0.06, 6); // ball pad
  for (const dx of [-0.12, -0.04, 0.04, 0.12]) poly(fx + dx, 0.25, 0.032, 0.045, 4, Math.PI / 4); // toe pads
}

// ---- leaf ring and belt (they hug the hips: radii come from the sculpt without the arms) ----
const hips = makeShape(bodyPrims.filter((p) => !["armR", "head", "tail"].includes(PART_OF[p.label])), [], [(x, y) => SOLE_Y - y]);
const AXIS = [0, 0, -0.12];
const radiusAt = (phi, y) => { // body surface distance from the hip axis at angle phi (0 = front, + toward +x)
  const d = [Math.sin(phi), 0, Math.cos(phi)];
  const o = [AXIS[0] + d[0] * 2, y, AXIS[2] + d[2] * 2];
  const p = hit(hips.field, o, mul(d, -1), 2.2, 0.004);
  return p ? Math.hypot(p[0] - AXIS[0], p[2] - AXIS[2]) : null;
};
const ringPt = (phi, r, y) => { const x = Math.sin(phi) * r; return [Math.abs(x) < 1e-9 ? 0 : x, y, AXIS[2] + Math.cos(phi) * r]; };
const BELT_Y = 1.38;
{ // belt: a three-sided cord, the +x half from the front (phi 0) to the back (phi pi)
  const e = piece("skirt", "belt");
  const N = 12, rows = [];
  for (let k = 0; k <= N; k++) {
    const phi = (Math.PI * k) / N, r = radiusAt(phi, BELT_Y);
    rows.push([ringPt(phi, r - 0.01, BELT_Y + 0.05), ringPt(phi, r + 0.07, BELT_Y), ringPt(phi, r - 0.01, BELT_Y - 0.05)]);
  }
  for (let k = 0; k < N; k++) {
    const A = rows[k], B = rows[k + 1], mid = ringPt((Math.PI * (k + 0.5)) / N, 0.2, BELT_Y);
    for (let s = 0; s < 2; s++) { e(A[s], B[s], B[s + 1], { inside: mid }); e(A[s], B[s + 1], A[s + 1], { inside: mid }); }
  }
}
{ // 10 broad leaves hanging from the belt: a wide top under the belt, widest a quarter down, a pointed tip, a raised
  // midrib. The front (k = 0) and back (k = 5) leaves sit on the seam, so only their +x half is built here.
  const NL = 10, WT = (20 * Math.PI) / 180, WS = (23 * Math.PI) / 180; // 10 leaves: none sits square on the hip
  const maxR = (phi, y0, y1) => { let r = 0; for (let y = y0; y >= y1 - 1e-9; y -= 0.04) r = Math.max(r, radiusAt(phi, y)); return r; };
  for (let k = 0; k <= NL / 2; k++) {
    const phi = (2 * Math.PI * k) / NL;
    const off = k % 2 ? 0.045 : 0.02; // odd leaves lie over the even ones
    const topY = BELT_Y - 0.02, tipY = k === 0 ? 0.48 : k === NL / 2 ? 0.6 : k % 2 ? 0.76 : 0.66;
    const sideY = topY - (topY - tipY) * 0.22; // widest near the top: a shield-like leaf, not a diamond
    const rTop = radiusAt(phi, topY) + off, rSide = maxR(phi, topY, sideY) + off + 0.005, rTip = Math.max(radiusAt(phi, tipY) ?? 0, rSide - off - 0.2) + off + 0.03; // drapes in under the hips
    const Tc = ringPt(phi, rTop + 0.01, topY), B = ringPt(phi, rTip, tipY);
    const M = ringPt(phi, (rSide + rTop) / 2 + 0.04, sideY + 0.03); // the raised midrib
    const ws = WS;
    const sideAt = (s) => [ringPt(phi + s * WT, rTop, topY), ringPt(phi + s * ws, rSide, sideY)]; // [top corner, side point]
    const inside = ringPt(phi, 0, (topY + tipY) / 2);
    const key = k % 2 ? "leafDark" : "leaf"; // the side leaves (odd, on top) are the darker green
    const e = piece("skirt", key);
    const signs = k === 0 ? [1] : k === NL / 2 ? [-1] : [-1, 1]; // the half with x > 0 for the seam leaves
    for (const sgn of signs) {
      const [TS, S] = sideAt(sgn);
      e(Tc, TS, M, { inside }); e(TS, S, M, { inside }); e(S, B, M, { inside }); // front, folded along the midrib
      e(Tc, TS, S, sub(inside, Tc)); e(Tc, S, B, sub(inside, Tc)); // back (faces in)
    }
  }
}
{ // owner fix round 3: the leaves and the belt never pass through the hips or legs. The flat leaf triangles span the
  // curved thighs and the crotch, so their vertices are pushed out sideways (along the body's outward direction, kept level) until every
  // sample on every skirt triangle lies outside the baked body surface (the decimated fur mesh, both halves) with a
  // small gap. Vertices are shared arrays, so a whole leaf moves together; seam vertices stay on x = 0.
  const GAP = 0.008;
  const furHalf = half.filter((f) => ["body", "armR", "legR", "tail"].includes(f.part) && ["fur", "furDark", "tail"].includes(f.key)).map((f) => f.v);
  const solid = [...furHalf, ...furHalf.map((v) => v.map((p) => [-p[0], p[1], p[2]]))];
  const lo = 0.25, hi = 1.55; // only the body near the skirt matters
  const near = solid.filter((t) => t.some((p) => p[1] > lo && p[1] < hi));
  const insideMesh = (p) => { // odd number of crossings along +x
    let n = 0;
    for (const [a, b, c] of near) {
      const e1 = sub(b, a), e2 = sub(c, a), d = [1, 0.0001, 0.0002], h = cross(d, e2), det = dot(e1, h);
      if (Math.abs(det) < 1e-12) continue;
      const s = sub(p, a), u = dot(s, h) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(s, e1), v = dot(d, q) / det;
      if (v < 0 || u + v > 1) continue;
      if (dot(e2, q) / det > 0) n++;
    }
    return n % 2 === 1;
  };
  const distTri = (p, [a, b, c]) => { // distance from p to triangle abc
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return len(ap);
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return len(bp);
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return len(cp);
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return len(sub(ap, mul(ab, d1 / (d1 - d3))));
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return len(sub(ap, mul(ac, d2 / (d2 - d6))));
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return len(sub(bp, mul(sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6))));
    const den = 1 / (va + vb + vc);
    return len(sub(ap, add(mul(ab, vb * den), mul(ac, vc * den))));
  };
  const skirtFaces = half.filter((f) => f.part === "skirt");
  const BARY = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5],
    [2 / 3, 1 / 6, 1 / 6], [1 / 6, 2 / 3, 1 / 6], [1 / 6, 1 / 6, 2 / 3]];
  let it = 0, bad = 0;
  for (; it < 40; it++) {
    const push = new Map(); // vertex array -> outward push vector (largest needed)
    bad = 0;
    for (const f of skirtFaces) {
      for (const w of BARY) {
        const p = add(add(mul(f.v[0], w[0]), mul(f.v[1], w[1])), mul(f.v[2], w[2]));
        let d = Infinity;
        for (const t of near) { const x = distTri(p, t); if (x < d) d = x; }
        const inn = insideMesh(p);
        if (!inn && d >= GAP) continue;
        bad++;
        const need = (inn ? d + GAP : GAP - d) + 0.002;
        const g0 = gradient(body.field, p), g = norm([g0[0], 0, g0[2]]); // pushed sideways only: the leaves keep hanging
        for (let i = 0; i < 3; i++) {
          if (w[i] === 0) continue;
          const v = f.v[i], amt = need * Math.min(1, w[i] * 1.5);
          const cur = push.get(v);
          if (!cur || cur.amt < amt) push.set(v, { amt, g });
        }
      }
    }
    if (!bad) break;
    for (const [v, { amt, g }] of push) {
      v[0] += g[0] * amt; v[1] += g[1] * amt; v[2] += g[2] * amt;
      if (Math.abs(v[0] - g[0] * amt) < 1e-12) v[0] = 0; // a seam vertex stays on the seam
    }
  }
  log(`  skirt clearance: ${it} passes, ${bad} samples still inside the body`);
}

// ---- fur tufts: chunky wedges lying along the shoulder ridge, pointing back and down like fur ----
for (const [o, out, flow] of [
  [[0.3, 3.4, -0.9], [0.1, 0.6, -1], [0, -0.35, -1]],
  [[0.62, 3.2, -0.8], [0.4, 0.6, -1], [0.3, -0.4, -1]],
  [[1.1, 3.0, -0.5], [0.8, 0.7, -0.5], [0.7, -0.5, -0.6]],
]) {
  const p = hit(body.field, o, mul(out, -1));
  if (!p) continue;
  const n = gradient(body.field, p);
  const t = norm(sub(flow, mul(n, dot(flow, n)))); // along the surface
  const s = norm(cross(n, t));
  const root = sub(p, mul(t, 0.06));
  const base = [add(root, mul(s, 0.13)), add(root, mul(s, -0.13)), sub(sub(root, mul(t, 0.08)), mul(n, 0.06))];
  const apex = add(add(p, mul(t, 0.12)), mul(n, 0.045));
  const e = piece("body", "fur");
  for (let k = 0; k < 3; k++) e(base[k], base[(k + 1) % 3], apex, { inside: sub(root, mul(n, 0.08)) });
}

// ---- scars: flush slash facets, clipped from the fur faces under a thin rhombus and lifted 3 mm ----
// side: "both" (mirrored pair) or "left" (scar colour on the mirrored, x < 0, side only; the geometry stays symmetric)
const SCARS = [
  { o: [0.22, 1.98, 1.5], dir: [0, 0, -1], d: [-0.49, -0.87, 0], L: 0.38, w: 0.035, side: "left" }, // chest (built +x, shown on the left)
  { o: [2.2, 2.12, -0.05], dir: [-1, 0, 0], d: [0, 0.75, 0.66], L: 0.15, w: 0.025, side: "both" }, // outer upper arms
  { o: [1.6, 0.68, -0.12], dir: [-1, 0, 0], d: [0, 0.6, 0.8], L: 0.13, w: 0.022, side: "both" }, // outer thighs
  { o: [0.32, 1.98, -1.6], dir: [0, 0, 1], d: [0.6, -0.8, 0], L: 0.2, w: 0.028, side: "both" }, // upper back
];
const scarFaces = [];
for (const S of SCARS) {
  const c = hit(body.field, S.o, S.dir);
  if (!c) { log("  scar missed at " + S.o); continue; }
  const nrm = mul(norm(S.dir), -1), d = norm(sub(S.d, mul(nrm, dot(S.d, nrm)))), e2 = norm(cross(nrm, d));
  // rhombus |s|/L + |t|/w <= 1 as four half-spaces g(p) <= 0
  const planes = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => (p) => { const q = sub(p, c); return (a * dot(q, d)) / S.L + (b * dot(q, e2)) / S.w - 1; });
  for (const f of half) {
    if (!f.lab || !f.key.startsWith("fur")) continue;
    const fc = centroid(f.v), fn = faceNormal(f.v);
    if (dot(fn, nrm) < 0.2 || len(sub(fc, c)) > S.L + 0.25) continue;
    let poly = f.v;
    for (const g of planes) {
      const outP = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], ga = g(a), gb = g(b);
        if (ga <= 0) outP.push(a);
        if ((ga <= 0) !== (gb <= 0)) outP.push(lerp(a, b, ga / (ga - gb)));
      }
      poly = outP;
      if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;
    const lift = mul(fn, 0.003);
    for (let k = 1; k < poly.length - 1; k++) {
      const v = [add(poly[0], lift), add(poly[k], lift), add(poly[k + 1], lift)];
      if (len(cross(sub(v[1], v[0]), sub(v[2], v[0]))) < 1e-7) continue;
      const fv = dot(cross(sub(v[1], v[0]), sub(v[2], v[0])), fn) < 0 ? [v[0], v[2], v[1]] : v;
      scarFaces.push({ v: fv, part: f.part, key: S.side === "left" ? f.key : "scar", keyL: "scar", jitFrom: f });
    }
  }
}
half.push(...scarFaces);

// ================= mirror and bake =================
const KEYS = ["fur", "furDark", "tail", "muzzle", "bone", "boneShade", "socket", "eye", "eyeCore", "nose", "mouth", "palate", "tongue", "fang", "claw", "pad", "leaf", "leafDark", "belt", "scar"];
const PIVOTS = {
  body: [0, 1.5, 0], head: H([0, 2.62, 0.3]), jaw: H(JAW.hinge), armR: [...ARM.sh], armL: [-ARM.sh[0], ARM.sh[1], ARM.sh[2]],
  legR: [...LEG.hip], legL: [-LEG.hip[0], LEG.hip[1], LEG.hip[2]], tail: [0, 1.24, -0.72], skirt: [0, BELT_Y, 0],
};
const ORDER = ["body", "head", "jaw", "armL", "armR", "legL", "legR", "tail", "skirt"];
const mirrorPart = (p) => (p === "armR" ? "armL" : p === "legR" ? "legL" : p);
const all = [];
for (const f of half) {
  const jit = f.key.startsWith("eye") ? 0 : hash(centroid((f.jitFrom || f).v));
  all.push({ v: f.v, part: f.part, key: f.key, jit });
  const mv = [f.v[0], f.v[2], f.v[1]].map((p) => [p[0] === 0 ? 0 : -p[0], p[1], p[2]]);
  // a face lying exactly on the seam plane would mirror onto itself: none exist (every piece is built off or across it)
  all.push({ v: mv, part: mirrorPart(f.part), key: f.keyL || f.key, jit });
}
// fit the whole bear to the nominal height (the big head made it taller): one uniform scale about the origin
const TOP = Number(process.env.TOP || 3.56);
const G = TOP / Math.max(...all.flatMap((f) => f.v.map((p) => p[1])));
for (const f of all) f.v = f.v.map((p) => mul(p, G));
for (const k of Object.keys(PIVOTS)) PIVOTS[k] = mul(PIVOTS[k], G);
log(`  head scale ${HS}, whole-bear fit ${G.toFixed(3)}`);
const q = (x) => Math.sign(x) * Math.round(Math.abs(x) * 10000); // 0.1 mm, rounded symmetrically
const parts = [];
for (const name of ORDER) {
  const fs = all.filter((f) => f.part === name);
  if (!fs.length) continue;
  const map = new Map(), pos = [], idx = [], key = [], jit = [];
  for (const f of fs) {
    for (const p of f.v) {
      const k = q(p[0]) + "," + q(p[1]) + "," + q(p[2]);
      if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(q(p[0]), q(p[1]), q(p[2])); }
      idx.push(map.get(k));
    }
    key.push(KEYS.indexOf(f.key)); jit.push(f.jit);
  }
  if (key.includes(-1)) throw new Error("unknown colour key in " + name);
  parts.push({ name, pivot: PIVOTS[name], pos, idx, key, jit });
}
const total = parts.reduce((s, p) => s + p.key.length, 0);
log("parts: " + parts.map((p) => `${p.name} ${p.key.length}`).join(", ") + ` | total ${total} tris`);
const src = `// T65: baked boss bear mesh. GENERATED by scripts/boss/sculpt.mjs - do not edit by hand.
// pos: world positions in units of 0.1 mm (indexed by idx, 3 per face); key: colour key per face (index into keys);
// jit: per-face value variation in percent. bearModel.js turns this into flat-shaded parts.
export default ${JSON.stringify({ keys: KEYS, tris: total, parts })};
`;
writeFileSync(OUT, src);
log(`wrote ${OUT} (${(src.length / 1024).toFixed(0)} KB)`);
