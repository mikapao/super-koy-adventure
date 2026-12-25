// T156: the balloon sky zone's scenery (stage candy-sky, kind "flight"; design team/plans/balloon-sky-zone.md 2.1 / 2.7). Pure geometry: no
// Babylon, no DOM, tested in Node (tests/balloon-sky-zone.test.mjs). look.js makes the meshes. Flat-shaded kit geos (kit.js: every triangle
// its own 3 vertices, palette colours).
//   skyDomeGeometry({ top, bottom, haze }) -> geo   the sky sphere round the camera (unlit vertex colours, drawn first, no depth write): the
//                                 pastel gradient (top overhead -> bottom near the horizon -> the fog haze at and under it), a pale sugar sun
//                                 with a soft glow, a ring of far cotton-candy clouds low over the horizon. No far range: there is no ground.
//   cloudFloorGeometry(course)    the cotton cloud sea far below the course (look.cloudFloorY; course frame): a long faceted strip under the whole course
//                                 (the castle included), soft billows, pastel tints, planar uvs for the cloud texture (cloudTex.js).
//   puffGeometry(kind)            one decoration cloud of unit size (instanced by look.js at decor.clouds[i] scaled by its r): 4-6 squashed
//                                 balls, planar uvs; kind 0 white, 1 pink, 2 lilac.
//   archGeometry(r)               a checkpoint cloud arch in the COURSE frame (x = u, y = v, z = s; centre 0): { bands, puffs } - the rainbow
//                                 ring (5 concentric bands round the course line, radius r in the middle) and the cotton puffs on it.
// The COURSE frame of every builder here and in obstacleGeo.js / castleGeo.js: x = u (right), y = v (up), z = s (forward). look.js hangs the
// meshes under one node at the course line's start turned by its yaw, so the frame maps onto balloonCourse.js toWorld().
import { newGeo, tri, ball, torus, PALETTE } from "../dessert/kit.js";

const DEG = Math.PI / 180;
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (t) => Math.max(0, Math.min(1, t));
export function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (ix, iy, seed) => { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth value noise 0..1 at (x, y) (lattice cells of 1). */
export function noise2(x, y, seed = 1) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export const SKYZONE = {
  dome: { R: 190, slices: 24, sun: { bearing: 72, elev: 24, r: 3.4, glow: 9 }, farClouds: 10 },
  floor: { cell: 30, margin: 420, back: 260, past: 340, billow: 5.5, wave: 4, uvTile: 72, tint: 170 }, // m: grid cell; half width; before the start; past the castle; texture tile; tint blotch size
  puffColours: [["marsh", "marsh", "meadow"], ["meadow", "marsh", "meadow"], ["lavB", "marsh", "lavB"]],
  arch: { bands: ["pepR", "lemon", "mint", "cyanD", "lav"], band: 0.8, depth: 1.3, seg: 40, puffs: 9 },
};

// ---- small helpers ----
/** Turns the geo's vertices from index k0 on: p -> M p (+ t), normals -> M n. M = 3 rows. */
export function xform(g, k0, M, t = [0, 0, 0]) {
  for (let i = k0 * 3; i < g.positions.length; i += 3) {
    const p = [g.positions[i], g.positions[i + 1], g.positions[i + 2]], n = [g.normals[i], g.normals[i + 1], g.normals[i + 2]];
    for (let r = 0; r < 3; r++) {
      g.positions[i + r] = M[r][0] * p[0] + M[r][1] * p[1] + M[r][2] * p[2] + t[r];
      g.normals[i + r] = M[r][0] * n[0] + M[r][1] * n[1] + M[r][2] * n[2];
    }
  }
}
/** Rotations as 3-row matrices (proper rotations: the triangle winding stays a front face). */
export const ROT = {
  x: (a) => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]],
  y: (a) => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]],
  z: (a) => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]],
};
/** Bakes a soft cotton shade into the colours from vertex k0: the sunny top lifts toward white, the underside toward lilac. */
export function shadeCotton(g, k0, k = 1) {
  const L = [0.35, 0.85, -0.4], ll = Math.hypot(...L), lil = PALETTE.lavB, W = [1, 0.99, 0.98];
  for (let i = k0; i < g.positions.length / 3; i++) {
    const n = [g.normals[i * 3], g.normals[i * 3 + 1], g.normals[i * 3 + 2]], lit = Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / ll);
    let c = [g.colors[i * 4], g.colors[i * 4 + 1], g.colors[i * 4 + 2]];
    c = mix(c, W, k * (0.3 * lit + 0.08 * Math.max(0, n[1])));
    c = mix(c, lil, k * 0.3 * Math.max(0, -n[1]));
    g.colors[i * 4] = c[0]; g.colors[i * 4 + 1] = c[1]; g.colors[i * 4 + 2] = c[2];
  }
}
const triCount = (g) => g.indices.length / 3;

// ---- the sky dome ----
function smoothTri(g, a, b, c, ca, cb, cc, want) { // one triangle with its own corner colours, front face from `want`
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0) { [b, c] = [c, b]; [cb, cc] = [cc, cb]; n = n.map((v) => -v); }
  const l = Math.hypot(...n) || 1, k = g.positions.length / 3;
  for (const [p, q] of [[a, ca], [c, cc], [b, cb]]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / l, n[1] / l, n[2] / l); g.colors.push(q[0], q[1], q[2], 1); }
  g.indices.push(k, k + 1, k + 2);
  g.counts[g.part] = (g.counts[g.part] || 0) + 1;
}

export function skyDomeGeometry({ top = "#F7B8D2", bottom = "#FFE6C6", haze = "#F8DCD6" } = {}) {
  const counts = {}, g = newGeo(counts), D = SKYZONE.dome, T = hex(top), B = hex(bottom), H = hex(haze);
  g.part = "dome";
  const elevs = [-90, -25, -6, 0, 3, 8, 15, 26, 42, 62, 90];
  const colAt = (e) => (e <= 0 ? H : e <= 8 ? mix(H, B, Math.pow(e / 8, 0.8)) : mix(B, T, Math.pow(clamp01((e - 8) / 70), 0.75)));
  const P = (e, i) => { const a = (i / D.slices) * 2 * Math.PI, ce = Math.cos(e * DEG); return [D.R * ce * Math.cos(a), D.R * Math.sin(e * DEG), D.R * ce * Math.sin(a)]; };
  for (let r = 0; r < elevs.length - 1; r++) {
    const e0 = elevs[r], e1 = elevs[r + 1], c0 = colAt(e0), c1 = colAt(e1);
    for (let i = 0; i < D.slices; i++) {
      const a0 = P(e0, i), b0 = P(e0, i + 1), a1 = P(e1, i), b1 = P(e1, i + 1), inward = [-(a0[0] + b1[0]) / 2, -(a0[1] + b1[1]) / 2, -(a0[2] + b1[2]) / 2];
      if (e0 > -90) smoothTri(g, a0, b0, b1, c0, c0, c1, inward);
      if (e1 < 90) smoothTri(g, a0, b1, a1, c0, c1, c1, inward);
    }
  }
  // the pale sugar sun with a soft glow
  g.part = "sun";
  { const S = D.sun, dist = D.R * 0.97, dir = [Math.cos(S.elev * DEG) * Math.cos(S.bearing * DEG), Math.sin(S.elev * DEG), Math.cos(S.elev * DEG) * Math.sin(S.bearing * DEG)];
    const ctr = dir.map((v) => v * dist), u0 = [-Math.sin(S.bearing * DEG), 0, Math.cos(S.bearing * DEG)];
    const v0 = [dir[1] * u0[2] - dir[2] * u0[1], dir[2] * u0[0] - dir[0] * u0[2], dir[0] * u0[1] - dir[1] * u0[0]];
    const ring = (ang) => Array.from({ length: 16 }, (_, k) => { const a = (k / 16) * 2 * Math.PI, r = dist * Math.tan(ang * DEG); return [0, 1, 2].map((j) => ctr[j] + (u0[j] * Math.cos(a) + v0[j] * Math.sin(a)) * r); });
    const sky = colAt(S.elev), sunC = hex("#FFF8EA"), glowC = mix(sky, hex("#FFF1DC"), 0.55), toEye = dir.map((v) => -v);
    const g0 = ring(S.r * 1.05), g1 = ring(S.glow), disc = ring(S.r);
    for (let k = 0; k < 16; k++) { const j = (k + 1) % 16; smoothTri(g, g0[k], g0[j], g1[j], glowC, glowC, sky, toEye); smoothTri(g, g0[k], g1[j], g1[k], glowC, sky, sky, toEye); }
    for (let k = 0; k < 16; k++) smoothTri(g, ctr, disc[k], disc[(k + 1) % 16], sunC, sunC, sunC, toEye); }
  // far cotton-candy clouds low over the horizon (painted far first: no depth write)
  g.part = "farClouds";
  { const rnd = rng(15601), list = [], cols = ["marsh", "meadow", "lavB", "marsh", "van"];
    for (let i = 0; i < D.farClouds; i++) {
      const b = (i * 360) / D.farClouds + rnd() * 24, e = 1.5 + rnd() * 6, d = D.R * 0.95, s = 10 + rnd() * 7;
      list.push({ x: d * Math.cos(e * DEG) * Math.cos(b * DEG), y: d * Math.sin(e * DEG), z: d * Math.cos(e * DEG) * Math.sin(b * DEG), s, c: cols[i % cols.length], seed: 700 + i });
    }
    list.sort((a, b) => Math.hypot(b.x, b.y, b.z) - Math.hypot(a.x, a.y, a.z));
    const k0 = g.positions.length / 3;
    for (const c of list) {
      const rr = rng(c.seed), side = [-c.z, 0, c.x], sl = Math.hypot(side[0], side[2]) || 1;
      for (let k = 0; k < 4; k++) { const f = (k - 1.5) * 0.6 * c.s, r = c.s * (0.45 + 0.3 * rr()); ball(g, c.x + (side[0] / sl) * f, c.y + r * 0.2 * rr(), c.z + (side[2] / sl) * f, r, 6, PALETTE[c.c], { sy: 0.55 }); }
    }
    shadeCotton(g, k0);
    for (let i = k0; i < g.positions.length / 3; i++) { const c = mix([g.colors[i * 4], g.colors[i * 4 + 1], g.colors[i * 4 + 2]], H, 0.3); g.colors[i * 4] = c[0]; g.colors[i * 4 + 1] = c[1]; g.colors[i * 4 + 2] = c[2]; } }
  g.tris = triCount(g);
  return g;
}

// ---- the cloud floor ----
/** The cloud floor's drawn height at (x, z) (world, y over look.cloudFloorY): soft billows round 0. */
export function floorHeight(x, z) {
  const F = SKYZONE.floor;
  return (noise2(x / 52, z / 52, 11) - 0.5) * 2 * F.billow + (noise2(x / 140, z / 140, 23) - 0.5) * 2 * F.wave;
}
/** course = prepareCourse(json). The strip under the course in the COURSE frame (x = u, z = s, y = v: the floor lies at look.cloudFloorY in the
 *  world, i.e. v = cloudFloorY - line.y), from s -back to the castle + past. floorHeight is taken at (u, s). */
export function cloudFloorGeometry(course) {
  const F = SKYZONE.floor, counts = {}, g = newGeo(counts, { uv: true });
  g.part = "cloudFloor";
  const look = course.look || {}, line = (course.flight && course.flight.line) || course.line || { y: 0 };
  const y0 = (look.cloudFloorY ?? 0) - (line.y || 0);
  const castleS = course.castle ? course.castle.s : 2300, z0 = -F.back, z1 = castleS + F.past;
  const x0 = -F.margin, nx = Math.ceil((2 * F.margin) / F.cell), nz = Math.ceil((z1 - z0) / F.cell);
  g.uvAt = (p) => [p[0] / F.uvTile, p[2] / F.uvTile];
  const tint = [PALETTE.marsh, PALETTE.meadow, PALETTE.lavB, PALETTE.marsh, PALETTE.cyan];
  const at = (i, j) => { const x = x0 + i * F.cell, z = z0 + j * F.cell; return [x, y0 + floorHeight(x, z), z]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    const cx = (a[0] + c[0]) / 2, cz = (a[2] + c[2]) / 2; // soft pastel tints in big blotches (never cell by cell: no quilt)
    const n = noise2(cx / F.tint, cz / F.tint, 5) * 3.999, i0 = Math.floor(n), c1 = mix(mix(tint[i0], tint[i0 + 1], n - i0), PALETTE.marsh, 0.5);
    tri(g, a, b, c, c1, [0, 1, 0]);
    tri(g, a, c, d, c1, [0, 1, 0]);
  }
  g.tris = triCount(g);
  g.extent = { x0, x1: x0 + nx * F.cell, z0, z1: z0 + nz * F.cell, y0, top: y0 + F.billow + F.wave };
  return g;
}

// ---- a decoration cloud (unit size) ----
export function puffGeometry(kind = 0) {
  const counts = {}, g = newGeo(counts, { uv: true }), cols = SKYZONE.puffColours[kind % SKYZONE.puffColours.length], rr = rng(4100 + kind * 13);
  g.part = "puff";
  g.uvAt = (p) => [p[0] * 0.35 + 0.5, p[2] * 0.35 + p[1] * 0.2];
  ball(g, 0, 0, 0, 0.62, 9, PALETTE[cols[0]], { sy: 0.7 });
  for (let k = 0; k < 4 + kind % 2; k++) {
    const a = (k / (4 + kind % 2)) * 2 * Math.PI + rr(), d = 0.5 + rr() * 0.22, r = 0.36 + rr() * 0.16;
    ball(g, Math.cos(a) * d, -0.08 + rr() * 0.18, Math.sin(a) * d * 0.6, r, 8, PALETTE[cols[(k + 1) % cols.length]], { sy: 0.72 });
  }
  shadeCotton(g, 0);
  g.tris = triCount(g);
  g.radius = 1.0; // (its reach round the centre, for the decor rule)
  return g;
}

// ---- a checkpoint cloud arch ----
export function archGeometry(r = 18) {
  const A = SKYZONE.arch, counts = {}, bands = newGeo(counts), puffs = newGeo(counts, { uv: true });
  bands.part = "archBands"; puffs.part = "archPuffs";
  const n = A.bands.length;
  A.bands.forEach((c, i) => { // concentric bands (a torus round the vertical axis each), squashed to a ribbon, then stood up round the s axis
    const k0 = bands.positions.length / 3, R = r + (i - (n - 1) / 2) * A.band;
    torus(bands, 0, 0, 0, R, A.band * 0.55, A.seg, 4, PALETTE[c], { sy: A.depth / (A.band * 1.1) });
    xform(bands, k0, ROT.x(Math.PI / 2)); // y (the torus axis) -> z (the course's s): the ring stands in the u-v plane
  });
  puffs.uvAt = (p) => [p[0] / 6, p[1] / 6];
  const rr = rng(1563);
  for (let k = 0; k < A.puffs; k++) {
    const a = (k / A.puffs) * 2 * Math.PI + 0.2, R = r + (rr() - 0.5) * 0.8, s = 2.1 + rr() * 0.9;
    ball(puffs, Math.cos(a) * R, Math.sin(a) * R, 0, s, 8, PALETTE[k % 3 ? "marsh" : "meadow"], { sy: 0.8 });
    ball(puffs, Math.cos(a + 0.09) * (R + 1.2), Math.sin(a + 0.09) * (R + 1.2), 0.6, s * 0.7, 7, PALETTE.marsh, { sy: 0.8 });
  }
  shadeCotton(puffs, 0);
  bands.tris = triCount(bands); puffs.tris = triCount(puffs);
  return { bands, puffs, r, inner: r - (n / 2) * A.band, outer: r + (n / 2) * A.band + 3.6 };
}
